import { BindingType, PageColorResult, SheetColorResult, DetectedColorSpace, ColorDetectionSource } from './types';
import { loadMupdf } from './mupdfLoader';

/** Optional per-page CMYK override (e.g. imported from APFill .xls). Values 0–100. */
export type CmykOverride = Map<number, { C: number; M: number; Y: number; K: number }>;

/**
 * Detect dominant color space by scanning raw PDF bytes for colorspace entries.
 */
export function detectColorSpace(data: ArrayBuffer): DetectedColorSpace {
  const bytes = new Uint8Array(data);
  const text = new TextDecoder('latin1').decode(bytes);

  const hasCMYK =
    /\/DeviceCMYK/i.test(text) ||
    (/\/ICCBased/.test(text) && /CMYK/i.test(text)) ||
    (/\/ICCBased/.test(text) && /\/N\s*4/.test(text)) ||
    /\/Separation\s/.test(text);
  const hasRGB =
    /\/DeviceRGB/i.test(text) ||
    (/\/ICCBased/.test(text) && /\/N\s*3/.test(text));
  const hasGray =
    /\/DeviceGray/i.test(text) ||
    (/\/ICCBased/.test(text) && /\/N\s*1/.test(text));

  if (hasCMYK) return 'CMYK';
  if (hasRGB) return 'RGB';
  if (hasGray) return 'Gray';
  return 'Unknown';
}

/**
 * The same verdict as {@link detectColorSpace}, for files whose objects sit in
 * compressed object streams (the raw byte scan then sees no colour space at
 * all and says 'Unknown'). MuPDF reads every object, object streams included,
 * and the decoded page content, where colour can be set by the k / rg / g
 * operators without a colour-space name anywhere in the file.
 */
export async function detectColorSpaceDeep(data: ArrayBuffer): Promise<DetectedColorSpace> {
  const quick = detectColorSpace(data.slice(0));
  if (quick !== 'Unknown') return quick;
  const mupdf = await loadMupdf();
  const doc = mupdf.Document.openDocument(new Uint8Array(data), 'application/pdf');
  try {
    const pdf = doc.asPDF();
    if (!pdf) return 'Unknown';
    let cmyk = false, rgb = false, gray = false;
    const NUM = String.raw`[-+]?(?:\d+\.?\d*|\.\d+)\s+`;
    const opK = new RegExp(String.raw`(?:^|\s)(?:${NUM}){4}[kK](?=\s|$)`, 'm');
    const opRGB = new RegExp(String.raw`(?:^|\s)(?:${NUM}){3}(?:rg|RG)(?=\s|$)`, 'm');
    const opG = new RegExp(String.raw`(?:^|\s)${NUM}[gG](?=\s|$)`, 'm');
    const n = pdf.countObjects();
    for (let i = 1; i < n && !rgb; i++) {
      // isStream / readStream work on the indirect reference; resolve() gives only the dictionary.
      let obj, text: string;
      try { obj = pdf.newIndirect(i); text = obj.resolve().toString(true, true); } catch { continue; }
      if (/\/DeviceCMYK|\/Separation[\s/[]|\/DeviceN/.test(text) || (/\/ICCBased|\/Alternate/.test(text) && /\/N\s*4\b/.test(text))) cmyk = true;
      if (/\/DeviceRGB/.test(text) || (obj.isStream() && /\/N\s*3\b/.test(text) && !/\/Subtype|\/Type\s*\/(?:ObjStm|XRef)/.test(text))) rgb = true;
      if (/\/DeviceGray/.test(text)) gray = true;
      // Page content and form XObjects: colour set by operators.
      if (obj.isStream() && !/\/Subtype\s*\/Image|\/Type\s*\/(?:XRef|ObjStm|Metadata|EmbeddedFile)|\/FontFile|\/Length1|\/N\s*[134]\b/.test(text)) {
        try {
          const body = obj.readStream().asString();
          if (opK.test(body)) cmyk = true;
          if (opRGB.test(body)) rgb = true;
          if (opG.test(body)) gray = true;
        } catch { /* undecodable stream: skip */ }
      }
    }
    // Any RGB at all is what needs a warning (mixed files are usual: CMYK text, RGB photos).
    return rgb ? 'RGB' : cmyk ? 'CMYK' : gray ? 'Gray' : 'Unknown';
  } finally {
    doc.destroy();
  }
}

// ---- Tunables -------------------------------------------------------------

/** Render DPI for MuPDF CMYK pixmap. 150 matches APFill's default. */
/**
 * Hand the main thread back to the browser between pages.
 *
 * Every MuPDF render is synchronous WASM. Without a yield the whole analysis
 * runs as ONE task: React never paints, so the progress the caller wires up
 * stays frozen and the button keeps reading "Analyze ink coverage" until the
 * very end. Measured on an 84-page job (700 x 500 mm pages): 6.1 seconds of
 * completely dead UI, no spinner, no page counter.
 *
 * MessageChannel rather than setTimeout(0): a hidden tab clamps timers to
 * ~1/s, so switching away mid-run would starve the analysis to one page per
 * second. A channel message is a macrotask that is not throttled that way.
 */
export function yieldToBrowser(): Promise<void> {
  if (typeof MessageChannel === 'undefined') {
    return new Promise(resolve => setTimeout(resolve, 0));
  }
  return new Promise(resolve => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(0);
  });
}

