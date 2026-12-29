// Guard rails in front of every download. dk kept finding export errors "the
// hard way, by noticing discrepancies" — a report that disagreed with the
// screen, a split that was a page short. These checks run BEFORE the file is
// written and, for the COLOR/BW split, again on the bytes that came out.
//
// Pure functions, no React, no DOM: each returns a list of issues. The UI
// (ExportGuardDialog) shows them and lets the operator cancel or export anyway;
// an empty list downloads straight away.
//
// Same idea as ImpoZilla's post-impose validator (imposer-app/src/lib/validate.ts):
// never ask the code that produced a number whether the number is right —
// re-derive it another way and compare.
import { PDFDocument } from 'pdf-lib';
import type { BindingType, ImpositionResult, SheetColorResult } from './types';
import type { TranslationKey } from './translations';

export type GuardLevel = 'error' | 'warn';

export interface GuardIssue {
  level: GuardLevel;
  /** Translation key; `{name}` placeholders are filled from `vars`. */
  key: TranslationKey;
  vars?: Record<string, string | number>;
}

export const fillVars = (template: string, vars?: GuardIssue['vars']): string =>
  vars ? Object.entries(vars).reduce((s, [k, v]) => s.split(`{${k}}`).join(String(v)), template) : template;

export const hasErrors = (issues: GuardIssue[]) => issues.some(i => i.level === 'error');

/** "1-4,7" or "1-4, 7" → [1,2,3,4,7]. Inverse of pitstopRanges / formatNumberRanges. */
export const expandRanges = (s: string): number[] => {
  const out: number[] = [];
  for (const part of s.split(',')) {
    const p = part.trim();
    if (!p || p === '—') continue;
    const m = /^(\d+)(?:-(\d+))?$/.exec(p);
    if (!m) return [NaN];
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    for (let n = a; n <= b; n++) out.push(n);
  }
  return out;
};

/** Short, readable list for a message: "3, 7, 12 … (+5 more)". */
const few = (nums: number[], max = 12): string =>
  nums.length <= max ? nums.join(', ') : `${nums.slice(0, max).join(', ')} … (+${nums.length - max})`;

// ─── Color Whisperer: the COLOR / BW split ────────────────────────────────

export interface ColorSplitInput {
  /** Pages in the PDF document itself (pdf.js count). 0 = no PDF (APFill only). */
  documentPages: number;
  /** Page numbers the analysis actually produced results for. */
  analysedPages: number[];
  sheets: SheetColorResult[];
  binding: BindingType;
  /** The sheet-derived lists — what goes to pdf-lib and to PitStop. */
  colorPages: number[];
  bwPages: number[];
  /** The strings that will be printed / pasted; must expand back to the lists. */
  colorPagesText?: string;
  bwPagesText?: string;
}

