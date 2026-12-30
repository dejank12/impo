// Press sheets by number of colours (dk, 2026-12-29): "app imagines imposition, and based on the
// colour of each page and its position in the imposed sheets gives how many sheets are 4/4, 4/3, 4/1…".
//
// Not the same as sheetSides.ts, which looks at BOOK leaves (2 or 4 pages). Here a sheet is what goes
// through the machine, with every page the imposition puts on it. One colour page makes its whole
// side print in those inks, so what matters is WHICH pages share a side:
// - 'same' (rounds, cut and stack): every place carries the same production. A perfect-binding pair
//   carries two leaves, and the two piles follow each other, so leaf i sits beside leaf i + S.
// - 'stack': every place its own pages, each pile runs down through all the sheets.
// - 'order': every place its own pages, filled sheet by sheet. Folded work is always this or 'same'.
// Cut work: odd page on the front, the next page behind it. Folded work is built of 4-page sheets
// (composeSheets, so the sewn sets in book order): printed digitally each lies outer pair up; folded
// from an offset sheet the outer form holds pages 1, 4, 5, 8… (page mod 4 = 0 or 1).
import { countsInRounds, isFlatWork, runSheets } from './calculations';
import { composeSheets } from './inkAnalysis';
import type { BindingType, PageColorResult } from './types';

export type Ink = 'C' | 'M' | 'Y' | 'K';
export type SheetFill = 'same' | 'stack' | 'order';
const INKS: Ink[] = ['C', 'M', 'Y', 'K'];

export interface PressJob {
  binding: BindingType;
  /** PDF pages on one side of the press sheet. */
  pagesPerSide: number;
  /** Pages one production carries on a side (pair or spread 2, single 1). */
  ppp: number;
  offset: boolean;
  duplex: boolean;
  runSize: number;
  /** Sewn sets in book order. */
  signatureSizes?: number[];
}

export interface PressSheet {
  no: number;
  /** Real pages of the file, padding left out. */
  front: number[];
  back: number[];
  frontInks: Ink[];
  backInks: Ink[];
  /** More colours first: 4/1 whichever side carries the four. */
  label: string;
}

export interface PressGroup {
  label: string;
  sheets: PressSheet[];
  /** Sheets of this kind for the whole run. */
  run: number;
  /** Distinct ink pairs in the group, "CMYK/K". */
  inks: string[];
}

export interface PressPlan {
  fill: SheetFill;
  sheets: PressSheet[];
  /** How many times each sheet prints for the run. */
  repeats: number;
  groups: PressGroup[];
}

/** The binding is folded on this machine: sewn and saddle always, perfect binding only on offset. */
const isFolded = (j: PressJob) =>
  j.duplex && !isFlatWork(j.binding) && (j.binding !== 'perfect' || (j.offset && j.pagesPerSide >= 2));

export const fillsFor = (j: PressJob): SheetFill[] => (isFolded(j) ? ['order', 'same'] : ['same', 'stack', 'order']);

/** How the Imposition tab counts this job's sheets, so both tabs give one number. */
export function defaultFill(j: PressJob, pages: number): SheetFill {
  const r = runSheets(Math.max(1, Math.floor(j.pagesPerSide / j.ppp)), j.ppp, pages, Math.max(1, j.runSize),
    j.duplex ? 2 : 1, countsInRounds(j.binding, j.offset));
  if (r.method === 'rounds') return 'same';
  return isFolded(j) ? 'order' : 'stack';
}

/** Inks a page needs. The colour verdict comes first: a neutral page is black only. */
export function pageInks(p: PageColorResult | undefined): Ink[] {
  if (!p) return [];
  const k = p.black ?? (p.kInk !== undefined ? p.kInk * 100 : undefined);
  if (!p.isColor) return k === undefined || k > 0 ? ['K'] : [];
  const cmy = ([['C', p.cyan], ['M', p.magenta], ['Y', p.yellow]] as [Ink, number | undefined][])
    .filter(([, v]) => (v ?? 0) > 0).map(([i]) => i);
  if (!cmy.length) return [...INKS]; // colour, but no separations measured: do not promise less
  return k === undefined || k > 0 ? [...cmy, 'K'] : cmy;
}

