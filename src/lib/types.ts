export type BindingType = 'perfect' | 'perfect-sawing' | 'hardcover' | 'saddle-stitch' | 'free-bind' | 'spiral' | 'cut-flat';

export type DeviceMode = 'simplex' | 'duplex';

/**
 * User-tunable cover/binding constants. All values optional; missing values
 * fall back to the historical hardcoded defaults inside calcCoverDimensions.
 */
export interface CoverSettings {
  perfect?: { spineExtra?: number; flapsEnabled?: boolean; flapWidth?: number }; // spineExtra default 1
  perfectSawing?: { spineMultiplier?: number; spineExtra?: number }; // 1.15, 1
  hardcover?: {
    edgeInset?: number;        // -4
    wrap?: number;             // +10
    spineMultiplier?: number;  // 1.15 — hardcover blocks are sewn, so the folded
                               //        sets swell the spine above the raw block
    /** Flat-spine allowance added to the spine term. */
    footExtra?: number;        // +4
    /** Round-spine allowance — a rounded spine needs 1 mm more than a flat one. */
    roundExtra?: number;       // +5
    /** Which allowance applies. Also drives the CoverLab hand-off. */
    spineType?: 'flat' | 'round';
    boardMargin?: number;      // 20
    heightExtra?: number;      // +6
  };
  spiral?: { spiralAddition?: number };              // default 4 (range 3-5)
}

export interface PdfInfo {
  width: number;   // Wpdf in mm
  height: number;  // Hpdf in mm
  pages: number;
  fileName?: string;
  boxSource?: 'TrimBox' | 'CropBox' | 'MediaBox' | 'page.view';
  mediaBox?: { width: number; height: number }; // mm
}

export interface PaperType {
  id: string;
  name: string;
  manufacturer?: string;
  weight: number;     // gsm
  thickness: number;  // mm
  /** Compatible device IDs. Empty/missing = compatible with all devices. */
  deviceIds?: string[];
}

export interface PrintDevice {
  id: string;
  name: string;
  shortSideMargin: number; // mm
  longSideMargin: number;  // mm
  maxPrintableWidth?: number;  // mm — dynamic margin: caps printable width
  minShortSideMargin?: number; // mm — floor for dynamic margin
  /** 'digital' (cut-sheet n-up, default) or 'offset' (sheet-fed press, folded signatures). */
  kind?: 'digital' | 'offset';
  /** Color capability. Defaults to 'color' when omitted. Informational. */
  colorMode?: 'color' | 'mono';
  /** Max paper weight the device accepts (gsm). Informational. */
  maxPaperWeight?: number;
  /** Optional per-mode margin overrides (digital only). When the active mode entry
   *  exists it replaces top-level shortSideMargin/longSideMargin at calc time. */
  modes?: {
    simplex?: { shortSideMargin: number; longSideMargin: number };
    duplex?:  { shortSideMargin: number; longSideMargin: number };
  };
  /** Default print mode for this device. Falls back to 'duplex'. */
  defaultMode?: DeviceMode;
  /** Offset only: non-printable gripper edge in mm (typically 8–12). */
  gripperMargin?: number;
  /** Offset only: side reserved for color bar / control strip in mm (typically 8–10). */
  colorBarMargin?: number;
  /** Offset only: required gap between adjacent productions on the same sheet (mm). 0 for digital. */
  productionGutter?: number;
  /** Offset only: hard upper bounds for sheet dimensions (mm). Job is rejected above these. */
  maxSheetWidth?: number;
  maxSheetHeight?: number;
  /** Offset only: warn if sheet is below these (mm) — gripper / transport reliability. */
  minSheetWidth?: number;
  minSheetHeight?: number;
  /** Offset only: max paper thickness the press tolerates (mm). */
  maxPaperThickness?: number;
  /** Offset only: fixed make-ready waste per plate change (sheets). */
  makeReadyWaste?: number;
  /** Offset only: minimum economical run (copies). Below this, warn that digital is cheaper. */
  minEconomicalRun?: number;
  /** Offset only: max thickness of a folded signature (mm). Used by signature splitter. */
  maxSignatureThickness?: number;
}

export interface PaperSize {
  id: string;
  deviceId: string;
  name: string;
  width: number;  // mm
  height: number; // mm
  /** Only on a size typed in for one job: this sheet is a piece cut from a bigger one (lib/trySize). */
  cut?: { width: number; height: number; pieces: number };
}

