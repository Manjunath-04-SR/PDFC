const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const fontkit = require('@pdf-lib/fontkit');
const { parse } = require('node-html-parser');
const { loadUnicodeFonts } = require('./fonts');

// A4 in PDF points (72 dpi).
const PAGE = { width: 595.28, height: 841.89 };
const MARGIN = 56; // ~0.78"
const CONTENT_WIDTH = PAGE.width - MARGIN * 2;

const TEXT_COLOR = rgb(0.1, 0.1, 0.1);
const BORDER_COLOR = rgb(0.75, 0.75, 0.75);
const HEADER_FILL = rgb(0.96, 0.96, 0.96);

// Per-tag styling. size in pt.
const BLOCK_STYLE = {
  h1: { size: 24, bold: true, spaceBefore: 14, spaceAfter: 8 },
  h2: { size: 19, bold: true, spaceBefore: 12, spaceAfter: 6 },
  h3: { size: 16, bold: true, spaceBefore: 10, spaceAfter: 6 },
  h4: { size: 14, bold: true, spaceBefore: 8, spaceAfter: 4 },
  h5: { size: 12, bold: true, spaceBefore: 8, spaceAfter: 4 },
  h6: { size: 11, bold: true, spaceBefore: 8, spaceAfter: 4 },
  p: { size: 11, bold: false, spaceBefore: 0, spaceAfter: 8 },
  li: { size: 11, bold: false, spaceBefore: 0, spaceAfter: 4 },
  blockquote: { size: 11, bold: false, italic: true, spaceBefore: 4, spaceAfter: 8, indent: 24 },
};

// ---------------------------------------------------------------------------
// WinAnsi fallback sanitizer (only used when no Unicode font is available)
// ---------------------------------------------------------------------------
const WINANSI_EXTRA = new Set([
  0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030,
  0x0160, 0x2039, 0x0152, 0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022,
  0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x017e, 0x0178,
]);
const TRANSLIT = {
  '→': '->', '←': '<-', '↑': '^', '↓': 'v', '↔': '<->',
  '⇒': '=>', '⇐': '<=', '⇔': '<=>',
  '≤': '<=', '≥': '>=', '≠': '!=', '≈': '~=', '≡': '==',
  '−': '-', '‐': '-', '‑': '-', '‒': '-', '―': '-',
  '′': "'", '″': '"', '✓': '*', '✔': '*', '✗': 'x', '✘': 'x',
};

function toWinAnsi(text) {
  let out = '';
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp === 0x09) out += ' ';
    else if ((cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa0 && cp <= 0xff) || WINANSI_EXTRA.has(cp)) out += ch;
    else if (TRANSLIT[ch] !== undefined) out += TRANSLIT[ch];
    else out += '?';
  }
  return out;
}

// With a real Unicode font we only strip zero-width / control junk; fontkit
// maps any genuinely missing glyph to .notdef without throwing.
function stripControl(text) {
  let out = '';
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp === 0x09) out += ' '; // tab -> space
    else if (cp < 0x20 || cp === 0x7f) continue; // control chars
    else if (cp === 0x200b || cp === 0x200c || cp === 0x200d || cp === 0x2060 || cp === 0xfeff) continue; // zero-width / BOM
    else out += ch;
  }
  return out;
}

/**
 * Convert a mammoth-produced HTML string into a PDF buffer using a small
 * block-flow layout engine. Embeds a Unicode font when one is available so
 * arrows, symbols and accented/non-Latin text render correctly; otherwise
 * falls back to standard fonts with transliteration.
 */
async function htmlToPdfBuffer(html) {
  const pdf = await PDFDocument.create();

  const unicode = loadUnicodeFonts();
  let fonts;
  let sanitize;
  if (unicode) {
    pdf.registerFontkit(fontkit);
    fonts = {
      regular: await pdf.embedFont(unicode.regular, { subset: true }),
      bold: await pdf.embedFont(unicode.bold, { subset: true }),
      italic: await pdf.embedFont(unicode.italic, { subset: true }),
      boldItalic: await pdf.embedFont(unicode.boldItalic, { subset: true }),
    };
    sanitize = stripControl;
  } else {
    fonts = {
      regular: await pdf.embedFont(StandardFonts.Helvetica),
      bold: await pdf.embedFont(StandardFonts.HelveticaBold),
      italic: await pdf.embedFont(StandardFonts.HelveticaOblique),
      boldItalic: await pdf.embedFont(StandardFonts.HelveticaBoldOblique),
    };
    sanitize = toWinAnsi;
  }

  const ctx = { pdf, fonts, sanitize, page: null, y: 0 };
  newPage(ctx);

  const root = parse(html || '<p></p>');
  for (const node of root.childNodes) {
    await renderNode(ctx, node, { bold: false, italic: false }, 0, null);
  }

  return Buffer.from(await pdf.save());
}

