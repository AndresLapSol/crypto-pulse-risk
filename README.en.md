# 📊 Crypto-Pulse Risk

*[Leer en español](README.md)*

Expert system for crypto risk analysis with **explainable reasoning**: every verdict
comes with a "Glass Box" that details, step by step, which signals were detected in
the text and how the result was reached — no black box.

The project exists in two forms:

- **[`extension/`](extension/)** — a browser extension (Manifest V3, plain
  JavaScript, no backend) that analyzes the content of the active tab directly:
  web pages, news articles and PDF whitepapers. **This is the active, recommended
  version.**
- **[`app.py`](app.py) + [`crypto_riesgos.py`](crypto_riesgos.py)** — the original
  Streamlit/Python prototype, with the rule engine built on top of
  [`experta`](https://github.com/nilp0inter/experta). Kept as a historical reference
  and as a way to verify that the extension's engine faithfully reproduces its
  behavior.

> ⚠️ **Disclaimer**: this tool is an educational/informational aid based on keyword
> matching, not financial advice or a substitute for doing your own research (DYOR)
> before investing.

---

## Table of contents

- [What does it do?](#what-does-it-do)
- [Browser extension](#browser-extension)
  - [Features](#features)
  - [Installation](#installation-developer-mode)
  - [Code structure](#code-structure)
  - [How the rule engine works](#how-the-rule-engine-works)
  - [Tests](#tests)
  - [Known limitations](#known-limitations)
- [Original prototype (Streamlit)](#original-prototype-streamlit)
- [Vendored third-party libraries](#vendored-third-party-libraries)
- [License](#license)

---

## What does it do?

Two analysis modes, each with its own rule engine and configurable weight panel
("Expert Panel"):

| Mode                  | Analyzes                                                     | Verdict                            |
| ---------------------- | -------------------------------------------------------------- | ------------------------------------ |
| 🆕 **New Project**    | A new token/project's whitepaper: team opacity, lack of audit, reported volatility. | ✅ ACCEPTABLE · ⚠️ CAUTION · 🛑 DENIED |
| 📈 **Market News**    | A news article about an existing cryptocurrency: regulatory risk, security incidents, market sentiment. | 🟢 BUY · 🟡 HOLD · 🔴 SELL |

The mode is suggested automatically based on the detected content (with a manual
toggle always available), and every result includes the **reasoning log**: an
explicit list of what was found (or not) in each category, so that "no signal" is
never visually confused with "everything is fine."

## Browser extension

### Features

- **Automatic content detection** on the active tab: page text, an embedded PDF
  (even inside the browser's native viewer, via `webNavigation.getAllFrames`, with
  several fallback methods for JS viewers like "PDF Embedder"), or a directly-loaded
  PDF.
- **Real PDF text extraction** with [pdf.js](https://mozilla.github.io/pdf.js/),
  vendored locally — no manual copy/paste required.
- **OCR fallback** ([Tesseract.js](https://tesseract.projectnaptha.com/), bilingual
  English/Spanish) for PDFs whose font has no `ToUnicode` table (common in documents
  exported from design tools): in those cases the extracted text is unrecoverable by
  normal software, and the only way forward is rendering each page as an image and
  recognizing the text visually. This is an explicit user action (never automatic,
  since it's noticeably slower), with per-page progress shown.
- **Bilingual vocabulary** (Spanish + English) in both engines, including real names
  of smart-contract auditing firms (CertiK, Hacken, PeckShield...).
- **Count-based scoring** (not "first match wins") in the market engine, so a single
  isolated word in a long text doesn't trigger the maximum risk score.
- **Per-tab cache** across popup openings: since an extension popup is completely
  destroyed when closed, the already-resolved text is saved (avoiding repeating a PDF
  extraction, and especially a multi-second-per-page OCR run) when reopening on the
  same tab. A 🔄 button forces a real re-read.
- **No backend, no telemetry, no outbound network calls of its own**: all
  dependencies (pdf.js, Tesseract.js and their language data) are vendored locally
  inside the extension. The only network request the extension makes is downloading
  the PDF the user is actually looking at.
- **Optional, on-demand host permissions** (`chrome.permissions.request`), requested
  only when a PDF needs to be downloaded from a different origin than the page.

### Installation (developer mode)

Not published on any extension store yet, so it's installed in "developer mode" —
just as fast, a couple extra clicks.

**0. Get the code:**

```bash
git clone https://github.com/AndresLapSol/crypto-pulse-risk.git
```

(or, without git, the green "Code" → "Download ZIP" button on GitHub and unzip it).
No `npm install` or build step required: it's vanilla JavaScript loaded as native ES
modules directly by the browser.

**Chrome / Edge / Brave / Opera:**

1. Go to `chrome://extensions` (or the browser's equivalent).
2. Enable "Developer mode" (top right).
3. "Load unpacked" → select the `extension/` folder inside what you just
   cloned/unzipped.
4. The 📊 icon shows up in the toolbar — open it on any page or PDF to analyze it.

**Firefox (≥ 109):**

1. Go to `about:debugging#/runtime/this-firefox`.
2. "Load Temporary Add-on…" → select `extension/manifest.json`.

> On Firefox, the temporary add-on uninstalls itself when the browser closes
> (a Firefox limitation for unsigned extensions) — you'll need to repeat the step
> above each session. On Chrome/Edge/Brave/Opera it stays installed until you
> remove it.

### Code structure

```
extension/
├── manifest.json              Manifest V3
├── package.json                Only for node --test (no npm dependencies)
├── src/
│   ├── lib/
│   │   ├── risk-engine.js      "New Project" engine (faithful port of crypto_riesgos.py)
│   │   ├── market-engine.js    "Market News" engine
│   │   ├── mode-detector.js    Automatic mode-detection heuristic
│   │   ├── pdf-extractor.js    Real PDF text extraction (pdf.js)
│   │   ├── ocr-extractor.js    OCR fallback (Tesseract.js)
│   │   ├── text-legibility.js  Heuristic: is the extracted text legible or garbage?
│   │   └── browser-api.js      Cross-browser chrome.* / browser.* shim
│   ├── content/
│   │   ├── extract-text.js     Extracts the "article" text from a page
│   │   └── find-pdf-url.js     Locates an embedded PDF's URL in the DOM
│   └── popup/
│       ├── popup.html
│       ├── popup.css
│       └── popup.js            Orchestration: UI, extraction, cache, analysis
├── vendor/
│   ├── pdfjs/                  Vendored pdf.js (see its own README)
│   └── tesseract/              Tesseract.js + language data (see its own README)
├── tests/                      node --test (see tests/README.md)
├── tools/generate-icons.ps1    Generates the PNG icons (not packaged)
└── icons/
```

### How the rule engine works

Both engines are **deliberately simple and auditable**: keyword/phrase matching per
category and severity (high/medium/low), combined into a weighted average using the
Expert Panel's weights. There's no language model, no black box — that's the whole
point of the "Glass Box": anyone can read the code and know exactly why a verdict was
reached.

The "New Project" engine is a 1:1 port of the original Python engine
(`crypto_riesgos.py`, built with `experta`), intentionally keeping its quirks
(truncation instead of rounding, substring matching, "first matching category wins"
priority). The vocabulary was expanded compared to the original to cover real
whitepaper language (bilingual, real auditor names, etc.) — the details of each
expansion are documented in the header comments of
[`risk-engine.js`](extension/src/lib/risk-engine.js).

The "Market News" engine is a later addition with a different approach (count-based
scoring instead of "first match wins"), designed for long texts such as full articles
or PDFs, where a single isolated word shouldn't trigger the maximum risk score.

### Tests

```bash
cd extension
npm test
```

See [`tests/README.md`](extension/tests/README.md) for details on what each file
covers, and which parts (the ones depending on browser APIs) are verified manually
instead.

### Known limitations

- **Keyword-based, not language understanding**: false positives/negatives can occur
  with unusual phrasing, negation or irony. Several such cases are documented (and
  fixed where found) directly in the code comments and tests.
- Automatic mode detection is a word-count heuristic; the manual toggle is always
  available if it gets it wrong.
- OCR is noticeably slower (several seconds per page) and capped at 15 pages per
  document.
- Only analyzes text: it doesn't interpret charts, complex tables or images.
- Not a substitute for professional financial advice.

## Original prototype (Streamlit)

Reference Python version, with the rule engine built as an expert system on top of
`experta`. It serves as the original specification and as a way to cross-check that
the extension's JS engine reproduces the same behavior.

```bash
python -m venv .venv
.venv\Scripts\activate        # Windows
pip install -r requirements.txt
streamlit run app.py
```

## Vendored third-party libraries

The extension has no npm or network dependencies: it vendors everything it needs
locally, each with its own `README.md`/`LICENSE` inside `extension/vendor/`:

| Library | Version | Purpose | License |
| --- | --- | --- | --- |
| [pdf.js](https://mozilla.github.io/pdf.js/) | 6.2.108 (legacy) | PDF text extraction and page rendering | Apache-2.0 |
| [Tesseract.js](https://tesseract.projectnaptha.com/) | 7.0.0 (core 6.1.2, `simd-lstm`) | OCR fallback for PDFs with a font lacking `ToUnicode` | Apache-2.0 |
| [tessdata_fast](https://github.com/naptha/tessdata) | 4.0.0 | English/Spanish language data for Tesseract.js | Apache-2.0 |

The Python prototype uses [Streamlit](https://streamlit.io/) and
[`experta`](https://github.com/nilp0inter/experta) (see
[`requirements.txt`](requirements.txt)).

## License

Own code licensed under [GPL-3.0](LICENSE): anyone can use, copy and modify this
project, but any redistribution (as-is or modified) must preserve the original
attribution and also be published openly under GPL-3.0 — it cannot be turned into
closed proprietary software.

The libraries vendored under `extension/vendor/` (pdf.js, Tesseract.js,
tessdata_fast) keep their own Apache-2.0 license — see the `LICENSE`/`README.md`
inside each of their folders. Apache-2.0 is compatible with GPL-3.0 (they can be
combined without conflict, see the
[FSF's compatibility list](https://www.gnu.org/licenses/license-list.html#apache2)).
