# PDFly — PDF & Document Conversion App

A full-stack, iLovePDF-style web app for converting and organizing documents.
React + Tailwind frontend, Node + Express backend. **No system dependencies**
(no LibreOffice/Ghostscript required) — every conversion runs in pure JavaScript.

## Features

| Tool | Endpoint | Input | Output |
|------|----------|-------|--------|
| Word → PDF | `POST /api/convert/word-to-pdf` | `.docx` | `.pdf` |
| PDF → Word | `POST /api/convert/pdf-to-word` | `.pdf` | `.docx` |
| Merge PDF | `POST /api/merge-pdf` | multiple `.pdf` | `.pdf` |
| Split PDF | `POST /api/split-pdf` | `.pdf` | `.zip` (one PDF per page) |
| Compress PDF | `POST /api/compress-pdf` | `.pdf` | `.pdf` |
| Image → PDF | `POST /api/image-to-pdf` | `.jpg` / `.png` | `.pdf` |

- Drag & drop uploads, file previews, auto-download of results
- 50MB upload limit + file-type validation with friendly errors
- Uploaded & generated files auto-deleted after 10 minutes
- Responsive red/white UI (Plus Jakarta Sans + Inter)

## Project structure

```
/client      React + Vite + Tailwind frontend
/server      Express backend
  index.js   routes + upload handling
  lib/       converters, layout engine, file cleanup
/uploads     temp uploaded files (auto-cleaned)
/outputs     generated files (auto-cleaned)
```

## Getting started

```bash
# from the project root — installs root, server and client deps
npm run install:all

# start backend (:5000) and frontend (:5173) together
npm run dev
```

Then open **http://localhost:5173**. The Vite dev server proxies `/api/*`
to the Express backend on port 5000.

### Production build

```bash
npm run build      # builds the client into client/dist
npm start          # Express serves the API + built client on :5000
```

## Conversion engines (auto-detected)

The app picks the best available engine at runtime — no config needed. The
server prints what it found on startup, and `GET /api/health` returns it:

```json
{ "ok": true, "engines": { "libreoffice": false, "pdf2docx": false } }
```

| Conversion | If installed (best fidelity) | Built-in fallback (always works) |
|------------|------------------------------|----------------------------------|
| **Word → PDF** | **LibreOffice** (`soffice`) | `mammoth` → HTML → pure-JS layout engine |
| **PDF → Word** | **pdf2docx** (Python) | `pdf-parse` text → `docx` rebuild |

To enable the high-fidelity engines on your machine:

```bash
# LibreOffice — download from libreoffice.org (or `winget install LibreOffice`)
# pdf2docx:
pip install pdf2docx
```

The server auto-detects them (Windows/macOS/Linux paths, or `SOFFICE_PATH` /
`PYTHON_PATH` env vars to point at a specific binary).

## Implementation notes

- **Word → PDF (JS fallback)** — `mammoth` renders the `.docx` to semantic HTML
  (with embedded images), then a block-flow layout engine
  ([server/lib/htmlToPdf.js](server/lib/htmlToPdf.js)) flows it onto A4 pages
  with `pdf-lib`. It **embeds a real Unicode font** (Arial/Liberation/DejaVu,
  auto-detected — see [server/assets/fonts](server/assets/fonts)) so arrows,
  symbols and accented/non-Latin text render correctly. Headings, **bold/italic**,
  lists, **bordered tables** and images are preserved.
- **PDF → Word (JS fallback)** extracts the text layer with `pdf-parse` and
  rebuilds a `.docx`. (Scanned/image-only PDFs have no text layer.)
- **Merge / Split / Image → PDF** use `pdf-lib`; images are normalized with `sharp`.
- **Compress** re-serializes with object streams and strips metadata. For
  aggressive image recompression, install Ghostscript.
- **Binary safety:** PDFs and `.docx` are read/written as binary `Buffer`s
  (never as `utf8` strings) — forcing UTF-8 on binary data would corrupt them.
- **Errors** are logged server-side with the exact failing route, file and
  reason; the API also returns a `detail` field for quick debugging.
