// Ink coverage figures shared by the Color Whisperer screen and its report, so
// the two can never quote different averages (v2.7). Density per channel in %
// (0–100) as measured from the MuPDF CMYK pixmap; K falls back to kInk.
import type { PageColorResult } from './types';

export interface Cmyk { cyan: number; magenta: number; yellow: number; black: number; total: number }

export interface PageCoverage extends Cmyk {
  page: number;
  isColor: boolean;
  /** Share of the page carrying any ink (%), when measured. */
  inkedArea?: number;
}

export interface CoverageSummary {
  /** All measured pages — the "Average ink coverage" figure on screen. */
  all: Cmyk;
  color: Cmyk | null;
  bw: Cmyk | null;
  /** The page with the highest total coverage. */
  heaviest: PageCoverage | null;
  pages: PageCoverage[];
}

const measured = (p: PageColorResult) =>
  !(p.cyan === undefined && p.magenta === undefined && p.yellow === undefined && p.black === undefined && p.kInk === undefined);

export function pageCoverage(p: PageColorResult): PageCoverage {
  const cyan = p.cyan ?? 0;
  const magenta = p.magenta ?? 0;
  const yellow = p.yellow ?? 0;
  const black = p.black ?? (p.kInk !== undefined ? p.kInk * 100 : 0);
  return { page: p.pageNumber, isColor: p.isColor, cyan, magenta, yellow, black, total: cyan + magenta + yellow + black, inkedArea: p.inkedAreaPct };
}

const mean = (xs: PageCoverage[]): Cmyk | null => {
  if (xs.length === 0) return null;
  const s = xs.reduce((a, p) => ({ c: a.c + p.cyan, m: a.m + p.magenta, y: a.y + p.yellow, k: a.k + p.black }), { c: 0, m: 0, y: 0, k: 0 });
  const cyan = s.c / xs.length, magenta = s.m / xs.length, yellow = s.y / xs.length, black = s.k / xs.length;
  return { cyan, magenta, yellow, black, total: cyan + magenta + yellow + black };
};

export function summariseCoverage(results: PageColorResult[] | null): CoverageSummary | null {
  if (!results) return null;
  const pages = results.filter(measured).map(pageCoverage);
  const all = mean(pages);
  if (!all) return null;
  return {
    all,
    color: mean(pages.filter(p => p.isColor)),
    bw: mean(pages.filter(p => !p.isColor)),
    heaviest: pages.reduce<PageCoverage | null>((a, p) => (!a || p.total > a.total ? p : a), null),
    pages,
  };
}
