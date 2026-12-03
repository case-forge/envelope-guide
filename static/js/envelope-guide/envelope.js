/**
 * The envelope guide sheet: an A4 page with the address block placed so it
 * shows through the chosen envelope's window.
 *
 * The drawing function is makeLetterhead(): the sheet is the first page of a
 * letter, masthead and all, with the address placed for the window.
 *
 * Runs entirely in the browser, like the rest of these tools. Nothing is
 * uploaded; the firm's own address is exactly the sort of thing that should
 * not need to be.
 */
import { PDFDocument, rgb, StandardFonts } from '/vendor/cantoo-pdf-lib.js';
import { missingFrom, drawable } from '/js/shared/font-fallback.js';
import { FONT_BASE } from './paths.js';
import { ENVELOPES, A4_MM, MM, foldMarks, resolveEnvelopeId, DEFAULT_ENVELOPE, mastheadBaselines, TOP_ADDRESS_BASELINE_MM } from './envelopes.js';

const INK = rgb(0.12, 0.16, 0.20);
const MUTED = rgb(0.42, 0.46, 0.50);

/** mm from the top -> PDF y (points from the bottom). */
const yAt = (mm) => (A4_MM.h - mm) * MM;

// ── Fonts ──────────────────────────────────────────────────────────────────
// The built-in Helvetica covers Western European text (WinAnsi) and nothing more: Welsh w and y
// with a circumflex, Polish and Turkish letters and the like would print as "?" with no warning.
// So when any text needs more than that, the sheet is drawn in Liberation Sans instead (SIL OFL,
// the metric match for Arial, already shipped for BundleTool's footers), fetched only then so the
// usual sheet costs nothing extra. A character no font here has is replaced by "?" and reported.
const LIBERATION = FONT_BASE;
let liberationBytes = null;

async function loadLiberation(supplied) {
  if (supplied) return supplied;
  if (!liberationBytes) {
    liberationBytes = Promise.all(['LiberationSans-Regular.ttf', 'LiberationSans-Bold.ttf'].map(async (name) => {
      const response = await fetch(LIBERATION + name);
      if (!response.ok) throw new Error(`Could not load ${name}`);
      return new Uint8Array(await response.arrayBuffer());
    })).then(([regular, bold]) => ({ regular, bold })).catch((error) => { liberationBytes = null; throw error; });
  }
  return liberationBytes;
}

/**
 * Chooses the fonts for a sheet: Helvetica when it can draw every character, otherwise Liberation
 * Sans. Returns the fonts and the characters that neither can draw.
 */
async function chooseFonts(doc, texts, supplied) {
  const helvetica = await doc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const all = texts.join('\n');
  if (missingFrom(all, helvetica).length === 0) {
    return { reg: helvetica, bold: helveticaBold, unprintable: [], unicode: false };
  }
  try {
    const { regular, bold } = await loadLiberation(supplied);
    const { default: fontkitModule } = await import('/vendor/pdf-lib-fontkit.js');
    doc.registerFontkit(fontkitModule);
    const reg = await doc.embedFont(regular, { subset: true });
    const bld = await doc.embedFont(bold, { subset: true });
    return { reg, bold: bld, unprintable: missingFrom(all, reg), unicode: true };
  } catch {
    // The wider font could not be loaded (offline, blocked): keep Helvetica and say what it cannot draw.
    return { reg: helvetica, bold: helveticaBold, unprintable: missingFrom(all, helvetica), unicode: false };
  }
}

/** Hebrew and Arabic scripts run right to left; the sheet draws every line left to right, so they would print reversed. */
const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/u;

/** The longest a masthead or footer line may run, in mm: the page minus the 20 mm margins. */
const MARGIN_MM = 20;
/** Footer lines print from 24 mm above the bottom edge upward; the last must stay inside a printer's usable area. */
const FOOTER_FIRST_MM = 24;
const FOOTER_PITCH_MM = 3.6;
const FOOTER_LIMIT_MM = 8;   // a baseline this close to the bottom edge or nearer is in most printers' dead zone

