/**
 * Generates src/test/fixtures/rgb-group-kblack.pdf — the regression fixture for
 * the "PitStop leftover" bug (see inkAnalysis.detectRgbBlendingGroup).
 *
 * The file mimics a real PitStop RGB->CMYK conversion that left the page
 * transparency group blending in DeviceRGB:
 *   page 1  K-only black text (`0 0 0 1 k`) + RGB blending group  -> must read NEUTRAL
 *   page 2  K-only black text, no group                           -> must read NEUTRAL
 *   page 3  saturated cyan + magenta boxes + RGB blending group   -> must read COLOUR
 *
 * Before the chroma fix, pages 1 and 3 both read as colour because MuPDF
 * re-separated the RGB-composited neutral black into C~M~Y~K.
 *
 * Run:  node scripts/make-ink-fixture.mjs
 */
import * as fs from 'fs';
import * as path from 'path';
import { PDFDocument, PDFName, PDFRawStream, PDFDict } from 'pdf-lib';

const W = 300, H = 400;

function contentStream(doc, ops) {
  return PDFRawStream.of(
    doc.context.obj({}),
    new TextEncoder().encode(ops)
  );
}

/** Attach /Group << /CS /DeviceRGB /S /Transparency /Type /Group >> to a page. */
function addRgbBlendingGroup(doc, page) {
  const group = doc.context.obj({
    CS: PDFName.of('DeviceRGB'),
    S: PDFName.of('Transparency'),
    Type: PDFName.of('Group'),
  });
  page.node.set(PDFName.of('Group'), group);
}

function addPage(doc, ops, withGroup) {
  const page = doc.addPage([W, H]);
  const ref = doc.context.register(contentStream(doc, ops));
  page.node.set(PDFName.of('Contents'), ref);
  if (withGroup) addRgbBlendingGroup(doc, page);
  return page;
}

const doc = await PDFDocument.create();

// Rows of solid K-only bars — stands in for dense black text.
let kBars = '';
for (let y = 40; y < H - 40; y += 24) {
  kBars += `0 0 0 1 k 30 ${y} 240 10 re f\n`;
}

addPage(doc, kBars, true);   // 1: K-only + RGB group  -> the bug case
addPage(doc, kBars, false);  // 2: K-only, no group    -> control
addPage(doc,                 // 3: genuinely colour
  `1 0 0 0 k 30 200 240 150 re f\n` +   // cyan
  `0 1 0 0 k 30 40 240 150 re f\n`,     // magenta
  true);

const out = path.join('src', 'test', 'fixtures', 'rgb-group-kblack.pdf');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, await doc.save());
console.log('wrote', out, fs.statSync(out).size, 'bytes');
