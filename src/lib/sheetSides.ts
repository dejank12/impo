// Sheet sides in press terms: 4/4, 4/1, 1/1 (users asked for the Color
// Whisperer result "in the form these sheets are 4/4, 4/1, 1/1", 2026-10-16).
//
// Which pages share a SIDE depends on how the sheet is built, the same model
// composeSides uses:
// - 4-page sheets (saddle stitch, sewn signatures): the outer pair (lowest +
//   highest page) prints on the front, the inner pair on the back;
// - 2-page sheets (perfect / free / spiral — a leaf): the lower page is the
//   front, the higher the back;
// - a lone page (odd last leaf): front only, nothing on the back.
// A side is colour when any page on it is colour — the same verdict that makes
// the whole sheet colour, so 4/4 + 4/1 + 4/0 is exactly the COLOR split.
import type { PageColorResult, SheetColorResult } from './types';

export type SidesLabel = '4/4' | '4/1' | '1/1' | '4/0' | '1/0';

export interface SheetSides {
  sheetNumber: number;
  pages: number[];
  front: number[];
  back: number[];
  frontColor: boolean;
  /** null = nothing prints on the back. */
  backColor: boolean | null;
  label: SidesLabel;
  /** For 4/1: which side carries the colour. */
  colorSide?: 'front' | 'back';
}

export function classifySheetSides(sheets: SheetColorResult[], pages: PageColorResult[]): SheetSides[] {
  const color = new Map(pages.map(p => [p.pageNumber, p.isColor] as const));
  const isColor = (pn: number) => color.get(pn) ?? false; // padding pages are blank

  return sheets.map(sh => {
    const s = [...sh.pages].sort((a, b) => a - b);
    let front: number[], back: number[];
    if (s.length >= 4) { front = [s[0], s[s.length - 1]]; back = s.slice(1, -1); }
    else if (s.length === 2) { front = [s[0]]; back = [s[1]]; }
    else { front = s; back = []; }
    const frontColor = front.some(isColor);
    const backColor = back.length ? back.some(isColor) : null;
    let label: SidesLabel;
    let colorSide: 'front' | 'back' | undefined;
    if (backColor === null) label = frontColor ? '4/0' : '1/0';
    else if (frontColor && backColor) label = '4/4';
    else if (frontColor || backColor) { label = '4/1'; colorSide = frontColor ? 'front' : 'back'; }
    else label = '1/1';
    return { sheetNumber: sh.sheetNumber, pages: s, front, back, frontColor, backColor, label, colorSide };
  });
}

export const SIDES_ORDER: SidesLabel[] = ['4/4', '4/1', '4/0', '1/1', '1/0'];

/** Sheets grouped by label, in SIDES_ORDER, empty groups left out. */
export function groupBySides(sides: SheetSides[]): { label: SidesLabel; sheets: SheetSides[] }[] {
  return SIDES_ORDER
    .map(label => ({ label, sheets: sides.filter(s => s.label === label) }))
    .filter(g => g.sheets.length > 0);
}
