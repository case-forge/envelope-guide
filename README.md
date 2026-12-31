# Envelope Guide

Puts the address block of a letter where a window envelope expects it. It is a web page with a live preview that makes the sheet as a PDF (or prints it). Everything is drawn on your own device: the page sends nothing anywhere.

This repository is refreshed as a whole with each release, so a pull request here is applied by hand rather than merged. The tool is live at https://caseforge.uk/envelope-guide/.

## The envelope presets

An A4 sheet with the masthead, the sender line, the addressee placed so it shows through the window, and optional fold and window guides. Envelope makers vary by a few millimetres, so the only reliable check is the envelope in your hand.

| Id | Envelope | Fold | Window |
| --- | --- | --- | --- |
| `dl-din-5008-b` | DIN 5008 Form B, tri-fold | Tri-fold | 20 mm across, 45 mm down, 85 × 45 mm |
| `dl-din-5008-a` | DIN 5008 Form A, tri-fold | Tri-fold | 20 mm across, 27 mm down, 85 × 45 mm |
| `dl-uk` | DL (110 × 220 mm), tri-fold | Tri-fold | 20 mm across, 47 mm down, 90 × 40 mm |
| `c5` | C5 (162 × 229 mm), bi-fold | Bi-fold | 20 mm across, 42 mm down, 90 × 40 mm |
| `c4` | C4 (229 × 324 mm), no fold | No fold | 20 mm across, 55 mm down, 90 × 40 mm |

The default is `dl-din-5008-b`. Many templates label the two DIN 5008 forms the wrong way round: Form B puts the address 45 mm down, and Form A puts it 27 mm down. The DL, C5 and C4 presets have no standard behind them, so the address sits 9.5 mm into the window in case the sheet rides a little high.

Text that Helvetica cannot draw (Welsh, Polish, Turkish and similar letters) is drawn in Liberation Sans (SIL Open Font License), fetched only when needed. A character no font has is replaced by `?` and reported.

## Running the site

You need Hugo (extended, 0.165 or later) and Node 22 or later.

```sh
npm ci            # the one dev dependency the tests use
hugo server       # the site at http://localhost:1313/
npm run build     # hugo, then the offline service worker: the site is in public/
```

The site must be served at the root of its own host name, because it addresses its scripts and styles as `/js/...`, `/css/...` and `/vendor/...`. Set the address with `--baseURL` when you build. `static/_headers` carries the Content-Security-Policy the tool is built for (no inline script or style, nothing from another host); Cloudflare Pages and Netlify read it as it is, and any other host should send the same headers.

Offline mode: the tool works with the network off after one visit, and updates itself when the site does. `?nosw=1` on the address removes the offline copy from that browser. To remove it for everyone, set `enabled = false` under `[params.offline]` in `hugo.toml` and deploy.

## Tests

`npm test` runs the browser modules under Node. The tests that read PDF text or pixels use `pdftotext` and `pdftoppm` when they are installed and skip themselves when they are not.

## Changes

See [Releases](https://github.com/case-forge/envelope-guide/releases). The last one with the command line tool, logo upload and accent colour is v1.2.0.

## Licence

The code is under the Mozilla Public License 2.0 (`LICENSE`). Third party components are listed in `NOTICE`, with the full text of each licence in `THIRD-PARTY-LICENSES/`. The CaseForge name and mark are not covered by that licence.
