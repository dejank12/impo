import { SignatureSplit } from './types';

/**
 * The sewn book as an ORDERED list of signature sizes — "16, 16, 16, 16, 20" —
 * the way ImpoZilla states it and the way the bindery reads it.
 *
 * `calcSignatureSplit` answers with two sizes and two counts, which is enough to
 * buy paper but not enough to say which pages land in which signature: the shop
 * sometimes wants the odd set first, or in the middle. So the ordered list is
 * the authoritative form here, the split is only its summary, and everything
 * that maps pages to sheets takes the list.
 */

/** The recommended split, expanded in book order: the A sets, then the B sets. */
export function expandSplit(split: SignatureSplit): number[] {
  return [
    ...Array(Math.max(0, split.setsA)).fill(split.pagesA),
    ...Array(Math.max(0, split.setsB)).fill(split.pagesB),
  ];
}

/** Parse a CSV-ish set-size string ("16, 16, 20") into positive integers. */
export function parseSizes(s: string): number[] {
  return (s.match(/\d+/g) ?? []).map(Number).filter(n => n > 0);
}

/**
 * A spread is usable when every set is a multiple of 4 (a sewn signature is
 * folded sheets of 4 pages) and the sets together cover the whole book. Extra
 * pages are fine — they bind as blanks — but a short spread would drop pages.
 */
export function sizesValid(sizes: number[], pageCount: number): boolean {
  return (
    sizes.length > 0 &&
    sizes.every(n => n >= 4 && n % 4 === 0) &&
    !tooDifferent(sizes) &&
    sizes.reduce((a, b) => a + b, 0) >= pageCount
  );
}

/** Why a spread was rejected, for the message under the field. */
export type SpreadProblem = 'empty' | 'not-multiple-of-4' | 'too-different' | 'too-few-pages';

/** Two sets of one book never differ by more than one folded sheet of 4 pages (dk, 2026-12-30). */
export const MAX_SET_DIFF = 4;
const tooDifferent = (sizes: number[]) => Math.max(...sizes) - Math.min(...sizes) > MAX_SET_DIFF;

export function spreadProblem(sizes: number[], pageCount: number): SpreadProblem | null {
  if (sizes.length === 0) return 'empty';
  if (!sizes.every(n => n >= 4 && n % 4 === 0)) return 'not-multiple-of-4';
  if (tooDifferent(sizes)) return 'too-different';
  if (sizes.reduce((a, b) => a + b, 0) < pageCount) return 'too-few-pages';
  return null;
}

/** "4 × 16 + 1 × 20", counting runs of the same size in the order given. */
export function summarizeSizes(sizes: number[]): string {
  if (sizes.length === 0) return '—';
  const parts: string[] = [];
  let run = sizes[0], count = 1;
  for (let i = 1; i < sizes.length; i++) {
    if (sizes[i] === run) { count++; continue; }
    parts.push(`${count} × ${run}`);
    run = sizes[i];
    count = 1;
  }
  parts.push(`${count} × ${run}`);
  return parts.join(' + ');
}

/** Folded thickness of one signature: half its pages are sheets. */
export function setThickness(pagesInSet: number, paperThickness: number): number {
  return (pagesInSet / 2) * paperThickness;
}

export interface ResolvedSpread {
  /** The sizes actually in force, in book order. */
  sizes: number[];
  /** True when the user's typed spread is the one in force. */
  edited: boolean;
  /** Set when a typed spread was rejected and the auto plan took over. */
  problem: SpreadProblem | null;
  /** Pages the sets hold beyond the book — they bind as blanks. */
  blanks: number;
}

/**
 * What the app should actually use: the typed spread when it holds up, the
 * recommended one otherwise. A rejected spread never silently becomes the plan
 * — it falls back AND says why.
 */
export function resolveSpread(
  split: SignatureSplit,
  override: string,
  pageCount: number
): ResolvedSpread {
  const auto = expandSplit(split);
  const typed = parseSizes(override);
  const edited = override.trim() !== '' && typed.length > 0;
  const problem = edited ? spreadProblem(typed, pageCount) : null;
  const sizes = edited && !problem ? typed : auto;
  const total = sizes.reduce((a, b) => a + b, 0);
  return { sizes, edited: edited && !problem, problem, blanks: Math.max(0, total - pageCount) };
}

/** Integer solution of setsA·a + setsB·b = total, fewest large sets first. */
export function solveIntegerSplit(
  total: number,
  a: number,
  b: number
): { setsA: number; setsB: number } | null {
  if (a <= 0 || b <= 0) return null;
  if (total % a === 0) return { setsA: total / a, setsB: 0 };
  if (a === b) return null;
  const maxB = Math.floor(total / b);
  for (let nb = 1; nb <= maxB; nb++) {
    const rem = total - nb * b;
    if (rem >= 0 && rem % a === 0) return { setsA: rem / a, setsB: nb };
  }
  return null;
}

