import { describe, expect, it } from 'vitest';
import { bestImpositionFor } from './bestImposition';
import { applyDeviceMode, bigSheets, calcImposition, calcRealDimensions, fewerClicks, isFlatWork, mixedCandidate, pagesPerProduction, rankForRun, sheetsForRun } from './calculations';
import { defaultDevices, defaultPaperSizes } from './defaultData';
import { trialSheets } from './trySize';
import type { BindingType, ImpositionResult, PrintDevice } from './types';

const digital = defaultDevices.filter(d => d.kind !== 'offset');
const hp = defaultDevices.find(d => d.id === 'd2')!, kba = defaultDevices.find(d => d.id === 'd5')!;

const candidates = (page: { w: number; h: number; pages: number }, binding: BindingType, size: { width: number; height: number }, devices: PrintDevice[], cut = 3) => {
  const pdf = { width: page.w, height: page.h, pages: page.pages };
  const lays = [{ d: calcRealDimensions(pdf, 3, binding), ppp: pagesPerProduction(binding), s: false }];
  if (binding === 'perfect') lays.push({ d: calcRealDimensions(pdf, 3, 'free-bind'), ppp: 1, s: true });
  const out: ImpositionResult[] = [];
  for (const p of trialSheets(size, devices, defaultPaperSizes).papers) for (const l of lays) {
    const dev = applyDeviceMode(devices.find(d => d.id === p.deviceId)!, 'duplex');
    for (const r of calcImposition(l.d.wr, l.d.hr, dev, p, cut, undefined, undefined, isFlatWork(binding))) out.push({ ...r, pagesPerProduction: l.ppp, ...(l.s ? { singles: true } : {}) });
    out.push(...mixedCandidate(l.d.wr, l.d.hr, dev, p, cut, l.ppp, l.s));
  }
  return out;
};

describe('mixed orientation as the best layout', () => {
  it('wins when it needs fewer sheets: 170 x 240, 96 pp, 2,000 copies on 700 x 500', () => {
    const all = candidates({ w: 170, h: 240, pages: 96 }, 'perfect', { width: 700, height: 500 }, [hp]);
    const count = (r: ImpositionResult) => sheetsForRun(r, 96, 2000, 2, 'perfect');
    const best = rankForRun(all, 96, 2000, 2, 'perfect')[0];
    expect(best.mixed).toBeTruthy();
    expect(count(best)).toBe(19200);
    expect(count(rankForRun(all.filter(r => !r.mixed), 96, 2000, 2, 'perfect')[0])).toBe(24000);
  });

  it('is never offered on offset, and loses a tie to the plain grid', () => {
    const paper = defaultPaperSizes.find(p => p.deviceId === kba.id)!;
    expect(mixedCandidate(176, 246, kba, paper, 0, 2, false)).toEqual([]);
    const all = candidates({ w: 170, h: 240, pages: 96 }, 'perfect', { width: 700, height: 500 }, [hp]);
    // One copy: every layout that takes the same sheets.
    for (const run of [1, 2, 3]) {
      const ranked = rankForRun(all, 96, run, 2, 'perfect');
      const count = (r: ImpositionResult) => sheetsForRun(r, 96, run, 2, 'perfect');
      if (ranked[0].mixed) for (const r of all.filter(r => !r.mixed)) expect(count(r)).toBeGreaterThan(count(ranked[0]));
    }
  });

  it('gives the colour check the same best as the ranking', () => {
    const papers = trialSheets({ width: 700, height: 500 }, [hp], defaultPaperSizes).papers;
    const impo = bestImpositionFor({ w: 170, h: 240, pages: 96 }, 'perfect', [hp], papers, { bleed: 3, cutMarks: 3, runSize: 2000, deviceMode: 'duplex' })!;
    expect(impo.pages).toBe(5);
  });

  it('leaves no layout, mixed or plain, that beats the best on both paper and clicks', () => {
    for (const size of [{ width: 1000, height: 700 }, { width: 660, height: 480 }, { width: 488, height: 330 }])
      for (const [w, h, pages, binding] of [[148, 210, 96, 'perfect'], [160, 230, 320, 'perfect-sawing'], [105, 148, 2, 'cut-flat']] as [number, number, number, BindingType][])
        for (const run of [100, 500, 2000]) {
          const all = candidates({ w, h, pages }, binding, size, digital);
          const c = (r: ImpositionResult) => { const s = sheetsForRun(r, pages, run, 2, binding); return { s, b: bigSheets(r.paper, s) }; };
          const best = c(rankForRun(all, pages, run, 2, binding)[0]);
          for (const r of all) { const x = c(r); expect((x.b <= best.b && x.s < best.s) || (x.b < best.b && x.s <= best.s)).toBe(false); }
        }
  });
});

describe('fewer clicks for a little more paper', () => {
  it('stays inside its limits and is there for A5 on 1000 x 700, 100 copies', () => {
    const all = candidates({ w: 148, h: 210, pages: 96 }, 'perfect', { width: 1000, height: 700 }, digital).filter(r => !r.mixed);
    const ranked = rankForRun(all, 96, 100, 2, 'perfect');
    const f = fewerClicks(ranked, 96, 100, 2, 'perfect')!;
    expect(f.result.device.id).toBe(hp.id);
    expect([f.moreBig, f.fewerPress]).toEqual([21, 224]);
  });

  it('says nothing for whole sheets: there paper and clicks go together', () => {
    const all = candidates({ w: 148, h: 210, pages: 96 }, 'perfect', { width: 700, height: 500 }, [hp]);
    expect(fewerClicks(rankForRun(all, 96, 500, 2, 'perfect'), 96, 500, 2, 'perfect')).toBeNull();
  });
});