export function checkColorSplit(inp: ColorSplitInput): GuardIssue[] {
  const issues: GuardIssue[] = [];
  const total = inp.documentPages > 0 ? inp.documentPages : Math.max(0, ...inp.analysedPages);

  // 1. The analysis must cover the whole document, nothing more.
  if (inp.documentPages > 0 && new Set(inp.analysedPages).size !== inp.documentPages) {
    issues.push({ level: 'error', key: 'guardAnalysisCount',
      vars: { analysed: new Set(inp.analysedPages).size, pages: inp.documentPages } });
  }

  // 2. No page may sit on two sheets.
  const seen = new Map<number, number>();
  for (const sh of inp.sheets) for (const p of sh.pages) seen.set(p, (seen.get(p) ?? 0) + 1);
  const onTwoSheets = [...seen].filter(([, n]) => n > 1).map(([p]) => p).sort((a, b) => a - b);
  if (onTwoSheets.length) issues.push({ level: 'error', key: 'guardPageOnTwoSheets', vars: { list: few(onTwoSheets) } });

  // 3. Every page lands in exactly one of the two splits.
  const color = new Set(inp.colorPages);
  const bw = new Set(inp.bwPages);
  const missing: number[] = [];
  const both: number[] = [];
  for (let p = 1; p <= total; p++) {
    const c = color.has(p), b = bw.has(p);
    if (!c && !b) missing.push(p);
    if (c && b) both.push(p);
  }
  if (missing.length) issues.push({ level: 'error', key: 'guardPagesMissing', vars: { n: missing.length, list: few(missing) } });
  if (both.length) issues.push({ level: 'error', key: 'guardPagesInBoth', vars: { n: both.length, list: few(both) } });
  const dupes = (xs: number[]) => xs.filter((x, i) => xs.indexOf(x) !== i);
  const dup = [...new Set([...dupes(inp.colorPages), ...dupes(inp.bwPages)])].sort((a, b) => a - b);
  if (dup.length) issues.push({ level: 'error', key: 'guardPagesTwice', vars: { list: few(dup) } });
  const outside = [...inp.colorPages, ...inp.bwPages].filter(p => p < 1 || p > total);
  if (outside.length) issues.push({ level: 'error', key: 'guardPagesPastEnd', vars: { list: few(outside), pages: total } });

  // 4. Perfect / free binding never pads: a sheet page past the end is a bug.
  if (inp.binding === 'perfect' || inp.binding === 'free-bind' || inp.binding === 'spiral' || inp.binding === 'cut-flat') {
    const phantom = inp.sheets.flatMap(s => s.pages).filter(p => p > total);
    if (phantom.length) issues.push({ level: 'error', key: 'guardPhantomSheetPages', vars: { list: few(phantom) } });
  }

  // 5. The printed/pasted strings say the same as the lists.
  const same = (text: string | undefined, list: number[]) => {
    if (text === undefined) return true;
    const back = expandRanges(text);
    const want = [...new Set(list)].sort((a, b) => a - b);
    return back.length === want.length && back.every((n, i) => n === want[i]);
  };
  if (!same(inp.colorPagesText, inp.colorPages)) issues.push({ level: 'error', key: 'guardRangeText', vars: { which: 'COLOR' } });
  if (!same(inp.bwPagesText, inp.bwPages)) issues.push({ level: 'error', key: 'guardRangeText', vars: { which: 'BW' } });

  return issues;
}

/**
 * Re-open the split pdf-lib produced and check it against what was asked for:
 * page count, and each page's size against the source page it came from. This
 * is the check that does NOT trust the code that wrote the file.
 */
export async function verifySplitOutput(
  output: Uint8Array,
  source: ArrayBuffer,
  requestedPages: number[],
): Promise<GuardIssue[]> {
  const issues: GuardIssue[] = [];
  let out: PDFDocument, src: PDFDocument;
  try {
    [out, src] = await Promise.all([PDFDocument.load(output), PDFDocument.load(source.slice(0))]);
  } catch (e) {
    return [{ level: 'error', key: 'guardOutputUnreadable', vars: { err: String((e as Error)?.message ?? e) } }];
  }
  const n = out.getPageCount();
  if (n !== requestedPages.length) {
    issues.push({ level: 'error', key: 'guardOutputCount', vars: { got: n, want: requestedPages.length } });
    return issues;
  }
  const wrongSize: number[] = [];
  const srcPages = src.getPages();
  out.getPages().forEach((pg, i) => {
    const s = srcPages[requestedPages[i] - 1];
    if (!s) { wrongSize.push(requestedPages[i]); return; }
    const a = pg.getMediaBox(), b = s.getMediaBox();
    if (Math.abs(a.width - b.width) > 0.5 || Math.abs(a.height - b.height) > 0.5) wrongSize.push(requestedPages[i]);
  });
  if (wrongSize.length) issues.push({ level: 'error', key: 'guardOutputPageSize', vars: { list: few(wrongSize) } });
  return issues;
}

// ─── Imposition tab: the results report / CSV ─────────────────────────────

export interface CalcSnapshot {
  bleed: number; cutMarks: number; paperId: string; binding: BindingType;
  pdfWidth: number; pdfHeight: number; pdfPages: number; deviceIds: string[];
}

export interface ImpositionReportInput {
  /** What Calculate ran with, and what the inputs say now. */
  calculatedWith: CalcSnapshot | null;
  current: CalcSnapshot;
  bestBlock: ImpositionResult | null;
  bestCover: ImpositionResult | null;
  /** Production sizes the report prints NOW (from current inputs). */
  wrBlock: number; hrBlock: number;
  wrCover?: number; hrCover?: number;
  spineThickness?: number;
  paperThickness?: number;
  signatureSizes?: number[];
}

