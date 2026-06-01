const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const archiver = require('archiver');
const mammoth = require('mammoth');
const pdfParse = require('pdf-parse');
const sharp = require('sharp');
const { PDFDocument, rgb } = require('pdf-lib');
const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
} = require('docx');
const { htmlToPdfBuffer } = require('./htmlToPdf');
const { libreOfficeWordToPdf, pdf2docxPdfToWord } = require('./external');

const A4 = { width: 595.28, height: 841.89 };
const IMG_MARGIN = 36;

/**
 * Word (.docx) -> PDF.
 * Prefers LibreOffice (highest fidelity) when it is installed; otherwise
 * mammoth renders the document to semantic HTML (with inline base64 images)
 * and our layout engine flows it onto A4 pages with embedded Unicode fonts.
 */
async function wordToPdf(inputPath, outputPath) {
  if (await libreOfficeWordToPdf(inputPath, outputPath)) return;
  await wordToPdfJs(inputPath, outputPath);
}

async function wordToPdfJs(inputPath, outputPath) {
  const { value: html } = await mammoth.convertToHtml(
    { path: inputPath },
    {
      convertImage: mammoth.images.imgElement(async (image) => {
        const buf = await image.read('base64');
        return { src: `data:${image.contentType};base64,${buf}` };
      }),
    }
  );
  const pdfBuffer = await htmlToPdfBuffer(html);
  await fsp.writeFile(outputPath, pdfBuffer);
}

/**
 * PDF -> Word (.docx).
 * Prefers the pdf2docx Python library (preserves layout/tables) when it is
 * installed; otherwise extracts the text layer with pdf-parse and rebuilds a
 * .docx, preserving paragraph breaks.
 */
async function pdfToWord(inputPath, outputPath) {
  if (await pdf2docxPdfToWord(inputPath, outputPath)) return;
  await pdfToWordJs(inputPath, outputPath);
}

async function pdfToWordJs(inputPath, outputPath) {
  const data = await pdfParse(await fsp.readFile(inputPath));
  const blocks = (data.text || '')
    .split(/\n\s*\n/) // blank line => new paragraph
    .map((b) => b.trim())
    .filter(Boolean);

  const paragraphs = blocks.length
    ? blocks.map(
        (block) =>
          new Paragraph({
            children: block
              .split('\n')
              .flatMap((line, i) =>
                i === 0
                  ? [new TextRun(line)]
                  : [new TextRun({ text: line, break: 1 })]
              ),
            spacing: { after: 160 },
          })
      )
    : [
        new Paragraph({
          children: [
            new TextRun({
              text: 'No extractable text was found in this PDF (it may be a scanned image).',
              italics: true,
            }),
          ],
        }),
      ];

  const doc = new Document({
    sections: [{ properties: {}, children: paragraphs }],
  });
  const buffer = await Packer.toBuffer(doc);
  await fsp.writeFile(outputPath, buffer);
}

/** Merge several PDFs into one, in the order given. */
async function mergePdfs(inputPaths, outputPath) {
  const merged = await PDFDocument.create();
  for (const p of inputPaths) {
    const src = await PDFDocument.load(await fsp.readFile(p));
    const pages = await merged.copyPages(src, src.getPageIndices());
    pages.forEach((pg) => merged.addPage(pg));
  }
  await fsp.writeFile(outputPath, await merged.save());
}

/** Split a PDF into one PDF per page, bundled into a .zip. */
async function splitPdf(inputPath, outputZipPath) {
  const src = await PDFDocument.load(await fsp.readFile(inputPath));
  const pageCount = src.getPageCount();

  const output = fs.createWriteStream(outputZipPath);
  const archive = archiver('zip', { zlib: { level: 9 } });

  const done = new Promise((resolve, reject) => {
    output.on('close', resolve);
    archive.on('error', reject);
  });
  archive.pipe(output);

  for (let i = 0; i < pageCount; i++) {
    const single = await PDFDocument.create();
    const [page] = await single.copyPages(src, [i]);
    single.addPage(page);
    const bytes = await single.save();
    archive.append(Buffer.from(bytes), { name: `page-${i + 1}.pdf` });
  }

  await archive.finalize();
  await done;
  return pageCount;
}

/**
 * Compress a PDF. pdf-lib re-serializes with object streams enabled and drops
 * heavy metadata, which shrinks many real-world PDFs. (For aggressive
 * image-recompression a tool like Ghostscript would be needed.)
 */
async function compressPdf(inputPath, outputPath) {
  const original = await fsp.readFile(inputPath);
  const pdf = await PDFDocument.load(original, { updateMetadata: false });
  pdf.setTitle('');
  pdf.setAuthor('');
  pdf.setSubject('');
  pdf.setKeywords([]);
  pdf.setProducer('PDFly');
  pdf.setCreator('PDFly');

  const bytes = await pdf.save({ useObjectStreams: true });
  // Never hand back something larger than the original.
  const out = bytes.length < original.length ? Buffer.from(bytes) : original;
  await fsp.writeFile(outputPath, out);

  return {
    originalSize: original.length,
    compressedSize: out.length,
    saved: Math.max(0, original.length - out.length),
  };
}

/** Convert one or more JPG/PNG images into a PDF (one image per page). */
async function imagesToPdf(inputPaths, outputPath) {
  const pdf = await PDFDocument.create();

  for (const imgPath of inputPaths) {
    // Normalise everything through sharp so odd formats/orientation are handled.
    const meta = await sharp(imgPath).metadata();
    const useJpg = meta.format === 'jpeg' || meta.format === 'jpg';
    const buf = useJpg
      ? await sharp(imgPath).rotate().jpeg({ quality: 90 }).toBuffer()
      : await sharp(imgPath).rotate().png().toBuffer();

    const img = useJpg ? await pdf.embedJpg(buf) : await pdf.embedPng(buf);

    const page = pdf.addPage([A4.width, A4.height]);
    const maxW = A4.width - IMG_MARGIN * 2;
    const maxH = A4.height - IMG_MARGIN * 2;
    const scale = Math.min(maxW / img.width, maxH / img.height, 1);
    const w = img.width * scale;
    const h = img.height * scale;
    page.drawImage(img, {
      x: (A4.width - w) / 2,
      y: (A4.height - h) / 2,
      width: w,
      height: h,
    });
  }

  await fsp.writeFile(outputPath, await pdf.save());
}

module.exports = {
  wordToPdf,
  pdfToWord,
  mergePdfs,
  splitPdf,
  compressPdf,
  imagesToPdf,
};
