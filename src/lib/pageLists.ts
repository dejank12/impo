import { SheetColorResult } from './types';

/**
 * PitStop's page-range field: ranges, commas, no spaces. Same numbers the
 * on-screen list shows, minus the prettifying whitespace, so it can be pasted
 * without cleaning up afterwards.
 */
export const pitstopRanges = (nums: number[]): string => {
  if (nums.length === 0) return '';
  const sorted = [...nums].sort((a, b) => a - b);
  const out: string[] = [];
  let start = sorted[0], end = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === end || sorted[i] === end + 1) { end = sorted[i]; continue; }
    out.push(start === end ? `${start}` : `${start}-${end}`);
    start = end = sorted[i];
  }
  out.push(start === end ? `${start}` : `${start}-${end}`);
  return out.join(',');
};

/**
 * Every page carried by the sheets of one kind — i.e. exactly what ends up in
 * the COLOR or the BW split, since one colour page turns its whole sheet.
 * `total` clamps away saddle-stitch padding: page 95 of a 94-page file exists
 * on the imposition but not in the PDF, and neither PitStop nor pdf-lib
 * forgives being asked for it.
 */
export const pagesOfSheets = (
  sheets: SheetColorResult[] | null,
  wantColor: boolean,
  total: number
): number[] =>
  (sheets ?? [])
    .filter(sh => sh.isColor === wantColor)
    .flatMap(sh => sh.pages)
    .filter(pn => pn >= 1 && pn <= total)
    .sort((a, b) => a - b);

/**
 * A page list as people type it ("21-30, 45" — spaces, commas, semicolons,
 * en dashes all fine) read back into page numbers. `bad` is what is not a page
 * or a range, `over` the pages past the last page of the file.
 */
export const parsePageList = (text: string, total: number): { pages: number[]; bad: string[]; over: number[] } => {
  const set = new Set<number>(), bad: string[] = [], over = new Set<number>();
  for (const raw of text.split(/[,;\s]+/)) {
    const tok = raw.trim();
    if (!tok) continue;
    const m = tok.match(/^(\d+)(?:[-\u2013\u2014](\d+))?$/);
    if (!m) { bad.push(tok); continue; }
    let a = +m[1], b = m[2] ? +m[2] : a;
    if (a < 1 || b < 1) { bad.push(tok); continue; }
    if (a > b) [a, b] = [b, a];
    if (b - a > 100000) { bad.push(tok); continue; }
    for (let p = a; p <= b; p++) { if (p <= total) set.add(p); else over.add(p); }
  }
  return { pages: [...set].sort((x, y) => x - y), bad, over: [...over].sort((x, y) => x - y) };
};
