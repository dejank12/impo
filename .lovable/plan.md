

## Plan: MuPDF-WASM CMYK detection for Color Whisperer

Replace the current PDF.js raster fallback with **MuPDF-WASM**, which renders pages directly to **CMYK pixmaps** in the browser. Count real C/M/Y inked pixels per page — no more RGB-conversion guesswork.

### Why MuPDF-WASM (not Ghostscript-WASM)
- ~5 MB vs ~15 MB
- MIT-friendly, no AGPL concerns for our use
- Native CMYK pixmap output (`ColorSpace.DeviceCMYK`)
- Same accuracy as APFill on text-heavy PDFs

### Implementation

**1. Add dependency**
- `mupdf` (npm package, lazy-loaded only when Color Whisperer runs)

**2. Rewrite `src/lib/inkAnalysis.ts`**
- Keep existing PDF.js operator-list scan as fast pre-pass (vector-only pages skip rasterization).
- Replace `rasterScanPage()` with MuPDF CMYK render:
  - `mupdf.Document.openDocument(bytes, "application/pdf")`
  - `page.toPixmap(matrix(150dpi), DeviceCMYK, false)`
  - Walk pixmap `samples` 4 bytes at a time → real C, M, Y, K (0–255)
  - Count pixels where `max(C,M,Y) > 5` (out of 255 ≈ 2%)
  - Compute per-page **C%, M%, Y%, K% coverage** (sum / (255 × pixels))
- Page is "color" if any of C%, M%, Y% > **0.05%** (APFill-strict default)

**3. Update `PageColorResult` (`src/lib/types.ts`)**
- Add `cyan?: number`, `magenta?: number`, `yellow?: number`, `black?: number` (percentages, directly comparable to APFill columns)
- Keep existing `source` field, add `'mupdf-cmyk'` variant

**4. Update Detailed mode UI (`src/components/InkCoveragePage.tsx`)**
- Replace single "Max CMY" column with **C / M / Y / K** columns showing real percentages
- Matches APFill xlsx layout exactly → easy row-by-row diffing

**5. Translations (`src/lib/translations.ts`)**
- Add EN/SR labels for the four new columns

**6. Vite config**
- Ensure MuPDF WASM asset is served correctly (MuPDF npm ships its own `.wasm`; dynamic import handles it)

### Expected outcome
On the Volvo 18-page booklet:
- Pages 1, 6, 7, 13, 14, 15, 16 → flagged color (matches APFill)
- All K-only text pages → correctly K-only (no anti-aliasing false positives)
- Detailed table shows the same C/M/Y/K % numbers as APFill column-for-column

### Risks / mitigations
- **First-load delay** (~5 MB WASM): lazy-loaded only when user opens Color Whisperer, cached afterward. Show progress.
- **iOS Safari memory**: MuPDF is lean; 150 DPI on letter-size pages stays under 50 MB heap. If needed, fall back to 100 DPI on mobile.
- **Browser support**: All modern browsers (Chrome/Safari/Firefox/Edge). No SharedArrayBuffer required for MuPDF's standard build.

### Files touched
- **New dependency:** `mupdf`
- **Modified:** `src/lib/inkAnalysis.ts`, `src/lib/types.ts`, `src/components/InkCoveragePage.tsx`, `src/lib/translations.ts`

