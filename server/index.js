const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const { nanoid } = require('nanoid');

const { UPLOAD_DIR, OUTPUT_DIR, scheduleDelete, startCleanupSweep } = require('./lib/files');
const { capabilities } = require('./lib/external');
const {
  wordToPdf,
  pdfToWord,
  mergePdfs,
  splitPdf,
  compressPdf,
  imagesToPdf,
} = require('./lib/converters');

const PORT = process.env.PORT || 5000;
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

const app = express();
app.use(cors());
app.use(express.json());

// ---------------------------------------------------------------------------
// Upload handling
// ---------------------------------------------------------------------------
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${nanoid()}${ext}`);
  },
});

// Map of accepted extensions per logical type.
const EXT = {
  docx: ['.docx'],
  pdf: ['.pdf'],
  image: ['.jpg', '.jpeg', '.png'],
};

function fileFilterFor(types) {
  const allowed = types.flatMap((t) => EXT[t]);
  return (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) return cb(null, true);
    cb(new MulterTypeError(`Unsupported file type "${ext}". Allowed: ${allowed.join(', ')}`));
  };
}

// Custom error so we can return a clean 400 instead of a generic 500.
class MulterTypeError extends Error {}

function uploader(types, { multiple = false, maxCount = 20 } = {}) {
  const mw = multer({
    storage,
    limits: { fileSize: MAX_FILE_SIZE, files: multiple ? maxCount : 1 },
    fileFilter: fileFilterFor(types),
  });
  return multiple ? mw.array('files', maxCount) : mw.single('file');
}

// Wrap an upload middleware so multer/filter errors become JSON 400s.
function handleUpload(mw) {
  return (req, res, next) => {
    mw(req, res, (err) => {
      if (!err) return next();
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'File too large. Maximum size is 50MB.' });
      }
      if (err instanceof MulterTypeError) {
        return res.status(400).json({ error: err.message });
      }
      return res.status(400).json({ error: err.message || 'Upload failed.' });
    });
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function outPath(ext) {
  return path.join(OUTPUT_DIR, `${nanoid()}.${ext}`);
}

// Send a file as a download, then schedule input + output for cleanup.
function sendDownload(res, filePath, downloadName, cleanupPaths = []) {
  res.download(filePath, downloadName, (err) => {
    for (const p of [...cleanupPaths, filePath]) scheduleDelete(p);
    if (err && !res.headersSent) {
      res.status(500).json({ error: 'Failed to send file.' });
    }
  });
}

// Wrap async route handlers so thrown errors are cleaned up + reported.
function route(handler) {
  return async (req, res) => {
    const inputs = req.file ? [req.file.path] : (req.files || []).map((f) => f.path);
    const names = req.file ? [req.file.originalname] : (req.files || []).map((f) => f.originalname);
    try {
      await handler(req, res, inputs);
    } catch (err) {
      // Detailed, exact failure reason in the server log.
      console.error(
        `\n[CONVERSION FAILED] ${req.method} ${req.originalUrl}` +
          `\n  files: ${names.join(', ') || '(none)'}` +
          `\n  reason: ${err && err.message}` +
          `\n${err && err.stack ? err.stack : ''}\n`
      );
      for (const p of inputs) scheduleDelete(p, 0);
      if (!res.headersSent) {
        res.status(500).json({
          error: 'Conversion failed. Please check your file and try again.',
          detail: err && err.message ? String(err.message) : undefined,
        });
      }
    }
  };
}

function requireFile(req, res) {
  if (!req.file) {
    res.status(400).json({ error: 'No file uploaded.' });
    return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------
app.get('/api/health', (_req, res) => res.json({ ok: true, engines: capabilities() }));

// Word -> PDF
app.post(
  '/api/convert/word-to-pdf',
  handleUpload(uploader(['docx'])),
  route(async (req, res, inputs) => {
    if (!requireFile(req, res)) return;
    const out = outPath('pdf');
    await wordToPdf(req.file.path, out);
    const name = baseName(req.file.originalname) + '.pdf';
    sendDownload(res, out, name, inputs);
  })
);

// PDF -> Word
app.post(
  '/api/convert/pdf-to-word',
  handleUpload(uploader(['pdf'])),
  route(async (req, res, inputs) => {
    if (!requireFile(req, res)) return;
    const out = outPath('docx');
    await pdfToWord(req.file.path, out);
    const name = baseName(req.file.originalname) + '.docx';
    sendDownload(res, out, name, inputs);
  })
);

// Merge PDFs
app.post(
  '/api/merge-pdf',
  handleUpload(uploader(['pdf'], { multiple: true })),
  route(async (req, res, inputs) => {
    if (!req.files || req.files.length < 2) {
      return res.status(400).json({ error: 'Please upload at least 2 PDF files to merge.' });
    }
    const out = outPath('pdf');
    await mergePdfs(inputs, out);
    sendDownload(res, out, 'merged.pdf', inputs);
  })
);

// Split PDF -> zip of pages
app.post(
  '/api/split-pdf',
  handleUpload(uploader(['pdf'])),
  route(async (req, res, inputs) => {
    if (!requireFile(req, res)) return;
    const out = outPath('zip');
    await splitPdf(req.file.path, out);
    const name = baseName(req.file.originalname) + '-pages.zip';
    sendDownload(res, out, name, inputs);
  })
);

// Compress PDF
app.post(
  '/api/compress-pdf',
  handleUpload(uploader(['pdf'])),
  route(async (req, res, inputs) => {
    if (!requireFile(req, res)) return;
    const out = outPath('pdf');
    const stats = await compressPdf(req.file.path, out);
    res.setHeader('X-Original-Size', stats.originalSize);
    res.setHeader('X-Compressed-Size', stats.compressedSize);
    const name = baseName(req.file.originalname) + '-compressed.pdf';
    sendDownload(res, out, name, inputs);
  })
);

// Image(s) -> PDF
app.post(
  '/api/image-to-pdf',
  handleUpload(uploader(['image'], { multiple: true })),
  route(async (req, res, inputs) => {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'No image uploaded.' });
    }
    const out = outPath('pdf');
    await imagesToPdf(inputs, out);
    sendDownload(res, out, 'images.pdf', inputs);
  })
);

function baseName(filename) {
  return path.basename(filename, path.extname(filename)) || 'document';
}

// In production, serve the built client.
const clientDist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

app.listen(PORT, () => {
  startCleanupSweep();
  const caps = capabilities();
  console.log(`\n  PDFly server running on http://localhost:${PORT}`);
  console.log(`  Engines  →  LibreOffice: ${caps.libreoffice ? 'yes' : 'no (JS fallback)'}` +
    ` | pdf2docx: ${caps.pdf2docx ? 'yes' : 'no (JS fallback)'}\n`);
});