const RENDER_DPI = 150;
/** Per-pixel CMY ink threshold (out of 255). ~2% — ignores anti-aliasing noise. */
const PIXEL_CMY_THRESHOLD = 5;
/** Page-level coverage threshold (%). Page is "color" if any of C/M/Y exceeds this. APFill-strict ≈ 0.05%. */
const PAGE_COLOR_THRESHOLD_PERCENT = 0.05;
/**
 * Per-pixel chroma threshold (out of 255) in the DeviceRGB render.
 * Measured on real PitStop-converted files: neutral pages top out at a chroma
 * of 5 (pure anti-aliasing noise) while genuinely coloured pages reach 105–172.
 * 10 sits in that 20× gap with room to spare.
 */
const PIXEL_CHROMA_THRESHOLD = 10;
/** Page is "colour" when this share (%) of its pixels are chromatic. */
const PAGE_CHROMA_AREA_THRESHOLD_PERCENT = 0.05;

/**
 * Testable helper: walk raw CMYK pixmap samples and compute both
 * DENSITY (mean ink per channel, %) and inked AREA % (share of pixels
 * carrying any ink above the noise threshold). Density is what an 8% tint
 * page reports as ~8%; area is what the same page reports as ~100%.
 */
export function measureCmykSamples(samples: Uint8Array | Uint8ClampedArray, stride: number) {
  let totalPixels = 0;
  let cSum = 0, mSum = 0, ySum = 0, kSum = 0;
  // HP Indigo EPM prints black as C + M + Y, so each CMY separation carries
  // its own ink plus the K of that pixel, capped at 100 % (GAMA workbook,
  // dk): EPM = min(100, C+K) + min(100, M+K) + min(100, Y+K). The cap is per
  // pixel, which is why this is summed here and not derived from averages.
  let ecSum = 0, emSum = 0, eySum = 0;
  let colorPixels = 0;
  let inkedPixels = 0;
  let maxCmyVal = 0;
  for (let p = 0; p < samples.length; p += stride) {
    const c = samples[p];
    const m = samples[p + 1];
    const y = samples[p + 2];
    const k = samples[p + 3];
    totalPixels++;
    cSum += c; mSum += m; ySum += y; kSum += k;
    ecSum += Math.min(255, c + k); emSum += Math.min(255, m + k); eySum += Math.min(255, y + k);
    const peakCmy = Math.max(c, m, y);
    if (peakCmy > maxCmyVal) maxCmyVal = peakCmy;
    if (peakCmy > PIXEL_CMY_THRESHOLD) colorPixels++;
    if (Math.max(peakCmy, k) > PIXEL_CMY_THRESHOLD) inkedPixels++;
  }
  const denom = totalPixels * 255 || 1;
  return {
    totalPixels,
    colorPixels,
    inkedPixels,
    maxCmyVal,
    cyanPct: (cSum / denom) * 100,
    magentaPct: (mSum / denom) * 100,
    yellowPct: (ySum / denom) * 100,
    blackPct: (kSum / denom) * 100,
    epmCyanPct: (ecSum / denom) * 100,
    epmMagentaPct: (emSum / denom) * 100,
    epmYellowPct: (eySum / denom) * 100,
    colorRatioPct: totalPixels > 0 ? (colorPixels / totalPixels) * 100 : 0,
    inkedAreaPct: totalPixels > 0 ? (inkedPixels / totalPixels) * 100 : 0,
  };
}

