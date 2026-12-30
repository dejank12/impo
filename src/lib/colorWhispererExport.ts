import { PDFDocument } from 'pdf-lib';
import jsPDF from 'jspdf';
import { installReportFont } from './pdfFont';
import imposinatorLogoUrl from '@/assets/imposinator_logo.png';
import birografLogoUrl from '@/assets/birograf_logo.png';
import { SheetColorResult, BindingType } from './types';
import type { TranslationKey } from './translations';
import type { CoverageSummary, Cmyk } from './coverageSummary';

const SR_MAP: Record<string, string> = {
  "Č": "C", "č": "c", "Ć": "C", "ć": "c",
  "Ž": "Z", "ž": "z", "Š": "S", "š": "s",
  "Đ": "Dj", "đ": "dj", "Ð": "Dj", "ð": "dj",
  // Cyrillic, to the same plain letters
  "А": "A", "а": "a", "Б": "B", "б": "b", "В": "V", "в": "v", "Г": "G", "г": "g",
  "Д": "D", "д": "d", "Ђ": "Dj", "ђ": "dj", "Е": "E", "е": "e", "Ж": "Z", "ж": "z",
  "З": "Z", "з": "z", "И": "I", "и": "i", "Ј": "J", "ј": "j", "К": "K", "к": "k",
  "Л": "L", "л": "l", "Љ": "Lj", "љ": "lj", "М": "M", "м": "m", "Н": "N", "н": "n",
  "Њ": "Nj", "њ": "nj", "О": "O", "о": "o", "П": "P", "п": "p", "Р": "R", "р": "r",
  "С": "S", "с": "s", "Т": "T", "т": "t", "Ћ": "C", "ћ": "c", "У": "U", "у": "u",
  "Ф": "F", "ф": "f", "Х": "H", "х": "h", "Ц": "C", "ц": "c", "Ч": "C", "ч": "c",
  "Џ": "Dz", "џ": "dz", "Ш": "S", "ш": "s",
};
const SR_RE = new RegExp(`[${Object.keys(SR_MAP).join("")}]`, "g");
const isUpper = (c: string | undefined) => !!c && c !== c.toLowerCase();

/**
 * Serbian letters (Latin and Cyrillic) -> plain ASCII, the same rule
 * as ImpoZilla (srToAscii) and Tools-Shtek (names.py): š -> s, đ -> dj, Đorđe -> Djordje. In an ALL-CAPS word the
 * pair stays capital (ĐAK -> DJAK). NFC first: a name from a Mac may carry
 * "š" as s + a separate caron.
 */
export function plainName(s: string): string {
  const t = s.normalize("NFC");
  return t.replace(SR_RE, (c, i: number) => {
    const r = SR_MAP[c];
    return r.length === 2 && isUpper(c) && (isUpper(t[i + 1]) || (!/\p{L}/u.test(t[i + 1] ?? "") && isUpper(t[i - 1])))
      ? r.toUpperCase()
      : r;
  });
}

