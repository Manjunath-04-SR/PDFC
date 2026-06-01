const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile, execFileSync } = require('child_process');
const { nanoid } = require('nanoid');

// ---------------------------------------------------------------------------
// LibreOffice (best-fidelity Word <-> PDF) — used automatically if installed.
// ---------------------------------------------------------------------------
let sofficeCache;
function findSoffice() {
  if (sofficeCache !== undefined) return sofficeCache;

  if (process.env.SOFFICE_PATH && fs.existsSync(process.env.SOFFICE_PATH)) {
    return (sofficeCache = process.env.SOFFICE_PATH);
  }

  const absolute = [
    'C:/Program Files/LibreOffice/program/soffice.exe',
    'C:/Program Files (x86)/LibreOffice/program/soffice.exe',
    '/Applications/LibreOffice.app/Contents/MacOS/soffice',
    '/usr/bin/soffice',
    '/usr/local/bin/soffice',
    '/snap/bin/libreoffice',
  ];
  for (const p of absolute) {
    if (fs.existsSync(p)) return (sofficeCache = p);
  }

  // Fall back to whatever is on PATH.
  for (const cmd of ['soffice', 'libreoffice']) {
    try {
      execFileSync(cmd, ['--version'], { stdio: 'ignore' });
      return (sofficeCache = cmd);
    } catch {
      /* not on PATH */
    }
  }
  return (sofficeCache = null);
}

function runSoffice(soffice, inputPath, outDir) {
  // Unique profile dir lets concurrent conversions run safely.
  const profile = `file://${path.join(os.tmpdir(), 'lo_' + nanoid())}`;
  return new Promise((resolve, reject) => {
    execFile(
      soffice,
      [
        '--headless',
        '--norestore',
        '--nologo',
        `-env:UserInstallation=${profile}`,
        '--convert-to',
        'pdf:writer_pdf_Export',
        '--outdir',
        outDir,
        inputPath,
      ],
      { env: { ...process.env, LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8' }, timeout: 120000 },
      (err, stdout, stderr) => {
        if (err) return reject(new Error(`LibreOffice failed: ${stderr || err.message}`));
        resolve(stdout);
      }
    );
  });
}

/** Convert .docx -> PDF with LibreOffice. Returns true on success, false if unavailable. */
async function libreOfficeWordToPdf(inputPath, outputPath) {
  const soffice = findSoffice();
  if (!soffice) return false;

  const outDir = path.dirname(outputPath);
  await runSoffice(soffice, inputPath, outDir);

  // LibreOffice names the result <inputBaseName>.pdf in outDir.
  const produced = path.join(outDir, path.basename(inputPath, path.extname(inputPath)) + '.pdf');
  if (!fs.existsSync(produced)) throw new Error('LibreOffice produced no output file.');
  if (produced !== outputPath) await fs.promises.rename(produced, outputPath);
  return true;
}

// ---------------------------------------------------------------------------
// pdf2docx (best-fidelity PDF -> Word) — used automatically if installed.
// ---------------------------------------------------------------------------
let pythonCache;
function findPythonWithPdf2docx() {
  if (pythonCache !== undefined) return pythonCache;

  const candidates = process.env.PYTHON_PATH
    ? [process.env.PYTHON_PATH]
    : ['python3', 'python', 'py'];

  for (const cmd of candidates) {
    try {
      execFileSync(cmd, ['-c', 'import pdf2docx'], { stdio: 'ignore' });
      return (pythonCache = cmd);
    } catch {
      /* not available / module missing */
    }
  }
  return (pythonCache = null);
}

/** Convert PDF -> .docx with pdf2docx. Returns true on success, false if unavailable. */
async function pdf2docxPdfToWord(inputPath, outputPath) {
  const python = findPythonWithPdf2docx();
  if (!python) return false;

  const script =
    'import sys; from pdf2docx import Converter; ' +
    'cv = Converter(sys.argv[1]); cv.convert(sys.argv[2]); cv.close()';

  await new Promise((resolve, reject) => {
    execFile(python, ['-c', script, inputPath, outputPath], { timeout: 180000 }, (err, _o, stderr) => {
      if (err) return reject(new Error(`pdf2docx failed: ${stderr || err.message}`));
      resolve();
    });
  });
  return true;
}

function capabilities() {
  return {
    libreoffice: !!findSoffice(),
    pdf2docx: !!findPythonWithPdf2docx(),
  };
}

module.exports = {
  libreOfficeWordToPdf,
  pdf2docxPdfToWord,
  capabilities,
};
