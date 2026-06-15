## Problem

Color Whisperer reads page size from pdfjs `page.getViewport()`, which only sees the **CropBox** (or MediaBox fallback). It never checks the **TrimBox**, so PDFs with a TrimBox defined for bleed are shown at the larger crop/media size, forcing the user into the manual override.

The main importer (`src/components/PdfImport.tsx`) already does this correctly using `extractPageBox()` from `src/lib/pdfBoxParser.ts`, which prefers **TrimBox → CropBox → MediaBox** via raw byte parsing.

## Plan

Unify Color Whisperer to use the same TrimBox-first parser.

### `src/components/InkCoveragePage.tsx`
- Import `extractPageBox` from `@/lib/pdfBoxParser`.
- In the PDF load handler (around lines 215–238), before falling back to pdfjs `getViewport`:
  1. Call `extractPageBox(arrayBuffer)` on the file bytes.
  2. If it returns a box, convert pts → mm (× 0.352778) and use that as `dims`.
  3. If it returns null, keep the current pdfjs `getViewport` path as fallback.
- Set both `pdfDimensions` and `detectedPdfDimensions` from the chosen source, same as today.
- Optionally surface which box was used (e.g. small label "Detected from TrimBox" vs "CropBox") next to the detected size in the override panel, mirroring the styling already used in `PdfImport.tsx`. This is a tiny UI addition and helps users trust the detection.

### Out of scope
- No changes to ink analysis, sheet composition, override UI behavior, or APFill import.
- No change to the override panel itself — it remains as a fallback for edge cases (e.g. PDFs with no TrimBox but oversized MediaBox).

### Result
PDFs with a TrimBox will auto-detect the trim size in Color Whisperer, matching the main app's behavior. The manual override stays available for PDFs where even the TrimBox is wrong.
