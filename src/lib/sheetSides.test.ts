import { describe, it, expect } from 'vitest';
import { classifySheetSides, groupBySides } from './sheetSides';
import { composeSheets } from './inkAnalysis';
import type { PageColorResult } from './types';

const pages = (n: number, color: number[]): PageColorResult[] =>
  Array.from({ length: n }, (_, i) => ({ pageNumber: i + 1, isColor: color.includes(i + 1) }) as PageColorResult);

describe('classifySheetSides', () => {
  it('perfect binding: a leaf is front = odd page, back = even page', () => {
    const p = pages(8, [1, 2, 3, 8]);
    const s = classifySheetSides(composeSheets(p, 'perfect'), p);
    expect(s.map(x => x.label)).toEqual(['4/4', '4/1', '1/1', '4/1']);
    expect(s[1].colorSide).toBe('front');  // page 3
    expect(s[3].colorSide).toBe('back');   // page 8
  });

  it('an odd last leaf has nothing on the back', () => {
    const p = pages(5, [5]);
    const s = classifySheetSides(composeSheets(p, 'perfect'), p);
    expect(s[2]).toMatchObject({ label: '4/0', back: [], backColor: null });
  });

  it('saddle stitch: outer pair on the front, inner pair on the back', () => {
    const p = pages(8, [2]);                    // sheet 1 = 1,2,7,8 → page 2 is inner
    const s = classifySheetSides(composeSheets(p, 'saddle-stitch'), p);
    expect(s[0]).toMatchObject({ front: [1, 8], back: [2, 7], label: '4/1', colorSide: 'back' });
    expect(s[1].label).toBe('1/1');
  });

  it('padding pages count as blank', () => {
    const p = pages(6, [6]);                    // padded to 8: sheet 1 = 1,2,7,8
    const s = classifySheetSides(composeSheets(p, 'saddle-stitch'), p);
    expect(s[0].label).toBe('1/1');
  });

  it('agrees with the COLOR / BW verdict on every sheet', () => {
    const p = pages(40, [1, 5, 6, 13, 22, 23, 31, 40]);
    for (const b of ['perfect', 'saddle-stitch', 'spiral'] as const) {
      const sheets = composeSheets(p, b);
      const s = classifySheetSides(sheets, p);
      s.forEach((x, i) => expect(x.label.startsWith('4')).toBe(sheets[i].isColor));
    }
  });

  it('groups in press order and leaves empty groups out', () => {
    const p = pages(6, [1, 2]);
    expect(groupBySides(classifySheetSides(composeSheets(p, 'perfect'), p)).map(g => [g.label, g.sheets.length]))
      .toEqual([['4/4', 1], ['1/1', 2]]);
  });
});
