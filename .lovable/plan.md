

## Plan: Ink Coverage Tab — Color vs K Sheet Analysis

### What it does

Adds a second tab "Ink Coverage" that analyzes a PDF to count how many physical sheets are Color vs K-only, based on binding type. Uses MuPDF.js (WASM) to render pages and detect color content. Validates CMYK color space on upload.

### Sheet composition logic by binding type

**Perfect / Open binding**: Pages paired sequentially — (1,2), (3,4), (5,6)... Each pair = 1 sheet. Sheet is K only if both pages are K.

**Saddle-stitch**: Total pages padded to nearest multiple of 4. Pages composed in booklet order — sheet 1 gets pages 1, 2, N, N-1; sheet 2 gets 3, 4, N-2, N-3; etc. Each sheet has 4 pages. Sheet is color if any of the 4 pages is color.

**Sawing (perfect-sawing / hardcover)**: PDF divided into signatures (sets of 12, 16, 20, 24... pages — user picks set A and set B sizes, same as imposition tab). Within each signature, use saddle-stitch booklet logic to compose pages onto sheets. Each sheet has 4 pages.

### User flow

```text
1. Upload PDF → detect color space (CMYK? RGB? Gray?)
   → If not CMYK: show warning, suggest re-uploading CMYK PDF
   → If grayscale: show info "all pages K-only"
2. Pick binding type
3. If perfect/open: just click "Analyze"
   If saddle-stitch: just click "Analyze" (auto-pads to multiple of 4)
   If sawing/hardcover: pick paper weight + set A/B sizes, then "Analyze"
4. Results: page-level grid (green=K, orange=Color) + sheet summary table
```

### Files to create/change

**1. Install `mupdf` package**

**2. `src/lib/types.ts`**
- Add `PageColorResult { pageNumber: number; isColor: boolean; colorPixelRatio: number }`
- Add `SheetColorResult { sheetNumber: number; isColor: boolean; pages: number[] }`

**3. `src/lib/inkAnalysis.ts`** (new)
- `detectColorSpace(arrayBuffer)` — inspect PDF for CMYK/RGB/Gray color spaces via MuPDF
- `analyzePdfColors(arrayBuffer, onProgress)` — render each page at ~72 DPI, scan pixels for color content (threshold: if `|R-G| > 10 || |R-B| > 10 || |G-B| > 10` and color pixel ratio > 0.3%, page is color)
- `composeSheets(pages[], binding, signatureSetSizes?)` — maps pages to physical sheets:
  - Perfect/Open: sequential pairs
  - Saddle-stitch: booklet wrap order, pad to multiple of 4
  - Sawing: split into signatures of set A/B size, then booklet order within each signature

**4. `src/components/InkCoveragePage.tsx`** (new)
- Steps 1-3 reused from imposition: PdfImport, bleed (not needed here actually — ink analysis doesn't care about bleed), BindingSelector
- For sawing/hardcover: show PaperSelector (for thickness) + signature set size controls (reuse from SignatureSection)
- Color space badge after upload (green=CMYK, orange=RGB warning)
- "Analyze" button → progress bar → results
- Results display:
  - Page grid: color-coded cells with page numbers
  - Sheet composition table: sheet number, pages on it, color/K status
  - Summary: "X color sheets / Y K-only sheets / Z total"

**5. `src/pages/Index.tsx`**
- Wrap existing content in `<Tabs>` (shadcn tabs component)
- Tab 1 "Imposition" = current content unchanged
- Tab 2 "Ink Coverage" = `<InkCoveragePage />`
- Header stays above tabs

### Technical details

- MuPDF WASM (~5MB) loaded lazily only when Ink Coverage tab is first used
- Analysis at 72 DPI for speed (~10-15s for 300 pages)
- The `composeSheets` function for sawing reuses the same set-size logic from `calcSignatureSplit` in calculations.ts
- For saddle-stitch booklet order with N pages: sheet i gets pages [2i+1, 2i+2, N-2i, N-2i-1] (0-indexed i)

