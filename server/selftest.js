// Rich self-test for the converters. Run: node selftest.js
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel,
  Table, TableRow, TableCell, WidthType, ImageRun,
} = require('docx');
const conv = require('./lib/converters');
const { capabilities } = require('./lib/external');
const { loadUnicodeFonts } = require('./lib/fonts');

const TMP = path.join(__dirname, '.selftest');
fs.mkdirSync(TMP, { recursive: true });
const p = (n) => path.join(TMP, n);
const size = (f) => fs.statSync(f).size;

async function makeRichDocx() {
  const png = await sharp({
    create: { width: 240, height: 120, channels: 3, background: { r: 232, g: 25, b: 44 } },
  }).png().toBuffer();

  const cell = (text, opts = {}) =>
    new TableCell({
      children: [new Paragraph({ children: [new TextRun({ text, ...opts })] })],
    });

  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({ text: 'PDFly Fidelity Test', heading: HeadingLevel.HEADING_1 }),
          new Paragraph({ text: 'Section: Formatting', heading: HeadingLevel.HEADING_2 }),
          new Paragraph({
            children: [
              new TextRun('Mixed styling — '),
              new TextRun({ text: 'bold', bold: true }),
              new TextRun(', '),
              new TextRun({ text: 'italic', italics: true }),
              new TextRun(', '),
              new TextRun({ text: 'bold-italic', bold: true, italics: true }),
              new TextRun('. Unicode that previously broke: → ← ⇒ ≤ ≥ ≠ café résumé naïve €.'),
            ],
          }),
          new Paragraph({ text: 'Bullet one', bullet: { level: 0 } }),
          new Paragraph({ text: 'Bullet two with a longer line that should wrap onto a second visual line within the page content width to prove wrapping works.', bullet: { level: 0 } }),
          new Paragraph({ text: 'Numbered A', numbering: { reference: 'n', level: 0 } }),
          new Paragraph({ text: 'Section: Table', heading: HeadingLevel.HEADING_2 }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({ children: [cell('Selector', { bold: true }), cell('Example', { bold: true }), cell('Meaning', { bold: true })] }),
              new TableRow({ children: [cell('Descendant'), cell('div p'), cell('p inside div')] }),
              new TableRow({ children: [cell('Child'), cell('div > p'), cell('direct child only')] }),
              new TableRow({ children: [cell('Adjacent'), cell('h1 + p'), cell('next sibling')] }),
            ],
          }),
          new Paragraph({ text: 'Section: Image', heading: HeadingLevel.HEADING_2 }),
          new Paragraph({
            children: [new ImageRun({ data: png, transformation: { width: 240, height: 120 } })],
          }),
        ],
      },
    ],
    numbering: {
      config: [{ reference: 'n', levels: [{ level: 0, format: 'decimal', text: '%1.', start: 1 }] }],
    },
  });
  fs.writeFileSync(p('rich.docx'), await Packer.toBuffer(doc));
}

async function run() {
  const out = [];
  const ok = (n, d) => out.push(`✓ ${n}${d ? ' — ' + d : ''}`);

  const fontInfo = loadUnicodeFonts();
  out.push(`• Unicode font: ${fontInfo ? fontInfo.family : 'none (WinAnsi fallback)'}`);
  out.push(`• Engines: ${JSON.stringify(capabilities())}`);

  await makeRichDocx();

  await conv.wordToPdf(p('rich.docx'), p('rich.pdf'));
  if (size(p('rich.pdf')) < 800) throw new Error('word-to-pdf output too small');
  ok('word-to-pdf (tables/bold/bullets/image/unicode)', `${size(p('rich.pdf'))} bytes`);

  await conv.pdfToWord(p('rich.pdf'), p('rich-back.docx'));
  ok('pdf-to-word', `${size(p('rich-back.docx'))} bytes`);

  await conv.wordToPdf(p('rich.docx'), p('rich2.pdf'));
  await conv.mergePdfs([p('rich.pdf'), p('rich2.pdf')], p('merged.pdf'));
  ok('merge-pdf', `${size(p('merged.pdf'))} bytes`);

  const pages = await conv.splitPdf(p('merged.pdf'), p('split.zip'));
  ok('split-pdf', `${pages} pages`);

  const stats = await conv.compressPdf(p('merged.pdf'), p('comp.pdf'));
  ok('compress-pdf', `${stats.originalSize} -> ${stats.compressedSize} bytes`);

  await sharp({ create: { width: 500, height: 300, channels: 3, background: { r: 43, g: 127, b: 255 } } })
    .jpeg().toFile(p('a.jpg'));
  await conv.imagesToPdf([p('a.jpg')], p('img.pdf'));
  ok('image-to-pdf', `${size(p('img.pdf'))} bytes`);

  console.log('\nSELF-TEST PASSED:\n' + out.join('\n') + '\n');
  console.log('Inspect rich.pdf at:', p('rich.pdf'));
}

run().catch((err) => {
  console.error('\nSELF-TEST FAILED:\n', err);
  process.exit(1);
});