/**
 * The set that goes with the one the operator just chose: 4 pages away from it, so changing A from
 * 20 to 16 makes B 20 (dk, 2026-12-30). Of the two neighbours it takes the one that divides the book,
 * really uses the chosen set and stays within the thickness limit; B is the bigger set by habit.
 */
export function partnerSet(total: number, chosen: number, which: 'A' | 'B', paperThickness: number, maxThickness = 2): number {
  const up = chosen + MAX_SET_DIFF, down = chosen - MAX_SET_DIFF;
  const order = (which === 'A' ? [up, down, chosen] : [down, up, chosen]).filter(n => n >= 4);
  const works = (other: number) => {
    if (other === chosen) return total % chosen === 0;
    const s = which === 'A' ? solveIntegerSplit(total, chosen, other) : solveIntegerSplit(total, other, chosen);
    return !!s && (which === 'A' ? s.setsA : s.setsB) > 0;
  };
  const fits = order.filter(works);
  return fits.find(n => setThickness(n, paperThickness) <= maxThickness + 1e-9) ?? fits[0] ?? order[0];
}

/** Ready splits the operator can pick with one click: sets of S, the leftover spread as S + 4. */
export function setPicks(pages: number, paperThickness: number, maxThickness = 2): number[][] {
  const total = Math.ceil(pages / 4) * 4;
  const out = new Map<string, number[]>();
  for (const s of [8, 12, 16, 20, 24, 32]) {
    if (s > total) continue;
    const sol = solveIntegerSplit(total, s, s + 4);
    if (!sol) continue;
    const sizes = [...Array(sol.setsA).fill(s), ...Array(sol.setsB).fill(s + 4)];
    if (setThickness(Math.max(...sizes), paperThickness) <= maxThickness) out.set(sizes.join(','), sizes);
  }
  return [...out.values()];
}

export interface SignaturePlan {
  /** The recommendation, before any override. */
  recommended: SignatureSplit;
  /** The split in force — the recommendation when the A/B pair cannot divide the book. */
  split: SignatureSplit;
  /** The two set sizes asked for; the one the operator did not touch follows the other. */
  pagesA: number;
  pagesB: number;
  /** The A/B pair cannot divide the book, or its sets differ by more than MAX_SET_DIFF. */
  impossible: boolean;
  /** The ordered spread in force, and why. */
  spread: ResolvedSpread;
}

/**
 * One resolution of the sewing plan, so the panel that shows it and the code
 * that maps pages onto sheets can never drift apart. Both screens and the ink
 * composition call this; nobody re-solves the split on their own.
 */
export function planSignatures(opts: {
  pages: number;
  paperThickness: number;
  maxThickness?: number;
  overridePagesA?: number | null;
  overridePagesB?: number | null;
  sizesOverride?: string;
  /** Injected so this module does not depend on calculations.ts. */
  recommend: (pages: number, thickness: number, maxThickness: number) => SignatureSplit;
}): SignaturePlan {
  const maxThickness = opts.maxThickness ?? 2;
  const recommended = opts.recommend(opts.pages, opts.paperThickness, maxThickness);

  const overrideA = opts.overridePagesA ?? null;
  const overrideB = opts.overridePagesB ?? null;
  let { pagesA, pagesB } = recommended;
  if (overrideA !== null) {
    pagesA = overrideA;
    pagesB = overrideB ?? partnerSet(recommended.totalPages, overrideA, 'A', opts.paperThickness, maxThickness);
  } else if (overrideB !== null) {
    pagesB = overrideB;
    pagesA = partnerSet(recommended.totalPages, overrideB, 'B', opts.paperThickness, maxThickness);
  }
  let split = recommended;
  let impossible = false;

  if (overrideA !== null || overrideB !== null) {
    const solution = tooDifferent([pagesA, pagesB]) ? null : solveIntegerSplit(recommended.totalPages, pagesA, pagesB);
    // A chosen set that the book cannot hold is refused, not quietly left out.
    const dropped = !!solution && pagesA !== pagesB
      && ((overrideB === null && solution.setsA === 0) || (overrideA === null && solution.setsB === 0));
    if (solution && !dropped) {
      const thicknessA = setThickness(pagesA, opts.paperThickness);
      const thicknessB = setThickness(pagesB, opts.paperThickness);
      split = {
        setsA: solution.setsA,
        pagesA,
        setsB: solution.setsB,
        pagesB,
        thicknessA,
        thicknessB,
        totalPages: recommended.totalPages,
        warning: null,
      };
    } else {
      impossible = true;
    }
  }

  return {
    recommended,
    split,
    pagesA,
    pagesB,
    impossible,
    spread: resolveSpread(split, opts.sizesOverride ?? '', opts.pages),
  };
}
