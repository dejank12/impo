/**
 * PDFium-WASM wrapper for K (black) coverage measurement.
 *
 * We use PDFium specifically because it exposes hard anti-aliasing kill switches
 * (RENDER_NO_SMOOTHTEXT | RENDER_NO_SMOOTHIMAGE | RENDER_NO_SMOOTHPATH).
 * That matches APFill's hard-pixel counting model and closes the residual
 * ~3% K under-count we get from MuPDF's anti-aliased CMYK render.
 *
 * The default `page.render()` from @hyzyla/pdfium hardcodes LCD_TEXT (which
 * forces AA on), so we bypass it and call the underlying Emscripten exports
 * directly with our own flag set.
 */

const RENDER_DPI = 300;

// FPDF render flags (subset). Bit-OR together.
const FPDF_ANNOT = 0x01;
const FPDF_REVERSE_BYTE_ORDER = 0x10; // give us RGBA instead of BGRA
const FPDF_RENDER_NO_SMOOTHTEXT = 0x1000;
const FPDF_RENDER_NO_SMOOTHIMAGE = 0x2000;
const FPDF_RENDER_NO_SMOOTHPATH = 0x4000;

const FPDFBitmap_BGRA = 4; // 4 bytes per pixel; with REVERSE_BYTE_ORDER → RGBA

// Stable handle so we initialise PDFium WASM only once per page-load.
let libPromise: Promise<unknown> | null = null;

function loadLibrary(): Promise<unknown> {
  if (!libPromise) {
    libPromise = (async () => {
      const [{ PDFiumLibrary }, wasmUrlMod] = await Promise.all([
        import('@hyzyla/pdfium'),
        // Vite resolves this to a hashed asset URL at build time.
        import('@hyzyla/pdfium/dist/pdfium.wasm?url'),
      ]);
      return PDFiumLibrary.init({ wasmUrl: wasmUrlMod.default });
    })();
  }
  return libPromise;
}

export interface PdfiumKResult {
  pageNumber: number;
  /** K coverage in percent (0–100), AA-disabled, RGB→K via 255 - max(R,G,B). */
  blackPct: number;
}

/**
 * Render every page with PDFium (AA off) and return per-page K coverage.
 *
 * @param data       Raw PDF bytes.
 * @param onProgress Optional progress callback.
 */
export async function analyzePdfKCoverage(
  data: ArrayBuffer,
  onProgress?: (current: number, total: number) => void
): Promise<PdfiumKResult[]> {
  const lib = (await loadLibrary()) as {
    loadDocument: (b: Uint8Array) => Promise<unknown>;
  };
  const doc = (await lib.loadDocument(new Uint8Array(data))) as {
    getPageCount: () => number;
    getPage: (i: number) => unknown;
    destroy: () => void;
  };

  const numPages = doc.getPageCount();
  const results: PdfiumKResult[] = [];
  const scale = RENDER_DPI / 72;

  for (let i = 0; i < numPages; i++) {
    onProgress?.(i + 1, numPages);
    const page = doc.getPage(i) as {
      getOriginalSize: () => { originalWidth: number; originalHeight: number };
      // Private fields exposed at runtime by tsc-emitted JS.
      module: any;
      pageIdx: number;
    };

    let blackPct = 0;
    try {
      const { originalWidth, originalHeight } = page.getOriginalSize();
      const width = Math.max(1, Math.floor(originalWidth * scale));
      const height = Math.max(1, Math.floor(originalHeight * scale));
      const bytesPerPixel = 4;
      const buffSize = width * height * bytesPerPixel;

      const mod = page.module;
      const ptr = mod.wasmExports.malloc(buffSize);
      if (ptr === 0) throw new Error('PDFium: malloc failed');

      let bitmap: number | null = null;
      try {
        bitmap = mod._FPDFBitmap_CreateEx(
          width,
          height,
          FPDFBitmap_BGRA,
          ptr,
          width * bytesPerPixel
        );
        // Fill white (0xFFFFFFFF) — same as default render.
        mod._FPDFBitmap_FillRect(bitmap, 0, 0, width, height, 0xffffffff);

        // AA OFF on images and paths, but keep text AA ON: anti-aliased
        // edge pixels carry real ink weight and match APFill's high-DPI
        // accumulation better than hard-pixel aliased text.
        const flags =
          FPDF_ANNOT |
          FPDF_REVERSE_BYTE_ORDER |
          FPDF_RENDER_NO_SMOOTHIMAGE |
          FPDF_RENDER_NO_SMOOTHPATH;

        mod._FPDF_RenderPageBitmap(
          bitmap,
          page.pageIdx,
          0, 0,
          width, height,
          0,        // rotate
          flags
        );

        // Walk RGBA buffer → K = 255 - max(R, G, B).
        const samples = mod.HEAPU8.subarray(ptr, ptr + buffSize);
        let kSum = 0;
        const totalPixels = width * height;
        for (let p = 0; p < buffSize; p += 4) {
          const r = samples[p];
          const g = samples[p + 1];
          const b = samples[p + 2];
          // alpha at p+3 ignored (bitmap is opaque white background)
          const maxRGB = r > g ? (r > b ? r : b) : (g > b ? g : b);
          kSum += 255 - maxRGB;
        }
        blackPct = (kSum / (totalPixels * 255)) * 100;
      } finally {
        if (bitmap !== null) mod._FPDFBitmap_Destroy(bitmap);
        mod.wasmExports.free(ptr);
      }
    } catch (err) {
      // On any failure, return 0 — caller falls back to MuPDF K.
      blackPct = -1;
      // eslint-disable-next-line no-console
      console.warn(`PDFium K render failed for page ${i + 1}:`, err);
    }

    results.push({ pageNumber: i + 1, blackPct });
  }

  doc.destroy();
  return results;
}