import { describe, it, expect } from 'vitest';
import { splitProduction } from './SheetVisualization';
import { PERFECT_SPINE_GAP_MM } from '@/lib/calculations';

// A6 perfect-bound: pair = 2 x 105 + 4 spine + 3 bleed a side = 220 x 154.
const PAIR = { kind: 'pair', gapMm: PERFECT_SPINE_GAP_MM } as const;

describe('splitProduction', () => {
  it('splits a portrait pair into two pages with the spine gap between them', () => {
    const cells = splitProduction(PAIR, 220, 154, 105, 148, false);
    expect(cells).toHaveLength(2);
    expect(cells[0]).toMatchObject({ x: 3, y: 3, w: 105, h: 148, turned: false });
    // second page starts one page + the 4 mm gap along
    expect(cells[1]).toMatchObject({ x: 3 + 105 + 4, y: 3, w: 105, h: 148, turned: true });
    // the gap between the two trims is exactly the spine gap
    expect(cells[1].x - (cells[0].x + cells[0].w)).toBe(PERFECT_SPINE_GAP_MM);
  });

  it('still splits when the slot is landscape (the bug: it drew nothing)', () => {
    const cells = splitProduction(PAIR, 220, 154, 105, 148, true);
    expect(cells).toHaveLength(2);
    // drawn slot is 154 wide x 220 tall; pages now stack down it
    for (const c of cells) {
      expect(c.w).toBe(148);
      expect(c.h).toBe(105);
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x + c.w).toBeLessThanOrEqual(154);
      expect(c.y + c.h).toBeLessThanOrEqual(220);
    }
    expect(cells.filter(c => c.turned)).toHaveLength(1);
  });

  it('butts the two halves of a folding spread — no gap, nothing turned', () => {
    const cells = splitProduction({ kind: 'spread' }, 2 * 105 + 6, 154, 105, 148, false);
    expect(cells).toHaveLength(2);
    expect(cells[1].x - (cells[0].x + cells[0].w)).toBe(0);
    expect(cells.some(c => c.turned)).toBe(false);
  });

  it('draws one page for a single, and nothing when the numbers disagree', () => {
    expect(splitProduction({ kind: 'single' }, 111, 154, 105, 148, false)).toHaveLength(1);
    // a pair box too small for two pages: refuse rather than draw a lie
    expect(splitProduction(PAIR, 111, 154, 105, 148, false)).toHaveLength(0);
    expect(splitProduction(PAIR, 220, 154, undefined, undefined, false)).toHaveLength(0);
  });
});
