const fs = require('fs')
const path = require('path')
const { Image, createCanvas } = require('canvas')
const opentype = require('opentype.js')

// What ascii.png holds, 16 letters per row of 8x8 pixels (vanilla's assets/minecraft/font/include/default.json).
// The first two rows are empty. ponytail: letters outside of it use the browser's font; accented.png has more.
const ROWS = [
  '', '',
  ' !"#$%&\'()*+,-./', '0123456789:;<=>?', '@ABCDEFGHIJKLMNO', 'PQRSTUVWXYZ[\\]^_', '`abcdefghijklmno', 'pqrstuvwxyz{|}~',
  '', '\0\0\0\0\0\0\0\0\0\0\0\0\u00a3\0\0\u0192', '\0\0\0\0\0\0\u00aa\u00ba\0\0\u00ac\0\0\0\u00ab\u00bb',
  '\u2591\u2592\u2593\u2502\u2524\u2561\u2562\u2556\u2555\u2563\u2551\u2557\u255d\u255c\u255b\u2510',
  '\u2514\u2534\u252c\u251c\u2500\u253c\u255e\u255f\u255a\u2554\u2569\u2566\u2560\u2550\u256c\u2567',
  '\u2568\u2564\u2565\u2559\u2558\u2552\u2553\u256b\u256a\u2518\u250c\u2588\u2584\u258c\u2590\u2580',
  '\0\0\0\0\0\0\0\0\0\0\0\0\0\u2205\u2208', '\u2261\u00b1\u2265\u2264\u2320\u2321\u00f7\u2248\u00b0\u2219\0\u221a\u207f\u00b2\u25a0'
]
const SIZE = 8 // a letter is 8 pixels high, 7 above the baseline
const PX = 128 // font units per pixel, so that at 8px one font pixel is one screen pixel

// The letters of the version's textures as a font file: every pixel becomes a square.
function buildFont (mcAssets) {
  const img = new Image()
  img.src = fs.readFileSync(path.join(mcAssets.directory, 'font', 'ascii.png'))
  const ctx = createCanvas(img.width, img.height).getContext('2d')
  ctx.drawImage(img, 0, 0)
  const { data } = ctx.getImageData(0, 0, img.width, img.height)

  const glyphs = [new opentype.Glyph({ name: '.notdef', unicode: 0, advanceWidth: 6 * PX, path: new opentype.Path() })]
  ROWS.forEach((row, r) => [...row].forEach((char, c) => {
    if (char === '\0') return
    const outline = new opentype.Path()
    let width = char === ' ' ? 3 : 0
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        if (!data[((r * SIZE + y) * img.width + c * SIZE + x) * 4 + 3]) continue
        width = Math.max(width, x + 1)
        const [left, right, top, bottom] = [x * PX, (x + 1) * PX, (7 - y) * PX, (6 - y) * PX]
        outline.moveTo(left, bottom)
        outline.lineTo(left, top)
        outline.lineTo(right, top)
        outline.lineTo(right, bottom)
        outline.close()
      }
    }
    const unicode = char.codePointAt(0)
    glyphs.push(new opentype.Glyph({ name: `u${unicode.toString(16)}`, unicode, advanceWidth: (width + 1) * PX, path: outline }))
  }))
  const font = new opentype.Font({ familyName: 'Minecraft', styleName: 'Regular', unitsPerEm: SIZE * PX, ascender: 7 * PX, descender: -PX, glyphs })
  return Buffer.from(font.toArrayBuffer())
}

module.exports = { buildFont }
