import { describe, it, expect } from 'vitest';
import { defaultPaperSizes, migratePaperSizes, LEGACY_PAPER_SIZE_IDS } from './defaultData';

describe('sheet sizes from work orders (2026-12-14)', () => {
  const ofDev = (id: string) => defaultPaperSizes.filter(p => p.deviceId === id).map(p => `${p.width}x${p.height}`);

  it('carries the sheets the shop actually prints on', () => {
    expect(ofDev('d1')).toEqual(['438x318', '488x330', '700x330', '420x297', '640x290', '345x245', '940x330', '488x230']);
    expect(ofDev('d1b')).toEqual(['348x248', '428x303', '438x318', '428x297', '488x330']);
    expect(ofDev('d1c')).toEqual(ofDev('d1b'));
    expect(ofDev('d2')).toEqual(['700x500', '750x530', '640x460', '705x520', '640x440', '640x480', '710x505', '610x430', '670x530', '720x510']);
    expect(ofDev('d5')).toEqual(['1000x700', '880x640', '610x430', '700x500', '860x610', '640x440']);
    expect(ofDev('d4')).toHaveLength(5); // Canon is not in the export: unchanged
  });

  it('no B&W sheet is wider than the Ricoh takes (330 mm)', () => {
    for (const p of defaultPaperSizes.filter(p => p.deviceId === 'd1b' || p.deviceId === 'd1c'))
      expect(Math.min(p.width, p.height)).toBeLessThanOrEqual(330);
  });

  it('migration drops the old built-in sizes, adds the new ones, keeps the operator\'s own', () => {
    const own = { id: 'my-1', deviceId: 'd2', name: '600 x 400', width: 600, height: 400 };
    const canon = defaultPaperSizes.find(p => p.deviceId === 'd4')!;
    const saved = [{ id: 'ps-hpd-9', deviceId: 'd2', name: '640 x 530', width: 640, height: 530 }, canon, own];
    const out = migratePaperSizes(saved);
    expect(out.some(p => LEGACY_PAPER_SIZE_IDS.has(p.id))).toBe(false);
    expect(out).toContainEqual(own);
    expect(out.filter(p => p.id === canon.id)).toHaveLength(1);
    expect(out.length).toBe(defaultPaperSizes.length + 1);
  });
});
