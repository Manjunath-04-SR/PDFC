const fs = require('fs');
const path = require('path');

// Where a user can drop their own TTFs to override system fonts. Highest priority.
const BUNDLED_DIR = path.join(__dirname, '..', 'assets', 'fonts');

// Candidate system fonts per style, in priority order, across OSes.
// First existing file wins. Arial (Windows), Liberation/DejaVu (Linux),
// Arial/Helvetica (macOS) all give broad Unicode coverage.
const CANDIDATES = {
  regular: [
    path.join(BUNDLED_DIR, 'Regular.ttf'),
    'C:/Windows/Fonts/arial.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/truetype/freefont/FreeSans.ttf',
    '/Library/Fonts/Arial.ttf',
    '/System/Library/Fonts/Supplemental/Arial.ttf',
  ],
  bold: [
    path.join(BUNDLED_DIR, 'Bold.ttf'),
    'C:/Windows/Fonts/arialbd.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf',
    '/Library/Fonts/Arial Bold.ttf',
    '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
  ],
  italic: [
    path.join(BUNDLED_DIR, 'Italic.ttf'),
    'C:/Windows/Fonts/ariali.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Italic.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf',
    '/usr/share/fonts/truetype/freefont/FreeSansOblique.ttf',
    '/Library/Fonts/Arial Italic.ttf',
    '/System/Library/Fonts/Supplemental/Arial Italic.ttf',
  ],
  boldItalic: [
    path.join(BUNDLED_DIR, 'BoldItalic.ttf'),
    'C:/Windows/Fonts/arialbi.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-BoldItalic.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-BoldOblique.ttf',
    '/usr/share/fonts/truetype/freefont/FreeSansBoldOblique.ttf',
    '/Library/Fonts/Arial Bold Italic.ttf',
    '/System/Library/Fonts/Supplemental/Arial Bold Italic.ttf',
  ],
};

function findFirst(list) {
  for (const p of list) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {
      /* ignore */
    }
  }
  return null;
}

let cache; // memoize across requests

/**
 * Locate a Unicode TrueType font family on the host machine. Returns the raw
 * font buffers for the four styles, or null if nothing suitable is installed
 * (in which case the caller falls back to pdf-lib's standard WinAnsi fonts).
 */
function loadUnicodeFonts() {
  if (cache !== undefined) return cache;

  const regularPath = findFirst(CANDIDATES.regular);
  if (!regularPath) {
    cache = null;
    return cache;
  }

  // Fall back to the regular face for any missing style variant.
  const boldPath = findFirst(CANDIDATES.bold) || regularPath;
  const italicPath = findFirst(CANDIDATES.italic) || regularPath;
  const boldItalicPath = findFirst(CANDIDATES.boldItalic) || boldPath;

  try {
    cache = {
      family: path.basename(regularPath),
      regular: fs.readFileSync(regularPath),
      bold: fs.readFileSync(boldPath),
      italic: fs.readFileSync(italicPath),
      boldItalic: fs.readFileSync(boldItalicPath),
    };
  } catch {
    cache = null;
  }
  return cache;
}

module.exports = { loadUnicodeFonts };