/**
 * Testable helper: walk raw DeviceRGB pixmap samples and measure CHROMA —
 * how far each pixel departs from neutral grey, as max(R,G,B) − min(R,G,B).
 *
 * This is the colour verdict, and it is deliberately taken BEFORE any CMYK
 * separation. Black generation / UCR / GCR are rendering-intent decisions, not
 * properties of the document: the same neutral black can separate to K-only or
 * to a four-colour composite depending on the profile in play. Chroma cannot be
 * fooled that way — a grey pixel is grey in every colour space.
 *
 * Density is NOT taken from here — that stays with the DeviceCMYK pixmap.
 */
export function measureRgbChroma(samples: Uint8Array | Uint8ClampedArray, stride: number) {
  let totalPixels = 0;
  let chromaticPixels = 0;
  let maxChroma = 0;
  for (let p = 0; p < samples.length; p += stride) {
    const r = samples[p];
    const g = samples[p + 1];
    const b = samples[p + 2];
    const hi = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const lo = r < g ? (r < b ? r : b) : (g < b ? g : b);
    const chroma = hi - lo;
    totalPixels++;
    if (chroma > maxChroma) maxChroma = chroma;
    if (chroma > PIXEL_CHROMA_THRESHOLD) chromaticPixels++;
  }
  return {
    totalPixels,
    chromaticPixels,
    maxChroma,
    chromaAreaPct: totalPixels > 0 ? (chromaticPixels / totalPixels) * 100 : 0,
  };
}

