/**
 * Envelope Guide history: a running log of downloaded and printed envelopes,
 * kept in localStorage only. Never uploaded, the same "nothing leaves this
 * device" posture as the rest of the tool; localStorage only means it is
 * *remembered* on this device rather than held in the live form alone.
 * Entries saved while the tool still had a logo carry extra logo fields; they are ignored when read.
 */

const KEY = 'envelope-guide-history-v1';
const SIZE_KEY = 'envelope-guide-last-envelope-v1';
// Matches BundleTool's own BUNDLE_MAX_COUNT (bundletoolAutosave.js). The
// closer analogue is its "finished bundles" cap, not its 20-snapshot
// autosave and crash-recovery cap: both record a completed download or print,
// not an in-progress editing checkpoint.
const MAX_ENTRIES = 15;

// The longest each field may be: the page's own maxlength limits, applied again when an entry is saved or read so a
// hand-edited or oversized entry can neither fill the browser's storage nor be echoed whole into the page.
export const FIELD_LIMITS = { firmName: 200, strapline: 200, senderLine: 200, addressTo: 2000, footerLines: 1000 };

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

/** The saved fields as safe values of the right types: text cut to its limit, a choice restricted to what exists. */
export function cleanFields(f) {
  const o = f && typeof f === 'object' ? f : {};
  return {
    envelope: str(o.envelope, 40),
    firmName: str(o.firmName, FIELD_LIMITS.firmName),
    strapline: str(o.strapline, FIELD_LIMITS.strapline),
    senderLine: str(o.senderLine, FIELD_LIMITS.senderLine),
    addressTo: str(o.addressTo, FIELD_LIMITS.addressTo),
    footerLines: str(o.footerLines, FIELD_LIMITS.footerLines),
    // Entries saved before the guides were split carry one showGuides switch, which stands for both.
    showWindowGuide: (o.showWindowGuide ?? o.showGuides) === true,
    showFoldGuides: (o.showFoldGuides ?? o.showGuides) === true,
  };
}

/**
 * True for a stored entry the page can use: an object with an id, a time and a fields object.
 * Anything else (a null, a string, an entry from a different version of the tool or one edited by
 * hand) is dropped instead of breaking History and Restore for every other entry.
 */
export function isValidEntry(e) {
  return !!e && typeof e === 'object' && typeof e.id === 'string' && e.id !== ''
    && Number.isFinite(e.timestamp) && !!e.fields && typeof e.fields === 'object' && !Array.isArray(e.fields);
}

function readAll() {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter(isValidEntry).map((e) => ({ ...e, label: typeof e.label === 'string' ? e.label.slice(0, 200) : null, fields: cleanFields(e.fields) }))
      : [];
  } catch {
    return [];
  }
}

function writeAll(entries) {
  try {
    localStorage.setItem(KEY, JSON.stringify(entries));
  } catch {
    // Storage full or disabled (private browsing): history silently stops
    // accumulating rather than breaking the download or print it rides
    // along with.
  }
}

/**
 * @param {{action: 'downloaded'|'printed', label: string, fields: object}} entry
 */
export function saveEntry({ action, label, fields }) {
  const entries = readAll();
  const record = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: Date.now(),
    action,
    label: label ? String(label).slice(0, 200) : null,
    fields: cleanFields(fields),
  };
  entries.unshift(record);
  if (entries.length > MAX_ENTRIES) entries.length = MAX_ENTRIES;
  writeAll(entries);
  return record;
}

export function listEntries() {
  return readAll();
}

/** Removes every saved envelope from this browser (the "Clear history" button). */
export function clearAll() {
  try { localStorage.removeItem(KEY); } catch { /* storage disabled: there is nothing stored to remove */ }
}

export function deleteEntry(id) {
  writeAll(readAll().filter((e) => e.id !== id));
}

/** The envelope size picked last time on this device, or '' if there is none or storage is blocked. */
export function lastEnvelope() {
  try { return str(localStorage.getItem(SIZE_KEY), 40); } catch { return ''; }
}

/** Remembers the envelope size picked, so the next visit opens on it. */
export function rememberEnvelope(id) {
  try { localStorage.setItem(SIZE_KEY, str(id, 40)); } catch { /* storage disabled: the size is just not remembered */ }
}
