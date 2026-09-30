import { describe, it, expect } from 'vitest';
import { catalogFingerprint, diffCatalog, applyCatalog, isEmptyDiff } from './paperCatalog';
import { defaultPapers } from './defaultData';
import type { PaperType } from './types';

const P = (id: string, over: Partial<PaperType> = {}): PaperType =>
  ({ id, name: `p${id}`, manufacturer: 'X', weight: 80, thickness: 0.1, deviceIds: ['d1', 'd2'], ...over });

describe('catalogFingerprint', () => {
  it('is stable and ignores deviceIds order', () => {
    expect(catalogFingerprint([P('1', { deviceIds: ['d2', 'd1'] })])).toBe(catalogFingerprint([P('1')]));
    expect(catalogFingerprint(defaultPapers)).toMatch(/^[0-9a-f]{8}$/);
  });
  it('changes when a thickness changes', () => {
    expect(catalogFingerprint([P('1')])).not.toBe(catalogFingerprint([P('1', { thickness: 0.11 })]));
  });
});

describe('diffCatalog / applyCatalog', () => {
  const shop = [P('1', { thickness: 0.12 }), P('2'), P('3')];
  const mine = [P('custom', { name: 'mine' }), P('1'), P('2')];

  it('finds added and changed, ignores custom papers', () => {
    const d = diffCatalog(mine, shop);
    expect(d.added.map(p => p.id)).toEqual(['3']);
    expect(d.changed.map(c => [c.mine.id, c.fields])).toEqual([['1', ['thickness']]]);
  });

  it('an identical list is an empty diff', () => {
    expect(isEmptyDiff(diffCatalog(shop, shop))).toBe(true);
  });

  it('applies only what is ticked: replaced in place, added at the end', () => {
    const out = applyCatalog(mine, shop, new Set(['1', '3']));
    expect(out.map(p => p.id)).toEqual(['custom', '1', '2', '3']);
    expect(out[1].thickness).toBe(0.12);
    const none = applyCatalog(mine, shop, new Set());
    expect(none).toEqual(mine);
  });
});
