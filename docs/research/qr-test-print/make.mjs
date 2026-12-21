// Builds QR test rasters for POST /api/print, in the app's raster orientation (see web/src/raster/rasterize.ts):
// label orientation has x along the Media, y across; raster row = x, raster dot = width - 1 - y.
import { encode } from 'uqr';
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT = new URL('./', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

function link(length, tag) {
  const base = 'https://example.com/qr-test/';
  const suffix = `-${tag}`;
  const result = base + 'x'.repeat(length - base.length - suffix.length) + suffix;
  if (result.length !== length) {
    throw new Error('bad length');
  }
  return result;
}

function build(name, { width, rows, codes, query }) {
  const dots = new Uint8Array(width * rows);
  let x = codes.leadDots;
  const placed = [];
  for (const entry of codes.items) {
    // An entry is one code, or an array of codes stacked across the band in one column.
    const column = Array.isArray(entry) ? entry : [entry];
    const qrs = column.map((code) => encode(code.text, { ecc: 'M', border: 0 }));
    // side: whole dots; dpm may be fractional, then module edges are rounded to whole dots.
    const sides = column.map((code, i) => code.side ?? Math.round(qrs[i].size * code.dpm));
    const acrossGap = 60;
    const total = sides.reduce((a, b) => a + b, 0) + acrossGap * (column.length - 1);
    if (total > width) {
      throw new Error(`${name}: column needs ${total} dots > band ${width}`);
    }
    let y0 = Math.floor((width - total) / 2);
    column.forEach((code, i) => {
      const qr = qrs[i];
      const side = sides[i];
      const edge = (m) => Math.round((m * side) / qr.size);
      for (let r = 0; r < qr.size; r++) {
        for (let c = 0; c < qr.size; c++) {
          if (qr.data[r][c]) {
            for (let ly = y0 + edge(r); ly < y0 + edge(r + 1); ly++) {
              for (let lx = x + edge(c); lx < x + edge(c + 1); lx++) {
                dots[lx * width + (width - 1 - ly)] = 1;
              }
            }
          }
        }
      }
      const dpm = Math.round((side / qr.size) * 100) / 100;
      placed.push({ text: code.text, chars: code.text.length, dpm, version: qr.version, modules: qr.size, sideDots: side, alongStartDots: x, acrossStartDots: y0 });
      y0 += side + acrossGap;
    });
    x += Math.max(...sides) + codes.gapDots;
  }
  if (x - codes.gapDots > rows) {
    throw new Error(`${name}: codes need ${x} rows > ${rows}`);
  }
  const bytesPerRow = Math.ceil(width / 8);
  const body = new Uint8Array(bytesPerRow * rows);
  for (let r = 0; r < rows; r++) {
    for (let d = 0; d < width; d++) {
      if (dots[r * width + d]) {
        body[r * bytesPerRow + (d >> 3)] |= 0x80 >> (d & 7);
      }
    }
  }
  writeFileSync(`${OUT}${name}.bin`, body);
  writeFileSync(`${OUT}${name}.query`, `${query}&bytesPerRow=${bytesPerRow}&rows=${rows}&copies=1`);
  // Label-orientation preview (x along, y across), 2x, with a white margin: for zbarimg and for eyes.
  const S = 2;
  const M = 40;
  const pw = rows * S + 2 * M;
  const ph = width * S + 2 * M;
  const pix = new Uint8Array(pw * ph).fill(255);
  for (let lx = 0; lx < rows; lx++) {
    for (let ly = 0; ly < width; ly++) {
      if (dots[lx * width + (width - 1 - ly)]) {
        for (let a = 0; a < S; a++) {
          for (let b = 0; b < S; b++) {
            pix[(M + ly * S + a) * pw + (M + lx * S + b)] = 0;
          }
        }
      }
    }
  }
  const header = Buffer.from(`P5\n${pw} ${ph}\n255\n`);
  writeFileSync(`${OUT}${name}.pgm`, Buffer.concat([header, Buffer.from(pix)]));
  writeFileSync(`${OUT}${name}.json`, JSON.stringify(placed, null, 2));
  console.log(name, `${width}x${rows}`, placed.map((p) => `${p.dpm}dpm v${p.version} ${p.chars}ch ${p.sideDots}dots`).join(' | '));
}

// 54 x 101 mm (paper-54x101): band 608 dots, 1109 rows, pageLength 1192 (web/src/media/dots.ts).
build('paper-54x101', {
  width: 608,
  rows: 1109,
  query: 'printer=label&media=paper-54x101&pageLength=1192',
  codes: { leadDots: 60, gapDots: 60, items: [
      ...[6, 4, 3, 2].map((dpm) => ({ dpm, text: link(100, `d${dpm}`) })),
      // Spool Template case (#104): fixed 14.8 mm box, so a v4 code gets ~5.3 dots per module, edges rounded.
      // Beside it the same link at an even 5 dots, to compare.
      [
        { side: 175, text: link(45, 'u53') },
        { dpm: 5, text: link(45, 'd5') },
      ],
    ],
  },
});

// 59 x 190 mm (paper-59x190, DYMO 99019): band 665 dots, 2160 rows, pageLength 2246. Same codes as 54 x 101,
// used when 54 x 101 labels are out; QR scannability doesn't depend on which paper label it is printed on.
build('paper-59x190', {
  width: 665,
  rows: 2160,
  query: 'printer=label&media=paper-59x190&pageLength=2246',
  codes: { leadDots: 120, gapDots: 120, items: [
      ...[6, 4, 3, 2].map((dpm) => ({ dpm, text: link(100, `d${dpm}`) })),
      [
        { side: 175, text: link(45, 'u53') },
        { dpm: 5, text: link(45, 'd5') },
      ],
    ],
  },
});

// 12 mm tape (tape-12): band 64 dots; 7.9 mm (56 dots) blank at each end like the app.
build('tape-12', {
  width: 64,
  rows: 56 + 58 + 40 + 63 + 56,
  query: 'printer=tape&media=tape-12&tapeType=0',
  codes: {
    leadDots: 56,
    gapDots: 40,
    items: [
      { dpm: 2, text: link(40, 'd2') },
      { dpm: 3, text: 'HTTPS://EXAMPLE.COM' },
    ],
  },
});

// 24 mm tape (tape-24): band 128 dots.
build('tape-24', {
  width: 128,
  rows: 56 + 82 + 40 + 123 + 56,
  query: 'printer=tape&media=tape-24&tapeType=0',
  codes: { leadDots: 56, gapDots: 40, items: [2, 3].map((dpm) => ({ dpm, text: link(100, `d${dpm}`) })) },
});
