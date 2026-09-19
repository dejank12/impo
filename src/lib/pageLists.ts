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
