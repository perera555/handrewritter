# AI Smart Document Reader

Read, write out, edit, rewrite, design, convert, print and export documents in Sinhala, English and Tamil.
The interface is in Sinhala by default, with English and Tamil available.

## Features

- **Reader**: upload PDF, PNG, JPG, JPEG, WEBP, TIFF, DOCX or TXT files. Text is extracted exactly as written; the original upload is never changed.
- **Manual entry**: type with a Singlish (Roman to Sinhala) keyboard or the on-screen Sinhala keyboard.
- **Voice**: dictate live, or upload a recording; the words are written as spoken (Chrome or Edge 135+).
- **Rewriter**: grammar and spelling correction, 10 rewrite styles, summaries, translation, with side-by-side comparison. Needs an API key.
- **Editor**: fonts, headings, spacing, alignment, tables, images, page breaks, undo and redo.
- **PDF designer**: paper size, margins, title, logo, header, footer and page numbers. Sinhala and Tamil fonts are embedded.
- **Converter and images**: export to PDF, PNG, JPG, DOCX or TXT; images at 150, 300 or 600 DPI; combine images into one PDF; split PDFs into pages.
- **Print, downloads, share links and version history**: compare, restore and rename versions.

## Setup

```bash
npm install
npx puppeteer browsers install chrome-headless-shell   # used to render PDFs
cp .env.example .env.local                             # optional: add ANTHROPIC_API_KEY
npm run dev
```

Open http://localhost:3000 and register an account.

### Reading documents: with or without an API key

| | Without key | With `ANTHROPIC_API_KEY` |
|---|---|---|
| Printed text (PDF or image) | Offline Tesseract (language data downloads on first use) | Claude |
| Handwriting | Not supported: shows a clear error | Claude |
| Correct, rewrite, translate | Disabled | Enabled |

Data (SQLite database and files) is stored in `./data`, which git ignores.