export interface ImpositionResult {
  device: PrintDevice;
  paper: PaperSize;
  cols: number;
  rows: number;
  orientation: 'portrait' | 'landscape';
  waste: number; // percentage
  totalPagesPerSheet: number;
  usedWidth: number;
  usedHeight: number;
  printableWidth: number;
  printableHeight: number;
  /** Signed gap between neighbouring production (bleed) boxes, along the
   *  sheet's short side (between columns) and long side (between rows).
   *  Absent = the device's own gutter. Negative = the bleeds overlap, i.e. the
   *  pages sit closer than 2 x bleed trim to trim (a narrower gap, or trim to
   *  trim) - chosen from the packing advisor, never by default. */
  gutterH?: number;
  gutterV?: number;
  /** Per outer side, how far the productions hang into the machine margin. */
  relief?: { short: number; long: number };
  /** Pages one production carries (a pair 2, a single 1). Set by the caller;
   *  ranking compares PAGES, so a pair is not half as good as a single. */
  pagesPerProduction?: number;
  /** A mixed-orientation layout: this holds the drawing, the fields above only the counts (v4.31). */
  mixed?: MixedImpositionResult;
  /** Perfect binding laid out as single pages instead of pairs. */
  singles?: boolean;
}

export interface CoverResult extends ImpositionResult {
  isCover: true;
}

export interface MixedImpositionResult {
  device: PrintDevice;
  paper: PaperSize;
  splitDirection: 'horizontal' | 'vertical';
  splitPosition: number; // mm from top or left
  zoneA: { cols: number; rows: number; orientation: 'portrait' | 'landscape' };
  zoneB: { cols: number; rows: number; orientation: 'portrait' | 'landscape' };
  totalPagesPerSheet: number;
  waste: number;
  printableWidth: number;
  printableHeight: number;
}

export type ColorDetectionSource =
  | 'vector'
  | 'raster'
  | 'mupdf-cmyk'
  | 'mupdf-rgb-chroma'          // colour verdict from RGB chroma, density from CMYK pixmap
  | 'mupdf-cmyk+gs-k'           // legacy: kept for back-compat parsing
  | 'mupdf-cmyk+gs-press-k'
  | 'apfill-xls';

export interface PageColorResult {
  pageNumber: number;
  isColor: boolean;
  colorPixelRatio: number;
  /** Maximum CMY ink fraction observed (0–1). For vector source: max of any non-zero C/M/Y operand. */
  maxCmy?: number;
  /** K (black) ink fraction observed (0–1). */
  kInk?: number;
  /** Per-channel coverage % (0–100), from MuPDF CMYK pixmap. Directly comparable to APFill columns. */
  cyan?: number;
  magenta?: number;
  yellow?: number;
  black?: number;
  /** HP Indigo EPM (CMY only, black built from CMY): per separation, the pixel
   *  mean of min(100, own + K), in %. */
  epmCyan?: number;
  epmMagenta?: number;
  epmYellow?: number;
  /**
   * Inked AREA % (0–100): share of page pixels carrying ANY ink
   * (max(C,M,Y,K) > threshold). A 10% tint counts as 100 here — this is
   * the "how full is the page" number that APFill's common-coverage ratio
   * and most online calculators report. Always measured from the pixmap;
   * an APFill XLS override does NOT replace this field.
   */
  inkedAreaPct?: number;
  /**
   * Share of page pixels (%) that are genuinely CHROMATIC, measured from a
   * DeviceRGB render as max(R,G,B) − min(R,G,B) > threshold. This — not the
   * CMYK pixmap — is what decides `isColor`. A neutral (grey/black) pixel has
   * zero chroma no matter how the renderer chooses to separate it into CMYK.
   */
  chromaAreaPct?: number;
  /** Largest per-pixel chroma seen (0–1). Near 0 on a purely neutral page. */
  maxChroma?: number;
  /**
   * Page blends in DeviceRGB (`/Group << /CS /DeviceRGB /S /Transparency >>`),
   * typically a leftover from a PitStop/Acrobat RGB→CMYK conversion. The colour
   * verdict is unaffected (chroma is measured pre-separation) but the density
   * figures read low, so the UI warns.
   */
  rgbBlendingGroup?: boolean;
  /** Where the verdict came from. */
  source?: ColorDetectionSource;
  /** Human-readable reason. */
  reason?: string;
}

export interface SheetColorResult {
  sheetNumber: number;
  isColor: boolean;
  pages: number[];
}

export type DetectedColorSpace = 'CMYK' | 'RGB' | 'Gray' | 'Unknown';

export interface SignatureSplit {
  setsA: number;
  pagesA: number;
  setsB: number;
  pagesB: number;
  thicknessA: number;
  thicknessB: number;
  totalPages: number;
  warning: string | null;
}