type Leaf = { front: number[]; back: number[] };

export function planPressSheets(pages: PageColorResult[], job: PressJob, fill?: SheetFill): PressPlan | null {
  const n = pages.length;
  if (!n || !(job.pagesPerSide > 0) || !(job.ppp > 0)) return null;
  const allowed = fillsFor(job);
  const f = fill && allowed.includes(fill) ? fill : defaultFill(job, n);
  const run = Math.max(1, job.runSize);
  const folded = isFolded(job);

  let leaves: Leaf[];
  let perSheet: number; // different leaves on one sheet
  if (folded) {
    const cells = Math.max(1, Math.floor(job.pagesPerSide / 2));
    const formes = job.offset && f === 'order' && cells > 1;
    // Perfect binding folded on offset: signatures of consecutive pages.
    const fours = job.binding === 'perfect'
      ? Array.from({ length: Math.ceil(n / 4) }, (_, i) => [1, 2, 3, 4].map(x => 4 * i + x))
      : composeSheets(pages, job.binding, job.signatureSizes).map(s => [...s.pages].sort((a, b) => a - b));
    leaves = fours.map(s => formes
      ? { front: s.filter(p => p % 4 < 2), back: s.filter(p => p % 4 > 1) }
      : { front: [s[0], s[s.length - 1]], back: s.slice(1, -1) });
    perSheet = f === 'same' ? 1 : cells;
  } else {
    const step = job.duplex ? 2 : 1;
    leaves = Array.from({ length: Math.ceil(n / step) }, (_, i) =>
      ({ front: [step * i + 1], back: job.duplex ? [step * i + 2] : [] }));
    perSheet = f === 'same' ? job.ppp : job.pagesPerSide;
  }

  const S = Math.ceil(leaves.length / perSheet);
  const piles = !folded && f !== 'order';
  const byPage = new Map(pages.map(p => [p.pageNumber, p] as const));
  const inksOf = (list: number[]) => {
    const set = new Set(list.flatMap(p => pageInks(byPage.get(p))));
    return INKS.filter(i => set.has(i));
  };
  const sheets: PressSheet[] = Array.from({ length: S }, (_, s) => {
    const on = Array.from({ length: perSheet }, (_, c) => leaves[piles ? c * S + s : s * perSheet + c]).filter(Boolean);
    const real = (side: 'front' | 'back') => on.flatMap(l => l[side]).filter(p => byPage.has(p)).sort((a, b) => a - b);
    const front = real('front'), back = real('back');
    const frontInks = inksOf(front), backInks = inksOf(back);
    const [a, b] = [frontInks.length, backInks.length].sort((x, y) => y - x);
    return { no: s + 1, front, back, frontInks, backInks, label: `${a}/${b}` };
  });

  // The same content on every place makes several copies at once.
  const copiesAtOnce = f === 'same'
    ? Math.max(1, Math.floor(job.pagesPerSide / (folded ? 2 : job.ppp))) : 1;
  const repeats = Math.ceil(run / copiesAtOnce);
  const inkText = (i: Ink[]) => i.join('') || '–';
  const groups = [...new Set(sheets.map(s => s.label))].sort().reverse().map(label => {
    const list = sheets.filter(s => s.label === label);
    return {
      label, sheets: list, run: list.length * repeats,
      inks: [...new Set(list.map(s => {
        const [x, y] = s.frontInks.length >= s.backInks.length ? [s.frontInks, s.backInks] : [s.backInks, s.frontInks];
        return `${inkText(x)}/${inkText(y)}`;
      }))],
    };
  });
  return { fill: f, sheets, repeats, groups };
}