export async function makeLetterhead(opts) {
  const {
    envelope = DEFAULT_ENVELOPE,
    firmName = '', strapline = '',
    addressTo = '',
    senderLine = '',
    footerLines = [],
    showGuides = false,   // the older single switch: when the two below are not given, it turns both on or off
    showWindowGuide = showGuides,
    showFoldGuides = showGuides,
    onProblems = null,    // called with {unprintable, tooWide, tooTall, maxLines} after the sheet is laid out
    fonts: suppliedFonts = null, // {regular, bold} font bytes; the tests pass these, the page fetches them
  } = opts;

  const env = ENVELOPES[resolveEnvelopeId(envelope)];
  const doc = await PDFDocument.create();
  const page = doc.addPage([A4_MM.w * MM, A4_MM.h * MM]);
  const footList = (Array.isArray(footerLines) ? footerLines : String(footerLines).split('\n'));
  const chosen = await chooseFonts(doc, [firmName, strapline, addressTo, senderLine, ...footList], suppliedFonts);
  const { reg, bold } = chosen;
  const problems = { unprintable: chosen.unprintable, tooWide: [], tooTall: false, maxLines: 0,
    rtl: RTL.test([firmName, strapline, addressTo, senderLine, ...footList].join('\n')),
    mastheadTooWide: [], footerTooWide: [], footerTooTall: false, maxFooterLines: 0 };

  const hex = (h) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(h).trim());
    if (!m) return rgb(0.1, 0.31, 0.55);
    const n = parseInt(m[1], 16);
    return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  };
  // Everything prints black: the firm name, the rule under the sender line and the guides. (`accent` is still accepted
  // from older requests and saved entries, and ignored.)
  const ACCENT = INK;

  // ── Masthead ───────────────────────────────────────────────────────────
  const textX = 20 * MM;
  const baselines = mastheadBaselines(envelope);
  const roomMm = A4_MM.w - MARGIN_MM - textX / MM;   // from the text's left edge to the right margin
  if (firmName) {
    const shown = drawable(firmName, bold);
    page.drawText(shown, { x: textX, y: yAt(baselines.firm), size: 18, font: bold, color: ACCENT });
    if (bold.widthOfTextAtSize(shown, 18) / MM > roomMm) problems.mastheadTooWide.push(firmName);
  }
  if (strapline) {
    const shown = drawable(strapline, reg);
    page.drawText(shown, { x: textX, y: yAt(baselines.strapline), size: 9, font: reg, color: MUTED });
    if (reg.widthOfTextAtSize(shown, 9) / MM > roomMm) problems.mastheadTooWide.push(strapline);
  }

  // ── The sender line ────────────────────────────────────────────────────
  // The small line above the address, INSIDE the window so it shows through
  // it, with a hairline rule beneath. It is a postal convention rather than
  // decoration: it tells the Post Office where to return an undeliverable
  // letter without opening it. (Above the window, an envelope in the right
  // place would hide it.)
  if (senderLine) {
    page.drawText(drawable(senderLine, reg), {
      x: env.window.x * MM, y: yAt(env.window.y + env.senderBaseline), size: 6, font: reg, color: MUTED,
    });
    page.drawLine({
      start: { x: env.window.x * MM, y: yAt(env.window.y + env.senderBaseline + 1.4) },
      end: { x: (env.window.x + env.window.w) * MM, y: yAt(env.window.y + env.senderBaseline + 1.4) },
      thickness: 0.4, color: MUTED,
    });
  }

  // ── The address block, inside the window ───────────────────────────────
  // Every line counts, blank ones too: a line of spaces or an empty line pushes the address down one row, so a person
  // who wants a gap above it types one. Only the blank lines after the last real one are dropped.
  const lines = String(addressTo).split('\n').map((l) => l.trim());
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  // With no sender line the address starts at the top of the window; with one it starts below it.
  const firstBaseline = senderLine ? env.addressBaseline : TOP_ADDRESS_BASELINE_MM;
  let y = env.window.y + firstBaseline;
  for (const line of lines) {
    if (line) {
      const shown = drawable(line, reg);
      page.drawText(shown, { x: env.window.x * MM, y: yAt(y), size: 10, font: reg, color: INK });
      if (reg.widthOfTextAtSize(shown, 10) / MM > env.window.w) problems.tooWide.push(line);
    }
    y += env.linePitch;
  }
  // The last line's baseline, plus room for its descenders, must still be inside the window.
  problems.maxLines = Math.max(1, Math.floor((env.window.h - 1 - firstBaseline) / env.linePitch) + 1);
  problems.tooTall = lines.length > problems.maxLines;
  if (senderLine && reg.widthOfTextAtSize(drawable(senderLine, reg), 6) / MM > env.window.w) problems.tooWide.push(senderLine);

  // ── Guides: the window outline and the fold marks ──────────────────────
  // Printed only when asked. The point of the guide sheet is to hold it
  // against a real envelope and see whether the window agrees.
  if (showWindowGuide) {
    page.drawRectangle({
      x: env.window.x * MM,
      y: yAt(env.window.y + env.window.h),
      width: env.window.w * MM,
      height: env.window.h * MM,
      borderColor: ACCENT, borderWidth: 0.6, borderDashArray: [3, 3],
    });
    page.drawText(`window: ${env.label}`, {
      x: env.window.x * MM, y: yAt(env.window.y + env.window.h + 3),
      size: 6, font: reg, color: ACCENT,
    });
  }
  // The fold guide is a dashed line across the full page width at each fold, printed only when ticked: held up to a
  // light or against a real envelope it shows whether a fold landed where it should. Unticked, nothing is drawn.
  if (showFoldGuides) {
    for (const mm of foldMarks(envelope)) {
      page.drawLine({
        start: { x: 0, y: yAt(mm) },
        end: { x: A4_MM.w * MM, y: yAt(mm) },
        thickness: 0.5, color: ACCENT, dashArray: [3, 3],
      });
    }
  }

  // ── Footer ─────────────────────────────────────────────────────────────
  const foot = (Array.isArray(footerLines) ? footerLines : String(footerLines).split('\n'))
    .map((l) => l.trim()).filter(Boolean);
  if (foot.length) {
    page.drawLine({
      start: { x: 20 * MM, y: yAt(A4_MM.h - 28) },
      end: { x: (A4_MM.w - 20) * MM, y: yAt(A4_MM.h - 28) },
      thickness: 0.5, color: ACCENT,
    });
    let fy = A4_MM.h - FOOTER_FIRST_MM;
    problems.maxFooterLines = Math.floor((A4_MM.h - FOOTER_LIMIT_MM - fy) / FOOTER_PITCH_MM) + 1;
    problems.footerTooTall = foot.length > problems.maxFooterLines;
    for (const line of foot) {
      const shown = drawable(line, reg);
      const w = reg.widthOfTextAtSize(shown, 7.5);
      if (w / MM > A4_MM.w - 2 * MARGIN_MM) problems.footerTooWide.push(line);
      page.drawText(shown, {
        x: (A4_MM.w * MM - w) / 2, y: yAt(fy), size: 7.5, font: reg, color: MUTED,
      });
      fy += FOOTER_PITCH_MM;
    }
  }

  if (onProblems) onProblems(problems);
  return doc.save();
}
