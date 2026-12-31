// The best imposition for a page, worked out without the Imposition tab
// (dk, 2026-12-07): the colour tab's coverage on the sheet must not depend on
// the operator having run Detektiv za montažu first. Same rule as calculate()
// at STANDARD settings: every selected machine × sheet, pairs AND singles for
// perfect binding, ranked by rankForRun (fewest sheets, pairs, waste, sheet).
import {
  applyDeviceMode, calcImposition, calcRealDimensions, getBestResults, isFlatWork, mixedCandidate, pagesPerProduction, rankForRun, resultPages,
} from './calculations';
import { isHpMaxSheet, type CoverageImposition } from './sheetCoverage';
import type { BindingType, DeviceMode, ImpositionResult, PaperSize, PrintDevice } from './types';

export interface BestImpositionJob {
  bleed: number;
  cutMarks: number;
  runSize: number;
  deviceMode: DeviceMode;
}

export function bestImpositionFor(
  page: { w: number; h: number; pages: number },
  binding: BindingType,
  devices: PrintDevice[],
  papers: PaperSize[],
  job: BestImpositionJob,
): CoverageImposition | null {
  if (!(page.w > 0 && page.h > 0) || devices.length === 0) return null;
  const pdf = { width: page.w, height: page.h, pages: page.pages };
  const ppp = pagesPerProduction(binding);
  const layouts = [{ dims: calcRealDimensions(pdf, job.bleed, binding), singles: false, ppp }];
  if (binding === 'perfect') layouts.push({ dims: calcRealDimensions(pdf, job.bleed, 'free-bind'), singles: true, ppp: 1 });
  const all: ImpositionResult[] = [];
  for (const d of devices) {
    const dev = applyDeviceMode(d, job.deviceMode);
    for (const paper of papers.filter(p => p.deviceId === dev.id)) {
      for (const lay of layouts) {
        for (const r of calcImposition(lay.dims.wr, lay.dims.hr, dev, paper, job.cutMarks, undefined, undefined, isFlatWork(binding))) {
          all.push({ ...r, pagesPerProduction: lay.ppp, ...(lay.singles ? { singles: true } : {}) });
        }
        all.push(...mixedCandidate(lay.dims.wr, lay.dims.hr, dev, paper, job.cutMarks, lay.ppp, lay.singles));
      }
    }
  }
  const sides = job.deviceMode === 'duplex' ? 2 : 1;
  const best = rankForRun(getBestResults(all), Math.max(1, page.pages), Math.max(1, job.runSize), sides, binding)[0];
  if (!best) return null;
  const onHp = all.filter(r => isHpMaxSheet(r.paper.width, r.paper.height)).map(resultPages);
  return {
    deviceName: best.device.name, sheetName: best.paper.name,
    sheetW: best.paper.width, sheetH: best.paper.height, pages: resultPages(best),
    ...(onHp.length ? { hpPages: Math.max(...onHp) } : {}),
    pageW: page.w, pageH: page.h,
    binding, ppp: best.pagesPerProduction ?? ppp, offset: best.device.kind === 'offset',
  };
}