/**
 * Does this page carry a transparency group that blends in DeviceRGB —
 * i.e. `/Group << /CS /DeviceRGB /S /Transparency /Type /Group >>`?
 *
 * Why this matters: PitStop (and Acrobat) convert page CONTENT to CMYK but
 * routinely leave the page group's blending space at DeviceRGB. A spec-
 * compliant renderer must then composite that page in RGB, so clean `0 0 0 1 k`
 * text makes a round trip through RGB and comes back as composite black. The
 * file looks CMYK and measures like RGB. Ghostscript (APFill's backend) takes a
 * different route, which is why APFill and Imposinator disagree on such files.
 *
 * Chroma-based classification is immune to this, but the DENSITY numbers still
 * drift low, so we surface it as a warning rather than silently absorbing it.
 *
 * Read via MuPDF's object API, NOT a raw byte scan: any PDF 1.5+ writer may put
 * page dictionaries inside a compressed /ObjStm, where a regex over the file
 * bytes sees nothing at all.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function pageHasRgbBlendingGroup(page: any): boolean {
  try {
    const obj = page.getObject?.();
    if (!obj) return false;
    const dict = obj.resolve ? obj.resolve() : obj;
    const group = dict?.get?.('Group');
    if (!group || group.isNull?.()) return false;
    const g = group.resolve ? group.resolve() : group;
    if (!g || g.isNull?.()) return false;
    const s = g.get?.('S');
    const cs = g.get?.('CS');
    return String(s ?? '') === '/Transparency' && String(cs ?? '') === '/DeviceRGB';
  } catch {
    return false;
  }
}

/**
 * Rewrite a page's transparency-group blend space from DeviceRGB to DeviceCMYK,
 * in memory, before rendering. Returns true if it changed anything.
 *
 * This repairs the PitStop leftover at source instead of compensating for it
 * downstream. Measured on the 28-page job that exposed the bug: phantom CMY
 * across its 25 neutral pages drops from a summed 69.02% to exactly 0, and mean
 * |ΔK| against APFill goes from 1.25pp to 0.20pp — parity, where merely
 * classifying by chroma still left a ~0.67pp shortfall.
 *
 * We set /CS rather than deleting /Group: it keeps the transparency-group
 * semantics (which a soft mask elsewhere on the page may depend on) and changes
 * only the blending space. Deleting the whole dictionary measured identically on
 * that file but is the more destructive edit.
 *
 * Note this is a deliberate, flagged deviation from how a spec-conforming
 * renderer would composite the page — which is the point. The file's own
 * separation is self-contradictory (CMYK content, RGB blending), different RIPs
 * disagree about it, and this is the reading that matches both APFill and what
 * the operator meant when they converted to CMYK. The UI says so.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeBlendSpaceToCmyk(page: any): boolean {
  try {
    const obj = page.getObject?.();
    if (!obj) return false;
    const dict = obj.resolve ? obj.resolve() : obj;
    const group = dict?.get?.('Group');
    if (!group || group.isNull?.()) return false;
    const g = group.resolve ? group.resolve() : group;
    if (!g || g.isNull?.()) return false;
    if (String(g.get?.('S') ?? '') !== '/Transparency') return false;
    if (String(g.get?.('CS') ?? '') !== '/DeviceRGB') return false;
    g.put('CS', 'DeviceCMYK');
    return true;
  } catch {
    return false;
  }
}

/** True when ANY page blends in DeviceRGB. See {@link pageHasRgbBlendingGroup}. */
export async function detectRgbBlendingGroup(data: ArrayBuffer): Promise<boolean> {
  const mupdf = await loadMupdf();
  const doc = mupdf.Document.openDocument(new Uint8Array(data), 'application/pdf');
  try {
    for (let i = 0; i < doc.countPages(); i++) {
      const page = doc.loadPage(i);
      const hit = pageHasRgbBlendingGroup(page);
      page.destroy();
      if (hit) return true;
    }
    return false;
  } finally {
    doc.destroy();
  }
}

// ---- MuPDF lazy loader ----------------------------------------------------


// ---- Public API -----------------------------------------------------------

/**
 * Analyze each page for color content using MuPDF CMYK pixmap rendering.
 *
 * Per page, in order:
 *  1. Repair a DeviceRGB transparency-group blend space in memory
 *     ({@link normalizeBlendSpaceToCmyk}) so neutral black is not re-separated
 *     into composite black before we ever measure it.
 *  2. Render a 150-DPI DeviceRGB pixmap and take the COLOUR VERDICT from chroma,
 *     i.e. before any separation ({@link measureRgbChroma}).
 *  3. Render a 150-DPI DeviceCMYK pixmap for DENSITY — real per-channel coverage
 *     percentages, directly comparable to APFill's xlsx columns.
 *
 * Steps 1 and 2 are independent defences. The repair fixes the common PitStop
 * case at source; chroma keeps the verdict correct even when some other
 * separation policy (an ICC output intent, a Form XObject group we did not
 * touch) still manufactures composite black.
 */
