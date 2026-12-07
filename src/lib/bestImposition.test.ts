import { describe, it, expect } from 'vitest';
import { bestImpositionFor } from './bestImposition';
import { defaultDevices, defaultPaperSizes } from './defaultData';

const job = { bleed: 3, cutMarks: 0, runSize: 500, deviceMode: 'duplex' as const };
const A4 = { w: 210, h: 297, pages: 128 };

describe('best imposition without the Imposition tab (dk, 2026-12-07)', () => {
  it('picks the cheapest sheet across the whole fleet', () => {
    const b = bestImpositionFor(A4, 'perfect', defaultDevices, defaultPaperSizes, job)!;
    expect(b.deviceName).toMatch(/KBA/);
    expect(b.pages).toBe(8);
    expect(b.hpPages).toBe(4);
  });

  it('follows the selected machines — Indigo only gives 640 x 460, 4 pages', () => {
    const indigo = defaultDevices.filter(d => /indigo/i.test(d.name));
    const b = bestImpositionFor(A4, 'perfect', indigo, defaultPaperSizes, job)!;
    expect([b.sheetW, b.sheetH].sort((x, y) => x - y)).toEqual([460, 640]);
    expect(b.pages).toBe(4);
  });

  it('gives nothing without a page or a machine', () => {
    expect(bestImpositionFor({ w: 0, h: 297, pages: 4 }, 'perfect', defaultDevices, defaultPaperSizes, job)).toBeNull();
    expect(bestImpositionFor(A4, 'perfect', [], defaultPaperSizes, job)).toBeNull();
  });
});
