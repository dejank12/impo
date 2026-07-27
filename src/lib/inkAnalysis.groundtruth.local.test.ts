/**
 * LOCAL ground-truth check against a real customer job and its APFill export.
 *
 * The PDF is deliberately NOT committed (customer artwork, and this repo syncs
 * to Lovable), so this suite SKIPS wherever the file is absent. The portable
 * regression lives in inkAnalysis.pdf.test.ts, which uses a generated fixture.
 *
 * 28-pgs.pdf is the file that exposed the bug: PitStop converted its content to
 * CMYK but left every page blending in DeviceRGB, so MuPDF re-separated the
 * K-only text into composite black and all 28 pages read as colour.
 */
import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import { analyzePdfColors, detectRgbBlendingGroup, composeSheets } from './inkAnalysis';

const PDF = 'C:/Users/dejan.kojic/Desktop/2968/28-pgs.pdf';
const HAVE_PDF = fs.existsSync(PDF);

// APFill ground truth for 28-pgs.pdf
const APFILL: Record<number, [number, number, number, number]> = {
  1: [1.69, 1.92, 1.66, 1.47], 2: [0, 0, 0, 2.63], 3: [0, 0, 0, 3.62], 4: [0, 0, 0, 3.61],
  5: [0, 0, 0, 3.89], 6: [0, 0, 0, 3.57], 7: [0, 0, 0, 3.30], 8: [0, 0, 0, 2.93],
  9: [0, 0, 0, 0.11], 10: [0, 0, 0, 5.54], 11: [0, 0, 0, 3.82], 12: [0, 0, 0, 5.55],
  13: [0, 0, 0, 4.21], 14: [0, 0, 0, 0.11], 15: [0, 0, 0, 0.12], 16: [0, 0, 0, 0.36],
  17: [0, 0, 0, 6.44], 18: [0, 0, 0, 6.85], 19: [0, 0, 0, 5.91], 20: [0, 0, 0, 5.23],
  21: [0, 0, 0, 6.90], 22: [0, 0, 0, 6.21], 23: [0, 0, 0, 6.36], 24: [0, 0, 0, 5.95],
  25: [0, 0, 0, 5.82], 26: [0, 0, 0, 6.02], 27: [1.91, 1.45, 1.08, 3.30], 28: [6.75, 4.15, 1.36, 3.28],
};

describe.skipIf(!HAVE_PDF)('28-pgs.pdf vs APFill (local only)', () => {
  it('classifies colour pages exactly as APFill does', async () => {
    const buf = fs.readFileSync(PDF);
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;

    await expect(detectRgbBlendingGroup(ab)).resolves.toBe(true);

    const res = await analyzePdfColors(ab);
    expect(res).toHaveLength(28);

    const got = res.filter((r) => r.isColor).map((r) => r.pageNumber);
    const want = Object.entries(APFILL)
      .filter(([, v]) => Math.max(v[0], v[1], v[2]) > 0.05)
      .map(([k]) => Number(k));

    console.log('\npg | isColor | chroma% | C     M     Y     K    | APFill K | dK');
    let kErr = 0;
    for (const r of res) {
      const a = APFILL[r.pageNumber];
      const d = Math.abs((r.black ?? 0) - a[3]);
      kErr += d;
      console.log(
        String(r.pageNumber).padStart(2), '|',
        String(r.isColor).padStart(7), '|',
        (r.chromaAreaPct ?? 0).toFixed(3).padStart(7), '|',
        (r.cyan ?? 0).toFixed(2).padStart(5),
        (r.magenta ?? 0).toFixed(2).padStart(5),
        (r.yellow ?? 0).toFixed(2).padStart(5),
        (r.black ?? 0).toFixed(2).padStart(5), '|',
        a[3].toFixed(2).padStart(8), '|',
        d.toFixed(2).padStart(5)
      );
    }
    console.log('MEAN |dK| =', (kErr / 28).toFixed(3));

    const sheets = composeSheets(res, 'perfect');
    console.log('sheets:', sheets.length, 'colour:', sheets.filter((s) => s.isColor).length,
      '=', sheets.filter((s) => s.isColor).map((s) => s.sheetNumber).join(','));

    expect(got).toEqual(want);

    // Density parity with APFill. Before the blend-space repair this was
    // 1.246; classifying by chroma alone but deriving K from the RGB render
    // still left 0.644. Repairing the blend space and keeping K from the
    // CMYK pixmap gives 0.199.
    expect(kErr / 28).toBeLessThan(0.3);

    // Pages 1, 2 and 21 are known outliers; the other 25 sit inside a quarter
    // of a percent.
    //
    // Page 1  K 2.06 vs 1.47, and its CMY reads about a third of APFill's — the
    //         one page where the UNrepaired render matched APFill exactly.
    // Page 2  K 2.26 vs 2.63.
    // Page 21 K 5.29 vs 6.90, the largest gap in the document.
    //
    // The cause is NOT established. Page 1 carries an image XObject while pages
    // 2 and 21 are text-only, so a single "images composite differently" story
    // does not cover them. Left as a known, bounded discrepancy rather than
    // tuned away — if this list changes, find out why before editing it.
    const outliers = res.filter(
      (r) => Math.abs((r.black ?? 0) - APFILL[r.pageNumber][3]) > 0.25
    ).map((r) => r.pageNumber);
    expect(outliers).toEqual([1, 2, 21]);

    // no phantom CMY on neutral pages
    for (const r of res.filter((x) => !x.isColor)) {
      expect(r.cyan).toBe(0);
      expect(r.magenta).toBe(0);
      expect(r.yellow).toBe(0);
    }
  }, 240_000);
});
