import { describe, expect, it } from 'vitest';
import { bestImpositionFor } from './bestImposition';
import { applyDeviceMode, bestPerSheet, bigSheets, calcImposition, calcRealDimensions, rankForRun, sheetsForRun, wasteOfBigSheet } from './calculations';
import { defaultDevices, defaultPaperSizes } from './defaultData';
import { cutsFor, largestSheet, trialSheets } from './trySize';
import type { ImpositionResult } from './types';

const byId = (id: string) => defaultDevices.find(d => d.id === id)!;
const hp = byId('d2'), c9500 = byId('d1'), r8200 = byId('d1b'), kba = byId('d5');
const page = { w: 140, h: 200, pages: 628 };
const job = { bleed: 3, cutMarks: 0, runSize: 500, deviceMode: 'duplex' as const };

/** Every layout of the job on the trial sheets of one machine. */
const layouts = (size: { width: number; height: number }, devices: typeof defaultDevices): ImpositionResult[] => {
  const dims = calcRealDimensions({ width: page.w, height: page.h, pages: page.pages }, job.bleed, 'perfect-sawing');
  return trialSheets(size, devices, defaultPaperSizes).papers.flatMap(p => {
    const dev = applyDeviceMode(devices.find(d => d.id === p.deviceId)!, 'duplex');
    return calcImposition(dims.wr, dims.hr, dev, p, 0).map(r => ({ ...r, pagesPerProduction: 4 }));
  });
};

describe('a sheet size typed in for one job', () => {
  it('goes whole to a machine that takes it, whichever side is typed first', () => {
    for (const s of [{ width: 750, height: 530 }, { width: 530, height: 750 }]) {
      const r = trialSheets(s, [hp], defaultPaperSizes);
      expect(r.papers).toHaveLength(1);
      expect(r.papers[0].cut).toBeUndefined();
      expect(r.cut).toEqual([]);
    }
  });

  it('knows a saved size beyond the stated limit (C9500 banners)', () => {
    expect(largestSheet(c9500, defaultPaperSizes)).toEqual({ short: 330, long: 940 });
  });

  it("cuts 1000 x 700 for the Ricoh: dk's 3 x 700 x 330 and 4 x 500 x 330", () => {
    const r = trialSheets({ width: 1000, height: 700 }, [c9500, kba], defaultPaperSizes);
    const cuts = r.papers.filter(p => p.deviceId === c9500.id).map(p => `${p.cut!.pieces}x${p.width}x${p.height}`);
    expect(cuts).toContain('3x700x330');
    expect(cuts).toContain('4x500x330');
    expect(r.cut.map(d => d.id)).toEqual([c9500.id]);
    expect(r.papers.filter(p => p.deviceId === kba.id).map(p => p.cut)).toEqual([undefined]);
  });

  it('never makes a piece over the limit, nor more paper than the big sheet has', () => {
    for (const d of [c9500, r8200, hp]) {
      const max = largestSheet(d, defaultPaperSizes)!;
      const papers = trialSheets({ width: 1000, height: 700 }, [d], defaultPaperSizes).papers;
      expect(papers.length).toBeGreaterThan(0);
      for (const p of papers) {
        expect(Math.min(p.width, p.height)).toBeLessThanOrEqual(max.short);
        expect(Math.max(p.width, p.height)).toBeLessThanOrEqual(max.long);
        expect(p.width * p.height * p.cut!.pieces).toBeLessThanOrEqual(1000 * 700);
      }
    }
  });

  it('drops a cut that another one covers', () => {
    const cuts = cutsFor({ width: 1000, height: 700 }, { short: 330, long: 488 }, { short: 210, long: 297 });
    for (const a of cuts) for (const b of cuts) {
      if (a !== b) expect(a.pieces >= b.pieces && a.width >= b.width && a.height >= b.height).toBe(false);
    }
  });

  it('counts the big sheets of a run and ranks the cuts by them', () => {
    const all = layouts({ width: 1000, height: 700 }, [c9500]);
    const big = (r: ImpositionResult) => bigSheets(r.paper, sheetsForRun(r, page.pages, 500, 2, 'perfect-sawing'));
    const best = rankForRun(all, page.pages, 500, 2, 'perfect-sawing')[0];
    const fewest = Math.min(...all.map(big));
    expect(big(best)).toBeLessThanOrEqual(fewest * 1.02);
    // 9 x 333 x 233 saves 17 big sheets by rounding, for three times the clicks: not the winner.
    expect(`${best.paper.cut!.pieces}x${best.paper.width}x${best.paper.height}`).toBe('3x700x330');
    expect(big(best)).toBe(Math.ceil(sheetsForRun(best, page.pages, 500, 2, 'perfect-sawing') / best.paper.cut!.pieces));
    expect(bestPerSheet(all, page.pages, 500, 2, 'perfect-sawing')[0].paper.id).toBe(best.paper.id);
  });

  it('gives waste of the whole big sheet, cutting included', () => {
    const r = layouts({ width: 1000, height: 700 }, [c9500]).find(x => x.paper.cut?.pieces === 3 && x.paper.width === 700)!;
    const used = (1 - r.waste / 100) * 700 * 330 * 3;
    expect(wasteOfBigSheet(r)).toBeCloseTo((1 - used / 700000) * 100, 0);
    expect(wasteOfBigSheet(r)).toBeGreaterThan(r.waste);
  });

  it('gives the same answer as the same size saved on the machine', () => {
    const saved = defaultPaperSizes.filter(p => p.deviceId === hp.id && p.width === 640 && p.height === 440);
    const trial = trialSheets({ width: 640, height: 440 }, [hp], defaultPaperSizes).papers;
    const a = bestImpositionFor(page, 'perfect-sawing', [hp], saved, job)!;
    const b = bestImpositionFor(page, 'perfect-sawing', [hp], trial, job)!;
    expect(a.pages).toBeGreaterThan(0);
    expect(b.pages).toBe(a.pages);
  });

  it('leaves out a machine no piece suits, and calculates anyway when that is all of them', () => {
    const strip = { width: 1500, height: 100 };
    expect(trialSheets(strip, [hp], defaultPaperSizes)).toMatchObject({ beyondAll: true, tooBig: [{ id: hp.id }] });
    expect(trialSheets(strip, [hp], defaultPaperSizes).papers).toHaveLength(1);
  });

  it('never touches the saved sizes', () => {
    const before = JSON.stringify(defaultPaperSizes);
    trialSheets({ width: 1000, height: 700 }, defaultDevices, defaultPaperSizes);
    expect(JSON.stringify(defaultPaperSizes)).toBe(before);
  });
});