export async function analyzePdfColors(
  data: ArrayBuffer,
  onProgress?: (current: number, total: number) => void,
  apfillOverride?: CmykOverride
): Promise<PageColorResult[]> {
  const mupdf = await loadMupdf();
  const { Document, ColorSpace, Matrix } = mupdf;

  const doc = Document.openDocument(new Uint8Array(data), 'application/pdf');
  const numPages = doc.countPages();
  const results: PageColorResult[] = [];

  const scale = RENDER_DPI / 72;
  const matrix = Matrix.scale(scale, scale);

  for (let i = 0; i < numPages; i++) {
    onProgress?.(i + 1, numPages);
    // Let that progress reach the screen before this page's renders block the
    // thread again — see yieldToBrowser().
    await yieldToBrowser();
    const page = doc.loadPage(i);

    let result: PageColorResult;
    try {
      // --- 0. Repair an RGB blending group BEFORE rendering -----------------
      const rgbGroup = pageHasRgbBlendingGroup(page);
      const repaired = rgbGroup ? normalizeBlendSpaceToCmyk(page) : false;

      // --- 1. Colour verdict: DeviceRGB chroma, before any separation -------
      const rgbPixmap = page.toPixmap(matrix, ColorSpace.DeviceRGB, false);
      const rgb = measureRgbChroma(
        rgbPixmap.getPixels(),
        rgbPixmap.getNumberOfComponents() + rgbPixmap.getAlpha()
      );
      rgbPixmap.destroy();

      // --- 2. Density: DeviceCMYK pixmap (the validated measurement) --------
      const pixmap = page.toPixmap(matrix, ColorSpace.DeviceCMYK, false);
      const samples = pixmap.getPixels();
      const numComponents = pixmap.getNumberOfComponents(); // should be 4 (CMYK)
      const alpha = pixmap.getAlpha();
      const stride = numComponents + alpha;

      const m = measureCmykSamples(samples, stride);
      const { maxCmyVal } = m;
      const inkedAreaPct = m.inkedAreaPct;

      const apf = apfillOverride?.get(i + 1);
      const isColor = apf
        ? Math.max(apf.C, apf.M, apf.Y) > PAGE_COLOR_THRESHOLD_PERCENT
        : rgb.chromaAreaPct > PAGE_CHROMA_AREA_THRESHOLD_PERCENT;

      // On a NEUTRAL page the true CMY is zero by definition, so clamp it. After
      // the blend-space repair the pixmap already reads 0.00 there, but the
      // clamp still earns its place on files whose composite black comes from
      // something we did not repair (an ICC output intent, a Form XObject
      // group): reporting several percent of ink no press will lay down is
      // exactly the confident wrong number we refuse to print.
      //
      // K is always the CMYK pixmap's own measurement. Deriving it from the RGB
      // render instead reads ~15% low, which is what the repair exists to avoid.
      const cyanFinal    = apf ? apf.C : (isColor ? m.cyanPct    : 0);
      const magentaFinal = apf ? apf.M : (isColor ? m.magentaPct : 0);
      const yellowFinal  = apf ? apf.Y : (isColor ? m.yellowPct  : 0);
      const blackPct     = apf ? apf.K : m.blackPct;

      // EPM per separation. A neutral page has its CMY clamped to 0 above, so
      // each EPM separation is exactly its K. APFill gives page averages only,
      // so there the cap can only be applied to the averages (an upper bound).
      const epm = (own: number, measuredEpm: number) =>
        apf ? Math.min(100, own + blackPct) : (isColor ? measuredEpm : blackPct);
      const epmCyan = epm(cyanFinal, m.epmCyanPct);
      const epmMagenta = epm(magentaFinal, m.epmMagentaPct);
      const epmYellow = epm(yellowFinal, m.epmYellowPct);

      const kSource: ColorDetectionSource = apf ? 'apfill-xls' : 'mupdf-rgb-chroma';

      const chromaNote =
        `chroma ${rgb.chromaAreaPct.toFixed(3)}% of pixels, peak ${(rgb.maxChroma / 255 * 100).toFixed(1)}%`;

      result = {
        pageNumber: i + 1,
        isColor,
        rgbBlendingGroup: rgbGroup,
        // Share of genuinely chromatic pixels — not the CMYK pixmap's count,
        // which counts composite-black text as "colour".
        colorPixelRatio: Math.round(rgb.chromaAreaPct * 100) / 100,
        chromaAreaPct: Math.round(rgb.chromaAreaPct * 1000) / 1000,
        maxChroma: Math.round((rgb.maxChroma / 255) * 10000) / 10000,
        maxCmy: Math.round((maxCmyVal / 255) * 10000) / 10000,
        kInk: Math.round((blackPct / 100) * 10000) / 10000,
        cyan: Math.round(cyanFinal * 1000) / 1000,
        magenta: Math.round(magentaFinal * 1000) / 1000,
        yellow: Math.round(yellowFinal * 1000) / 1000,
        black: Math.round(blackPct * 1000) / 1000,
        epmCyan: Math.round(epmCyan * 1000) / 1000,
        epmMagenta: Math.round(epmMagenta * 1000) / 1000,
        epmYellow: Math.round(epmYellow * 1000) / 1000,
        // Inked-area is always measured from the pixmap — an APFill XLS
        // override deliberately does NOT touch this field (density and
        // area are different quantities).
        inkedAreaPct: Math.round(inkedAreaPct * 100) / 100,
        source: kSource,
        reason: apf
          ? (isColor
              ? `CMY coverage C=${cyanFinal.toFixed(3)}% M=${magentaFinal.toFixed(3)}% Y=${yellowFinal.toFixed(3)}% (imported from APFill XLS)`
              : 'K-only (imported from APFill XLS)')
          : (isColor
              ? `Colour: ${chromaNote}`
              : `K-only: neutral render, ${chromaNote}`)
            + (repaired ? ' · RGB blending group repaired to CMYK before measuring' : '')
            + (rgbGroup && !repaired ? ' · RGB blending group (unrepaired) — density may read low' : ''),
      };

      pixmap.destroy();
    } catch (err) {
      result = {
        pageNumber: i + 1,
        isColor: false,
        colorPixelRatio: 0,
        source: 'mupdf-cmyk' as ColorDetectionSource,
        reason: 'MuPDF render failed: ' + String(err),
      };
    }

    results.push(result);
    page.destroy();
  }

  doc.destroy();
  return results;
}

