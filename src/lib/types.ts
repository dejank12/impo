export type BindingType = 'perfect' | 'perfect-sawing' | 'hardcover' | 'saddle-stitch' | 'free-bind';

export interface PdfInfo {
  width: number;   // Wpdf in mm
  height: number;  // Hpdf in mm
  pages: number;
  fileName?: string;
}

export interface PaperType {
  id: string;
  name: string;
  weight: number;     // gsm
  thickness: number;  // mm
}

export interface PrintDevice {
  id: string;
  name: string;
  shortSideMargin: number; // mm
  longSideMargin: number;  // mm
  maxPrintableWidth?: number;  // mm — dynamic margin: caps printable width
  minShortSideMargin?: number; // mm — floor for dynamic margin
}

export interface PaperSize {
  id: string;
  deviceId: string;
  name: string;
  width: number;  // mm
  height: number; // mm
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

export type ColorDetectionSource = 'vector' | 'raster' | 'mupdf-cmyk';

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