function newPage(ctx) {
  ctx.page = ctx.pdf.addPage([PAGE.width, PAGE.height]);
  ctx.y = PAGE.height - MARGIN;
}

function pickFont(fonts, bold, italic) {
  if (bold && italic) return fonts.boldItalic;
  if (bold) return fonts.bold;
  if (italic) return fonts.italic;
  return fonts.regular;
}

// Wrap a single-style string into lines that fit maxWidth.
function wrapText(ctx, text, font, size, maxWidth) {
  const clean = ctx.sanitize(text);
  const lines = [];
  for (const rawLine of clean.split('\n')) {
    let line = '';
    for (const word of rawLine.split(' ')) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    lines.push(line);
  }
  return lines;
}

// Recursively flatten inline content into styled text runs.
function collectRuns(node, style, runs) {
  if (node.nodeType === 3) {
    const text = node.rawText.replace(/\s+/g, ' ');
    if (text) runs.push({ text, ...style });
    return;
  }
  const tag = (node.tagName || '').toLowerCase();
  const next = { ...style };
  if (tag === 'strong' || tag === 'b') next.bold = true;
  if (tag === 'em' || tag === 'i') next.italic = true;
  if (tag === 'br') {
    runs.push({ text: '\n', ...style });
    return;
  }
  for (const child of node.childNodes) collectRuns(child, next, runs);
}

async function renderNode(ctx, node, style, indent, listMarker) {
  if (node.nodeType === 3) {
    const text = node.rawText.trim();
    if (text) drawRuns(ctx, [{ text, ...style }], BLOCK_STYLE.p, indent, null);
    return;
  }
  if (node.nodeType !== 1) return;

  const tag = (node.tagName || '').toLowerCase();

  if (tag === 'img') {
    await drawImage(ctx, node.getAttribute('src'));
    return;
  }

  if (tag === 'ul' || tag === 'ol') {
    let i = 1;
    for (const li of node.childNodes) {
      if ((li.tagName || '').toLowerCase() !== 'li') continue;
      const marker = tag === 'ol' ? `${i}.` : '•';
      await renderNode(ctx, li, style, indent + 18, marker);
      i++;
    }
    return;
  }

  if (tag === 'table') {
    drawTable(ctx, node);
    return;
  }

  if (BLOCK_STYLE[tag]) {
    const blockStyle = BLOCK_STYLE[tag];
    const runs = [];
    for (const child of node.childNodes) {
      collectRuns(child, { bold: !!blockStyle.bold, italic: !!blockStyle.italic }, runs);
    }
    drawRuns(ctx, runs, blockStyle, indent + (blockStyle.indent || 0), listMarker);
    return;
  }

  for (const child of node.childNodes) {
    await renderNode(ctx, child, style, indent, listMarker);
  }
}