/**
 * Compose pages into physical sheets based on binding type.
 */
export function composeSheets(
  pageResults: PageColorResult[],
  binding: BindingType,
  /** Sewn signature sizes in BOOK ORDER, e.g. [16,16,16,16,20]. Order decides
   *  which pages land in which signature, so it is the list, not a pair of
   *  counts. See src/lib/signatureSpread.ts. */
  signatureSizes?: number[]
): SheetColorResult[] {
  if (binding === 'perfect' || binding === 'free-bind' || binding === 'cut-flat') {
    return composePerfect(pageResults);
  }

  if (binding === 'saddle-stitch') {
    return composeSaddleStitch(pageResults);
  }

  if ((binding === 'perfect-sawing' || binding === 'hardcover') && signatureSizes?.length) {
    return composeSawing(pageResults, signatureSizes);
  }

  return composePerfect(pageResults);
}

function composePerfect(pages: PageColorResult[]): SheetColorResult[] {
  const sheets: SheetColorResult[] = [];
  for (let i = 0; i < pages.length; i += 2) {
    const sheetPages = [pages[i].pageNumber];
    if (i + 1 < pages.length) sheetPages.push(pages[i + 1].pageNumber);

    const isColor = sheetPages.some(pn => {
      const p = pages.find(pp => pp.pageNumber === pn);
      return p?.isColor ?? false;
    });

    sheets.push({
      sheetNumber: sheets.length + 1,
      isColor,
      pages: sheetPages,
    });
  }
  return sheets;
}

function composeSaddleStitch(pages: PageColorResult[]): SheetColorResult[] {
  const n = pages.length;
  const padded = Math.ceil(n / 4) * 4;

  const colorMap = new Map<number, boolean>();
  for (const p of pages) colorMap.set(p.pageNumber, p.isColor);
  for (let i = n + 1; i <= padded; i++) colorMap.set(i, false);

  const sheets: SheetColorResult[] = [];

  for (let i = 0; i < padded / 4; i++) {
    const p1 = 2 * i + 1;
    const p2 = 2 * i + 2;
    const p3 = padded - 2 * i;
    const p4 = padded - 2 * i - 1;
    const sheetPages = [p1, p2, p3, p4];

    const isColor = sheetPages.some(pn => colorMap.get(pn) ?? false);
    sheets.push({
      sheetNumber: sheets.length + 1,
      isColor,
      pages: sheetPages.sort((a, b) => a - b),
    });
  }
  return sheets;
}

export interface SideResult {
  sheetNumber: number;
  side: 'front' | 'back';
  pages: [number, number];
  isColor: boolean;
  cyan: number;
  magenta: number;
  yellow: number;
  black: number;
}