export function downloadBlob(data: Uint8Array | ArrayBuffer, filename: string, mime = 'application/pdf') {
  const blob = new Blob([data instanceof ArrayBuffer ? data : (data as any).buffer ?? data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = plainName(filename);
  a.click();
  URL.revokeObjectURL(url);
}

export async function splitPdfByColor(
  pdfData: ArrayBuffer,
  colorPageNumbers: number[],
  bwPageNumbers: number[]
): Promise<{ colorPdf: Uint8Array; bwPdf: Uint8Array }> {
  const srcDoc = await PDFDocument.load(pdfData);

  const colorDoc = await PDFDocument.create();
  const bwDoc = await PDFDocument.create();

  if (colorPageNumbers.length > 0) {
    const indices = colorPageNumbers.map(p => p - 1); // 1-based to 0-based
    const pages = await colorDoc.copyPages(srcDoc, indices);
    pages.forEach(p => colorDoc.addPage(p));
  }

  if (bwPageNumbers.length > 0) {
    const indices = bwPageNumbers.map(p => p - 1);
    const pages = await bwDoc.copyPages(srcDoc, indices);
    pages.forEach(p => bwDoc.addPage(p));
  }

  return {
    colorPdf: await colorDoc.save(),
    bwPdf: await bwDoc.save(),
  };
}

export interface SidesRow {
  label: string;        // '4/4', '4/1', '1/1', '4/0', '1/0'
  hint: string;         // 'colour on both sides' …
  count: number;
  sheets: string;       // sheet ranges
  pages: string;        // PitStop page list
  frontBack?: string;   // 4/1 only: which sheets carry colour on which side
}

interface AnalysisData {
  fileName: string;
  totalPages: number;
  binding: BindingType;
  /** The binding as the operator reads it, in the app's language. */
  bindingLabel: string;
  colorSheetCount: number;
  bwSheetCount: number;
  totalSheets: number;
  colorSheetRanges: string;
  bwSheetRanges: string;
  /** Every page on those sheets, PitStop syntax — what the operator types. */
  colorSheetPages: string;
  bwSheetPages: string;
  colorPages: string;
  bwPages: string;
  colorPairs: string;
  bwPairs: string;
  insertionGuide: { afterBwPage: number; insertCount: number }[];
  insertionString: string;
  /** 4/4 · 4/1 · 1/1 groups, in press order (v2.6). */
  sides: SidesRow[];
  /** Imposed sheets by number of colours, as on screen (v4.24). */
  pressSheets?: {
    layout: string; fill: string; runSize: number; different: number; repeats: number;
    rows: { label: string; count: number; run: number; inks: string; sheets: string; pages: string }[];
  } | null;
  /** Ink coverage — the same figures as the screen (summariseCoverage). */
  coverage?: CoverageSummary | null;
  /** Coverage carried to the operator's sheet and to HP's 750 x 530 (same as the screen). */
  sheetCoverage?: {
    page: { w: number; h: number };
    n: number;
    hpN?: number;
    sheet: { w: number; h: number; ratio: number; cov: Cmyk; label?: string };
    hp: { w: number; h: number; ratio: number; cov: Cmyk };
  } | null;
  /** Translator for the report's own labels (the app's language). */
  t: (key: TranslationKey) => string;
}

async function loadImageAsBase64(url: string): Promise<string> {
  const res = await fetch(url);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

type RGB = [number, number, number];
const RED: RGB = [218, 30, 40];       // Birograf red
const INK: RGB = [36, 36, 36];
const MUTED: RGB = [112, 112, 112];
const LINE: RGB = [224, 224, 224];
const ORANGE: RGB = [234, 88, 12];
const ORANGE_SOFT: RGB = [255, 243, 235];
const GREEN: RGB = [22, 145, 74];
const GREEN_SOFT: RGB = [236, 249, 241];
const GREY_SOFT: RGB = [245, 245, 245];
// Process colours for the coverage figures (text-safe shades).
const CYAN: RGB = [0, 140, 200];
const MAGENTA: RGB = [210, 0, 120];
const YELLOW: RGB = [190, 150, 0];
const YELLOW_BAR: RGB = [245, 200, 0];
const LINE_TEXT: RGB = [190, 190, 190];

/**
 * Color Whisperer report, redesigned 2026-10-16 (dk: "it's ugly, put the logo,
 * the Birograf logo is deformed"). Both logos are now placed by their real
 * aspect ratio — the old footer forced the 747 × 330 Birograf artwork into a
 * 25 × 8 mm box and the 903 × 742 robot into a square.
 */
export async function exportAnalysisPdf(data: AnalysisData) {
  const t = data.t;
  const [imposinatorLogo, birografLogo] = await Promise.all([
    loadImageAsBase64(imposinatorLogoUrl).catch(() => ''),
    loadImageAsBase64(birografLogoUrl).catch(() => ''),
  ]);

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  // Serbian file names reach this report; see pdfFont.ts for why that matters.
  const font = await installReportFont(doc);
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 15;
  const CW = W - 2 * M;
  const FOOT = 18;                 // reserved at the bottom of every page
  let y = M;

  const color = (c: RGB) => doc.setTextColor(c[0], c[1], c[2]);
  const fill = (c: RGB) => doc.setFillColor(c[0], c[1], c[2]);
  const draw = (c: RGB) => doc.setDrawColor(c[0], c[1], c[2]);
  const style = (s: 'normal' | 'bold' | 'italic', size: number, c: RGB = INK) => {
    doc.setFont(font.family, s); doc.setFontSize(size); color(c);
  };
  const text = (s: string, x: number, yy: number, opts?: Parameters<typeof doc.text>[3]) => doc.text(font.text(s), x, yy, opts);
  const wrap = (s: string, w: number): string[] => doc.splitTextToSize(font.text(s || '—'), w);
  const lineH = (size: number) => size * 0.42;

  /** Place an image inside a box WITHOUT stretching it. Returns the drawn width. */
  const logo = (img: string, x: number, yy: number, maxW: number, maxH: number, align: 'left' | 'right' = 'left') => {
    if (!img) return 0;
    try {
      const p = doc.getImageProperties(img);
      const s = Math.min(maxW / p.width, maxH / p.height);
      const w = p.width * s, h = p.height * s;
      // The alias embeds each logo ONCE however often it is drawn (header +
      // every footer); without it the report was 3.7 MB.
      const alias = img === imposinatorLogo ? 'imposinator-logo' : 'birograf-logo';
      doc.addImage(img, 'PNG', align === 'right' ? x - w : x, yy + (maxH - h) / 2, w, h, alias, 'FAST');
      return w;
    } catch { return 0; }
  };

  const ensure = (need: number) => {
    if (y + need > H - FOOT) { doc.addPage(); y = M; }
  };

  const section = (title: string, accent: RGB) => {
    ensure(18);
    y += 4;
    fill(accent); doc.rect(M, y - 3.8, 1.2, 5, 'F');
    style('bold', 11.5); text(title, M + 3.5, y);
    y += 7;
  };

  /** A label/value block with a coloured edge — the two splits. */
  const splitBox = (title: string, count: number, accent: RGB, soft: RGB, rows: [string, string][]) => {
    const inner = CW - 8;
    const body = rows.map(([k, v]) => ({ k, lines: wrap(v, inner) }));
    const h = 9 + body.reduce((a, r) => a + 4 + r.lines.length * lineH(9.5) + 1.5, 0);
    ensure(h + 3);
    fill(soft); doc.roundedRect(M, y, CW, h, 1.5, 1.5, 'F');
    fill(accent); doc.rect(M, y, 1.4, h, 'F');
    style('bold', 11, accent); text(title, M + 5, y + 6.2);
    style('bold', 11, INK); text(String(count), M + CW - 4, y + 6.2, { align: 'right' });
    let yy = y + 11;
    for (const r of body) {
      style('bold', 7.5, MUTED); text(r.k.toUpperCase(), M + 5, yy);
      yy += 3.8;
      style('normal', 9.5); doc.text(r.lines, M + 5, yy);
      yy += r.lines.length * lineH(9.5) + 1.5;
    }
    y += h + 4;
  };

  // ── Header ────────────────────────────────────────────────────────────
  const robotW = logo(imposinatorLogo, M, y - 2, 30, 25);
  const tx = M + (robotW ? robotW + 5 : 0);
  logo(birografLogo, W - M, y, 36, 13, 'right');
  style('bold', 20, RED); text(t('colorWhisperer'), tx, y + 7);
  style('normal', 11, MUTED); text(t('reportTitle'), tx, y + 13);
  style('bold', 9.5); text(wrap(data.fileName, W - M - 42 - tx)[0] ?? '', tx, y + 19.5);
  y += 26;
  draw(RED); doc.setLineWidth(0.6); doc.line(M, y, W - M, y);
  y += 5;
  const now = new Date();
  const meta = [
    `${t('reportPages')}: ${data.totalPages}`,
    `${t('reportBinding')}: ${data.bindingLabel}`,
    `${t('reportDate')}: ${now.toLocaleDateString('sr-Latn-RS')} ${now.toLocaleTimeString('sr-Latn-RS', { hour: '2-digit', minute: '2-digit' })}`,
  ];
  style('normal', 9, MUTED); text(meta.join('     ·     '), M, y);
  y += 6;

  // ── Tiles ─────────────────────────────────────────────────────────────
  const tiles: { v: number; k: string; c: RGB; soft: RGB }[] = [
    { v: data.totalSheets, k: t('reportSheets'), c: INK, soft: GREY_SOFT },
    { v: data.colorSheetCount, k: t('reportColor'), c: ORANGE, soft: ORANGE_SOFT },
    { v: data.bwSheetCount, k: t('reportKOnly'), c: GREEN, soft: GREEN_SOFT },
    ...data.sides.map(s => ({ v: s.count, k: s.label, c: s.label.startsWith('4') ? ORANGE : GREEN, soft: GREY_SOFT })),
  ];
  const gap = 3;
  const tw = (CW - gap * (tiles.length - 1)) / tiles.length;
  tiles.forEach((tile, i) => {
    const x = M + i * (tw + gap);
    fill(tile.soft); doc.roundedRect(x, y, tw, 19, 1.5, 1.5, 'F');
    style('bold', 17, tile.c); text(String(tile.v), x + tw / 2, y + 10, { align: 'center' });
    style(tile.k.includes('/') ? 'bold' : 'normal', 8, tile.k.includes('/') ? INK : MUTED);
    text(tile.k, x + tw / 2, y + 15.5, { align: 'center' });
  });
  y += 25;

  // ── Press sheets by colours ───────────────────────────────────────────
  const ps = data.pressSheets;
  if (ps) {
    const num = (v: number) => v.toLocaleString('en-US');
    section(t('pressSheetsTitle'), RED);
    style('normal', 9.5); text(ps.layout, M, y); y += 4.5;
    style('normal', 8.5, MUTED); text(`${t('fillLabel')}: ${ps.fill}`, M, y); y += 6.5;
    // colours | different (right) | run (right) | inks | sheets | pages
    const x = [M + 2.5, M + 38, M + 68, M + 73, M + 98, M + 132];
    const head = () => {
      fill(GREY_SOFT); doc.rect(M, y - 4, CW, 6.5, 'F');
      style('bold', 8, MUTED);
      text(t('pressColColours'), x[0], y);
      text(t('pressColDifferent'), x[1], y, { align: 'right' });
      text(t('pressColRun').replace('{n}', num(ps.runSize)), x[2], y, { align: 'right' });
      text(t('pressColInks'), x[3], y); text(t('pressColWhich'), x[4], y); text(t('reportPages'), x[5], y);
      y += 7.5;
    };
    ensure(20); head();
    for (const r of ps.rows) {
      style('normal', 8.5);
      const cells = [wrap(r.inks, x[4] - x[3] - 2), wrap(r.sheets, x[5] - x[4] - 2), wrap(r.pages, M + CW - x[5] - 1)];
      const h = Math.max(...cells.map(c => c.length)) * lineH(8.5) + 3;
      if (y + h > H - FOOT) { doc.addPage(); y = M + 4; head(); }
      style('bold', 11); text(r.label, x[0], y);
      style('bold', 10); text(num(r.count), x[1], y, { align: 'right' });
      style('normal', 9.5); text(num(r.run), x[2], y, { align: 'right' });
      style('normal', 8.5); cells.forEach((c, i) => doc.text(c, x[3 + i], y));
      y += h;
      draw(LINE); doc.setLineWidth(0.2); doc.line(M, y - 3.6, W - M, y - 3.6);
      y += 1.2;
    }
    ensure(8);
    style('bold', 9.5); text(t('reportTotal'), x[0], y);
    text(num(ps.different), x[1], y, { align: 'right' });
    text(num(ps.different * ps.repeats), x[2], y, { align: 'right' });
    style('normal', 8.5, MUTED); text(`${num(ps.different)} × ${num(ps.repeats)} = ${num(ps.different * ps.repeats)}`, x[3], y);
    y += 6;
  }

  // ── Sheet sides table ─────────────────────────────────────────────────
  if (data.sides.length) {
    section(t('sidesTitle'), RED);
    style('normal', 8.5, MUTED); text(t('sidesLead'), M, y); y += 5;
    const cols = [18, 14, 58, CW - 18 - 14 - 58];   // label | count | sheets | pages
    const head = ['', t('reportCount'), t('reportSheetList'), t('reportPitstop')];
    ensure(8);
    fill(GREY_SOFT); doc.rect(M, y - 4, CW, 6.5, 'F');
    style('bold', 8, MUTED);
    let cx = M + 2;
    head.forEach((h, i) => { text(h, cx, y); cx += cols[i]; });
    y += 4.5;
    for (const r of data.sides) {
      const sheetsTxt = r.frontBack ? `${r.sheets}\n${r.frontBack}` : r.sheets;
      const sheetLines = doc.splitTextToSize(font.text(sheetsTxt), cols[2] - 3);
      const pageLines = doc.splitTextToSize(font.text(r.pages || '—'), cols[3] - 2);
      const rows = Math.max(2, sheetLines.length, pageLines.length);
      const h = rows * lineH(9) + 4;
      ensure(h);
      const accent = r.label.startsWith('4') ? ORANGE : GREEN;
      fill(accent); doc.rect(M, y - 1, 1, h - 1.5, 'F');
      style('bold', 12, accent); text(r.label, M + 2.5, y + 4);
      style('normal', 7, MUTED); doc.text(doc.splitTextToSize(font.text(r.hint), cols[0] + cols[1] - 6), M + 2.5, y + 8);
      style('bold', 10); text(String(r.count), M + cols[0] + 2, y + 4);
      style('normal', 9); doc.text(sheetLines, M + cols[0] + cols[1] + 2, y + 4);
      doc.text(pageLines, M + cols[0] + cols[1] + cols[2] + 2, y + 4);
      y += h;
      draw(LINE); doc.setLineWidth(0.2); doc.line(M, y - 1, W - M, y - 1);
      y += 1.5;
    }
    y += 2;
  }

  // ── Ink coverage ──────────────────────────────────────────────────────
  const cov = data.coverage;
  if (cov) {
    section(t('reportCoverage'), RED);
    style('normal', 8.5, MUTED); text(t('reportCoverageLead'), M, y); y += 5;
    // Five tiles: C, M, Y, K, total — the averages over all pages.
    const ch: { k: string; v: number; c: RGB; bar: RGB }[] = [
      { k: 'C', v: cov.all.cyan, c: CYAN, bar: CYAN },
      { k: 'M', v: cov.all.magenta, c: MAGENTA, bar: MAGENTA },
      { k: 'Y', v: cov.all.yellow, c: YELLOW, bar: YELLOW_BAR },
      { k: 'K', v: cov.all.black, c: INK, bar: INK },
      { k: t('reportTotal'), v: cov.all.total, c: RED, bar: RED },
    ];
    ensure(24);
    const cw2 = (CW - 3 * 4) / 5;
    ch.forEach((c, i) => {
      const x = M + i * (cw2 + 3);
      fill(GREY_SOFT); doc.roundedRect(x, y, cw2, 19, 1.5, 1.5, 'F');
      // A meter, not a stray mark: grey track, filled share of 100 % (400 % for the total).
      const bw = cw2 - 8;
      fill(LINE); doc.roundedRect(x + 4, y + 16.2, bw, 1.4, 0.7, 0.7, 'F');
      fill(c.bar); doc.roundedRect(x + 4, y + 16.2, Math.max(1.4, bw * Math.min(1, c.v / (i === 4 ? 400 : 100))), 1.4, 0.7, 0.7, 'F');
      style('bold', 15, c.c); text(`${c.v.toFixed(1)}%`, x + cw2 / 2, y + 8.5, { align: 'center' });
      style('bold', 8, MUTED); text(c.k, x + cw2 / 2, y + 13.2, { align: 'center' });
    });
    y += 24;
    // Colour pages vs black-only pages, side by side in one small table.
    const rows: [string, Cmyk | null][] = [
      [t('reportCoverageAll'), cov.all], [t('reportCoverageColor'), cov.color], [t('reportCoverageBw'), cov.bw],
    ];
    const colX = [M + 2, M + 66, M + 84, M + 102, M + 120, M + 138, M + 160];
    const covTable = (list: [string, Cmyk | null][]) => {
      ensure(8 + list.length * 6);
      fill(GREY_SOFT); doc.rect(M, y - 4, CW, 6.5, 'F');
      style('bold', 8, MUTED);
      ['', 'C', 'M', 'Y', 'K', 'CMYK', 'EPM'].forEach((h, i) => text(h, colX[i], y));
      y += 5.5;
      for (const [label, v] of list) {
        if (!v) continue;
        style('bold', 9); text(label, colX[0], y);
        style('normal', 9.5);
        color(CYAN); text(v.cyan.toFixed(2), colX[1], y);
        color(MAGENTA); text(v.magenta.toFixed(2), colX[2], y);
        color(YELLOW); text(v.yellow.toFixed(2), colX[3], y);
        color(INK); text(v.black.toFixed(2), colX[4], y);
        style('bold', 9.5, RED); text(`${v.total.toFixed(2)} %`, colX[5], y);
        style('bold', 9.5, INK); text(`${v.epm.total.toFixed(2)} %`, colX[6], y);
        y += 6;
      }
    };
    covTable(rows);
    if (cov.heaviest) {
      style('normal', 8.5, MUTED);
      text(t('reportCoverageHeaviest').replace('{page}', String(cov.heaviest.page)).replace('{total}', cov.heaviest.total.toFixed(1)), M, y + 1);
      y += 6;
    }
    y += 2;
    const sc = data.sheetCoverage;
    if (sc) {
      const mmTxt = (v: number) => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
      const fill3 = (k: 'reportSheetCovSheet' | 'reportSheetCovHp', w: number, h: number) =>
        t(k).replace('{w}', mmTxt(w)).replace('{h}', mmTxt(h))
          .replace('{n}', String(k === 'reportSheetCovHp' ? (sc.hpN ?? sc.n) : sc.n));
      ensure(10);
      style('bold', 9.5, INK); text(t('reportSheetCov'), M, y + 2); y += 7;
      style('normal', 8.5, MUTED); text(t('reportSheetCovLead'), M, y); y += 7;
      covTable([
        [`${t('reportSheetCovPage')} ${mmTxt(sc.page.w)} × ${mmTxt(sc.page.h)}`, cov.all],
        [sc.sheet.label ?? fill3('reportSheetCovSheet', sc.sheet.w, sc.sheet.h), sc.sheet.cov],
        [fill3('reportSheetCovHp', sc.hp.w, sc.hp.h), sc.hp.cov],
      ]);
      y += 2;
    }
  }

  // ── The two splits ────────────────────────────────────────────────────
  section(`${t('reportColorSplit')} / ${t('reportBwSplit')}`, RED);
  splitBox(t('reportColorSplit'), data.colorSheetCount, ORANGE, ORANGE_SOFT, [
    [t('reportSheetList'), data.colorSheetRanges],
    [t('reportPitstop'), data.colorSheetPages],
  ]);
  splitBox(t('reportBwSplit'), data.bwSheetCount, GREEN, GREEN_SOFT, [
    [t('reportSheetList'), data.bwSheetRanges],
    [t('reportPitstop'), data.bwSheetPages],
  ]);

  // ── Per page ──────────────────────────────────────────────────────────
  section(t('reportPerPage'), RED);
  for (const [k, v] of [
    [t('reportColorPages'), data.colorPages],
    [t('reportColorPairs'), data.colorPairs],
    [t('reportBwPages'), data.bwPages],
    [t('reportBwPairs'), data.bwPairs],
  ] as [string, string][]) {
    const lines = wrap(v, CW - 46);
    ensure(lines.length * lineH(9) + 3);
    style('bold', 8.5, MUTED); text(k, M, y);
    style('normal', 9); doc.text(lines, M + 46, y);
    y += lines.length * lineH(9) + 2.5;
  }

  // ── Fiery ─────────────────────────────────────────────────────────────
  if (data.insertionGuide.length > 0) {
    // Keep the guide in one piece when it fits on a page: a table whose last
    // rows sit alone on the next page, with no heading, is easy to misread.
    const guideH = 18 + 6.5 + data.insertionGuide.length * 5.6 + 2 + wrap(data.insertionString, CW - 8).length * lineH(9) + 12;
    if (guideH <= H - FOOT - M) ensure(guideH);
    section(t('reportFiery'), RED);
    const c1 = 14, c2 = 50;
    ensure(8);
    fill(GREY_SOFT); doc.rect(M, y - 4, CW, 6.5, 'F');
    style('bold', 8, MUTED);
    text('#', M + 2, y); text(t('reportFieryAfter'), M + c1, y); text(t('reportFieryInsert'), M + c1 + c2, y);
    y += 5;
    data.insertionGuide.forEach((e, i) => {
      ensure(6);
      if (i % 2 === 1) { fill([250, 250, 250]); doc.rect(M, y - 4, CW, 5.6, 'F'); }
      style('normal', 9, MUTED); text(String(i + 1), M + 2, y);
      style('bold', 9.5); text(String(e.afterBwPage), M + c1, y);
      style('normal', 9.5); text(`${e.insertCount}`, M + c1 + c2, y);
      y += 5.6;
    });
    y += 2;
    const lines = wrap(data.insertionString, CW - 8);
    ensure(lines.length * lineH(9) + 12);
    fill(GREY_SOFT); doc.roundedRect(M, y, CW, lines.length * lineH(9) + 10, 1.5, 1.5, 'F');
    style('bold', 7.5, MUTED); text(t('reportFieryString').toUpperCase(), M + 4, y + 4.5);
    style('normal', 9); doc.text(lines, M + 4, y + 8.5);
    y += lines.length * lineH(9) + 12;
  }

  // ── Appendix: coverage per page ───────────────────────────────────────
  if (cov && cov.pages.length) {
    doc.addPage(); y = M;
    section(t('reportCoveragePerPage'), RED);
    const cx = [M + 2, M + 16, M + 46, M + 66, M + 86, M + 106, M + 126, M + 150];
    const head = () => {
      fill(GREY_SOFT); doc.rect(M, y - 4, CW, 6.5, 'F');
      style('bold', 8, MUTED);
      [t('reportCovPage'), t('reportCovType'), 'C', 'M', 'Y', 'K', t('reportTotal'), t('reportCovArea')].forEach((h, i) => text(h, cx[i], y));
      y += 5.2;
    };
    head();
    cov.pages.forEach((p, i) => {
      if (y + 5 > H - FOOT) { doc.addPage(); y = M + 4; head(); }
      if (i % 2 === 1) { fill([250, 250, 250]); doc.rect(M, y - 3.7, CW, 4.9, 'F'); }
      style('bold', 8.5); text(String(p.page), cx[0], y);
      style('normal', 8, p.isColor ? ORANGE : GREEN); text(p.isColor ? t('reportColor') : t('reportKOnly'), cx[1], y);
      style('normal', 8.5);
      // Zeros greyed so the real values stand out.
      const ch = (v: number, c: RGB, x: number) => { color(v === 0 ? LINE_TEXT : c); text(v.toFixed(2), x, y); };
      ch(p.cyan, CYAN, cx[2]); ch(p.magenta, MAGENTA, cx[3]); ch(p.yellow, YELLOW, cx[4]); ch(p.black, INK, cx[5]);
      style('bold', 8.5); text(p.total.toFixed(2), cx[6], y);
      style('normal', 8.5, MUTED); text(p.inkedArea !== undefined ? `${p.inkedArea.toFixed(1)} %` : '—', cx[7], y);
      y += 4.9;
    });
  }

  // ── Footer on every page ──────────────────────────────────────────────
  const pageCount = (doc as unknown as { internal: { getNumberOfPages(): number } }).internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    const fy = H - 12;
    draw(LINE); doc.setLineWidth(0.3); doc.line(M, fy - 3, W - M, fy - 3);
    const rw = logo(imposinatorLogo, M, fy - 1.5, 9, 8);
    style('bold', 7.5, INK); text('BiroGraf Tabakomath', M + rw + 2.5, fy + 1.8);
    style('italic', 6.5, MUTED); text('Hasta la vista, waste.', M + rw + 2.5, fy + 5);
    style('normal', 7.5, MUTED);
    text(t('reportPage').replace('{n}', String(i)).replace('{total}', String(pageCount)), W / 2, fy + 3, { align: 'center' });
    logo(birografLogo, W - M, fy - 1, 20, 7, 'right');
  }

  const pdfBytes = doc.output('arraybuffer');
  downloadBlob(new Uint8Array(pdfBytes), data.fileName.replace(/\.pdf$/i, '') + '_analysis.pdf');
}
