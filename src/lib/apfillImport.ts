import * as XLSX from 'xlsx';
import type { CmykOverride } from './inkAnalysis';

export interface ApfillPageDims {
  wPx: number;
  hPx: number;
  dpi: number;
}

export interface ApfillParseResult {
  cmyk: CmykOverride;
  dims: Map<number, ApfillPageDims>;
}

/**
 * Parse an APFill `*.CMYK_COVERAGE.xls` workbook.
 *
 * The "Results" sheet layout (observed in v11.x):
 *   row 0: title
 *   row 1: MAX  C  M  Y  K …
 *   row 2: SUM  C  M  Y  K …
 *   row 3: AVG  C  M  Y  K …
 *   row 5: header  Page  C  M  Y  K  S1..S8  Resolution  Width  Height
 *   row 6+: per-page rows (1-based pages, one row per PDF page)
 *
 * The header row is located dynamically (case-insensitive `Page | C | M | Y | K`)
 * so we tolerate minor APFill layout shifts; the per-page rows are always
 * read starting from the line immediately after the header (row 6 in the
 * standard layout).
 */
export function parseApfillXls(data: ArrayBuffer): ApfillParseResult {
  const wb = XLSX.read(data, { type: 'array' });
  const sheetName = wb.SheetNames.find(n => /result/i.test(n)) ?? wb.SheetNames[0];
  const sheet = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, blankrows: false });

  // Find header row containing "Page" then "C", "M", "Y", "K".
  let headerIdx = -1;
  let headerRow: unknown[] = [];
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const r = rows[i] as unknown[];
    if (
      String(r[0] ?? '').trim().toLowerCase() === 'page' &&
      String(r[1] ?? '').trim().toUpperCase() === 'C' &&
      String(r[2] ?? '').trim().toUpperCase() === 'M' &&
      String(r[3] ?? '').trim().toUpperCase() === 'Y' &&
      String(r[4] ?? '').trim().toUpperCase() === 'K'
    ) {
      headerIdx = i;
      headerRow = r;
      break;
    }
  }
  if (headerIdx === -1) {
    throw new Error('APFill XLS: could not locate "Page | C | M | Y | K" header row.');
  }

  // Locate Resolution / Width / Height columns (case-insensitive) — typically 13/14/15.
  const findCol = (label: string) =>
    headerRow.findIndex(c => String(c ?? '').trim().toLowerCase() === label);
  const resCol = findCol('resolution');
  const wCol = findCol('width');
  const hCol = findCol('height');

  const cmyk: CmykOverride = new Map();
  const dims = new Map<number, ApfillPageDims>();
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i] as unknown[];
    const page = Number(r[0]);
    if (!Number.isFinite(page) || page < 1) continue;
    const C = Number(r[1]);
    const M = Number(r[2]);
    const Y = Number(r[3]);
    const K = Number(r[4]);
    if (![C, M, Y, K].every(Number.isFinite)) continue;
    cmyk.set(page, { C, M, Y, K });
    if (resCol >= 0 && wCol >= 0 && hCol >= 0) {
      const dpi = Number(r[resCol]);
      const wPx = Number(r[wCol]);
      const hPx = Number(r[hCol]);
      if ([dpi, wPx, hPx].every(Number.isFinite) && dpi > 0 && wPx > 0 && hPx > 0) {
        dims.set(page, { dpi, wPx, hPx });
      }
    }
  }
  if (cmyk.size === 0) {
    throw new Error('APFill XLS: no per-page rows found.');
  }
  return { cmyk, dims };
}