/**
 * Compose imposed duplex sides for sheet-imposing bindings.
 * Each sheet has 4 PDF pages; we split into front (outer pair) and back (inner pair).
 * Per-channel % uses MAX of the two pages on the side (matches the Color/K-only verdict).
 * Returns [] for bindings without sheet imposition.
 */
export function composeSides(
  pageResults: PageColorResult[],
  binding: BindingType,
  /** Sewn signature sizes in BOOK ORDER, e.g. [16,16,16,16,20]. Order decides
   *  which pages land in which signature, so it is the list, not a pair of
   *  counts. See src/lib/signatureSpread.ts. */
  signatureSizes?: number[]
): SideResult[] {
  if (
    binding !== 'saddle-stitch' &&
    binding !== 'perfect-sawing' &&
    binding !== 'hardcover'
  ) {
    return [];
  }

  const sheets = composeSheets(pageResults, binding, signatureSizes);
  const pageMap = new Map<number, PageColorResult>();
  for (const p of pageResults) pageMap.set(p.pageNumber, p);

  const sides: SideResult[] = [];

  for (const sheet of sheets) {
    if (sheet.pages.length < 2) continue;
    const sorted = [...sheet.pages].sort((a, b) => a - b);
    // sorted = [low1, low2, high1, high2] for 4-page sheets
    // outer pair = lowest + highest, inner pair = the two in the middle
    const outer: [number, number] =
      sorted.length === 4 ? [sorted[0], sorted[3]] : [sorted[0], sorted[sorted.length - 1]];
    const inner: [number, number] | null =
      sorted.length === 4 ? [sorted[1], sorted[2]] : null;

    const buildSide = (
      pair: [number, number],
      side: 'front' | 'back'
    ): SideResult => {
      const a = pageMap.get(pair[0]);
      const b = pageMap.get(pair[1]);
      const c = Math.max(a?.cyan ?? 0, b?.cyan ?? 0);
      const m = Math.max(a?.magenta ?? 0, b?.magenta ?? 0);
      const y = Math.max(a?.yellow ?? 0, b?.yellow ?? 0);
      const k = Math.max(
        a?.black ?? (a?.kInk !== undefined ? a.kInk * 100 : 0),
        b?.black ?? (b?.kInk !== undefined ? b.kInk * 100 : 0)
      );
      const isColor = (a?.isColor ?? false) || (b?.isColor ?? false);
      return {
        sheetNumber: sheet.sheetNumber,
        side,
        pages: pair,
        isColor,
        cyan: c,
        magenta: m,
        yellow: y,
        black: k,
      };
    };

    sides.push(buildSide(outer, 'front'));
    if (inner) sides.push(buildSide(inner, 'back'));
  }

  return sides;
}

function composeSawing(
  pages: PageColorResult[],
  signatures: number[]
): SheetColorResult[] {
  const n = pages.length;
  const colorMap = new Map<number, boolean>();
  for (const p of pages) colorMap.set(p.pageNumber, p.isColor);

  const totalSigPages = signatures.reduce((a, b) => a + b, 0);
  for (let i = n + 1; i <= totalSigPages; i++) colorMap.set(i, false);

  const allSheets: SheetColorResult[] = [];
  let pageOffset = 0;

  for (const sigSize of signatures) {
    const sigStart = pageOffset + 1;
    const sigEnd = pageOffset + sigSize;

    for (let i = sigSize / 4 - 1; i >= 0; i--) {
      const p1 = sigStart + 2 * i;
      const p2 = sigStart + 2 * i + 1;
      const p3 = sigEnd - 2 * i;
      const p4 = sigEnd - 2 * i - 1;
      const sheetPages = [p1, p2, p3, p4];

      const isColor = sheetPages.some(pn => colorMap.get(pn) ?? false);
      allSheets.push({
        sheetNumber: allSheets.length + 1,
        isColor,
        pages: sheetPages.sort((a, b) => a - b),
      });
    }

    pageOffset += sigSize;
  }

  return allSheets;
}