const FIELD_LABEL: Record<keyof CalcSnapshot, string> = {
  bleed: 'bleed', cutMarks: 'cut marks', paperId: 'paper', binding: 'binding',
  pdfWidth: 'PDF width', pdfHeight: 'PDF height', pdfPages: 'pages', deviceIds: 'devices',
};

export function checkImpositionReport(inp: ImpositionReportInput): GuardIssue[] {
  const issues: GuardIssue[] = [];

  // 1. Results from an older Calculate, printed next to today's inputs.
  if (inp.calculatedWith) {
    const changed = (Object.keys(FIELD_LABEL) as (keyof CalcSnapshot)[]).filter(k =>
      JSON.stringify(inp.calculatedWith![k]) !== JSON.stringify(inp.current[k]));
    if (changed.length) issues.push({ level: 'error', key: 'guardStaleResults',
      vars: { fields: changed.map(k => FIELD_LABEL[k]).join(', ') } });
  }

  // 2. Each best result must be self-consistent and match the production size
  //    the report prints beside it: used = cols × production edge.
  const checkResult = (r: ImpositionResult | null, wr: number | undefined, hr: number | undefined, part: string) => {
    if (!r) return;
    if (r.totalPagesPerSheet !== r.cols * r.rows) {
      issues.push({ level: 'error', key: 'guardUpCount', vars: { part, up: r.totalPagesPerSheet, cols: r.cols, rows: r.rows } });
    }
    if (!Number.isFinite(r.waste) || r.waste < 0 || r.waste > 100) {
      issues.push({ level: 'error', key: 'guardWaste', vars: { part, waste: r.waste } });
    }
    if (wr === undefined || hr === undefined) return;
    const [along, across] = r.orientation === 'portrait' ? [wr, hr] : [hr, wr];
    // A narrower gap / trim to trim is carried on the result as a signed gutter.
    const expW = r.cols * along + Math.max(0, r.cols - 1) * (r.gutterH ?? 0);
    const expH = r.rows * across + Math.max(0, r.rows - 1) * (r.gutterV ?? 0);
    if (Math.abs(expW - r.usedWidth) > 0.01 || Math.abs(expH - r.usedHeight) > 0.01) {
      issues.push({ level: 'error', key: 'guardGeometry', vars: {
        part, used: `${r.usedWidth.toFixed(1)} × ${r.usedHeight.toFixed(1)}`,
        exp: `${r.cols} × ${along.toFixed(2)} = ${expW.toFixed(1)}, ${r.rows} × ${across.toFixed(2)} = ${expH.toFixed(1)}`,
      } });
    }
  };
  checkResult(inp.bestBlock, inp.wrBlock, inp.hrBlock, 'block');
  checkResult(inp.bestCover, inp.wrCover, inp.hrCover, 'cover');

  // 3. Spine = pages / 2 × thickness, re-derived.
  if (inp.spineThickness !== undefined && inp.paperThickness !== undefined) {
    const exp = (inp.current.pdfPages / 2) * inp.paperThickness;
    if (Math.abs(exp - inp.spineThickness) > 0.005) {
      issues.push({ level: 'error', key: 'guardSpine', vars: {
        got: inp.spineThickness.toFixed(2), exp: `${inp.current.pdfPages}/2 × ${inp.paperThickness} = ${exp.toFixed(2)}` } });
    }
  }

  // 4. The sewing spread: ×4 each, covers the book.
  if (inp.signatureSizes?.length) {
    const bad = inp.signatureSizes.filter(s => !Number.isInteger(s) || s <= 0 || s % 4 !== 0);
    const sum = inp.signatureSizes.reduce((a, b) => a + b, 0);
    if (bad.length) issues.push({ level: 'error', key: 'guardSigNotX4', vars: { list: bad.join(', ') } });
    if (sum < inp.current.pdfPages) issues.push({ level: 'error', key: 'guardSigShort', vars: { sum, pages: inp.current.pdfPages } });
    else if (sum - inp.current.pdfPages >= 4) issues.push({ level: 'warn', key: 'guardSigBlanks', vars: { n: sum - inp.current.pdfPages } });
  }

  return issues;
}