// Lay out a list of styled runs as a wrapped block with word wrapping.
function drawRuns(ctx, runs, blockStyle, indent, listMarker) {
  const size = blockStyle.size;
  const leading = size * 1.4;
  const maxWidth = CONTENT_WIDTH - indent;

  ctx.y -= blockStyle.spaceBefore || 0;

  const tokens = [];
  for (const run of runs) {
    const parts = ctx.sanitize(run.text).split('\n');
    parts.forEach((part, idx) => {
      if (idx > 0) tokens.push({ newline: true });
      for (const word of part.split(' ')) {
        if (word) tokens.push({ word, bold: run.bold, italic: run.italic });
      }
    });
  }
  if (tokens.length === 0) {
    ctx.y -= blockStyle.spaceAfter || 0;
    return;
  }

  let lineTokens = [];
  let lineWidth = 0;
  let isFirstLine = true;

  const flush = () => {
    if (lineTokens.length === 0 && !isFirstLine) return;
    if (ctx.y - leading < MARGIN) newPage(ctx);
    let x = MARGIN + indent;
    if (isFirstLine && listMarker) {
      ctx.page.drawText(ctx.sanitize(listMarker), {
        x: MARGIN + indent - 18,
        y: ctx.y - size,
        size,
        font: ctx.fonts.regular,
        color: TEXT_COLOR,
      });
    }
    for (const t of lineTokens) {
      const font = pickFont(ctx.fonts, t.bold, t.italic);
      ctx.page.drawText(t.word, { x, y: ctx.y - size, size, font, color: TEXT_COLOR });
      x += font.widthOfTextAtSize(t.word + ' ', size);
    }
    ctx.y -= leading;
    lineTokens = [];
    lineWidth = 0;
    isFirstLine = false;
  };

  for (const t of tokens) {
    if (t.newline) {
      flush();
      continue;
    }
    const font = pickFont(ctx.fonts, t.bold, t.italic);
    const w = font.widthOfTextAtSize(t.word + ' ', size);
    if (lineWidth + w > maxWidth && lineTokens.length > 0) flush();
    lineTokens.push(t);
    lineWidth += w;
  }
  flush();

  ctx.y -= blockStyle.spaceAfter || 0;
}

// Render an HTML table as a real bordered grid with wrapped cell text.
function drawTable(ctx, tableNode) {
  const rows = tableNode.querySelectorAll('tr');
  if (!rows.length) return;

  const parsed = rows.map((tr) => {
    const cells = tr.querySelectorAll('th,td');
    return cells.map((c) => ({
      text: c.text.replace(/\s+/g, ' ').trim(),
      header: (c.tagName || '').toLowerCase() === 'th',
    }));
  });

  const numCols = Math.max(...parsed.map((r) => r.length), 1);
  const colWidth = CONTENT_WIDTH / numCols;
  const size = 10;
  const leading = size * 1.3;
  const padX = 5;
  const padY = 4;

  ctx.y -= 4; // small gap before table

  for (const row of parsed) {
    // Pre-wrap every cell to compute the row height.
    const cellLines = [];
    let maxLines = 1;
    for (let c = 0; c < numCols; c++) {
      const cell = row[c];
      if (!cell) {
        cellLines.push({ lines: [''], header: false });
        continue;
      }
      const font = pickFont(ctx.fonts, cell.header, false);
      const lines = wrapText(ctx, cell.text, font, size, colWidth - padX * 2);
      cellLines.push({ lines, header: cell.header });
      maxLines = Math.max(maxLines, lines.length);
    }
    const rowHeight = maxLines * leading + padY * 2;

    if (ctx.y - rowHeight < MARGIN) newPage(ctx);
    const top = ctx.y;

    for (let c = 0; c < numCols; c++) {
      const x = MARGIN + c * colWidth;
      const { lines, header } = cellLines[c];

      if (header) {
        ctx.page.drawRectangle({
          x, y: top - rowHeight, width: colWidth, height: rowHeight, color: HEADER_FILL,
        });
      }
      ctx.page.drawRectangle({
        x, y: top - rowHeight, width: colWidth, height: rowHeight,
        borderColor: BORDER_COLOR, borderWidth: 0.75,
      });

      const font = pickFont(ctx.fonts, header, false);
      lines.forEach((ln, i) => {
        ctx.page.drawText(ln, {
          x: x + padX,
          y: top - padY - size - i * leading,
          size,
          font,
          color: TEXT_COLOR,
        });
      });
    }
    ctx.y -= rowHeight;
  }

  ctx.y -= 8;
}

async function drawImage(ctx, src) {
  if (!src || !src.startsWith('data:')) return;
  try {
    const base64 = src.substring(src.indexOf(',') + 1);
    const bytes = Buffer.from(base64, 'base64');
    const isPng = src.includes('image/png');
    const img = isPng ? await ctx.pdf.embedPng(bytes) : await ctx.pdf.embedJpg(bytes);
    let { width, height } = img.scale(1);
    const scale = Math.min(CONTENT_WIDTH / width, 1);
    width *= scale;
    height *= scale;
    if (ctx.y - height < MARGIN) newPage(ctx);
    ctx.page.drawImage(img, { x: MARGIN, y: ctx.y - height, width, height });
    ctx.y -= height + 8;
  } catch {
    /* unsupported image — skip */
  }
}

module.exports = { htmlToPdfBuffer };
