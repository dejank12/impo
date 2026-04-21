

## Plan: Add PDFium-WASM for K coverage, keep MuPDF for CMY

### Goal

Replace MuPDF's K measurement (currently ~3% under APFill due to text anti-aliasing) with a PDFium render that has AA disabled. Keep MuPDF for C/M/Y where it already matches APFill.

### Approach

Dual-render every page:

1. **MuPDF** → CMYK pixmap → derive raw weighted **C, M, Y** (unchanged from today).
2. **PDFium** → RGBA pixmap rendered at 150 DPI with `RENDER_NO_SMOOTHTEXT | RENDER_NO_SMOOTHIMAGE | RENDER_NO_SMOOTHPATH` flags → derive **K** from `255 - max(R, G, B)` per pixel, summed and percent-normalized.
3. Report C/M/Y from MuPDF, K from PDFium. `isColor` decision and verdict logic untouched.

### Why PDFium

- It's the only browser-side PDF engine that exposes a hard AA-off switch.
- AA-off rendering matches APFill's hard-pixel counting model exactly — closes the residual 3% K gap.
- Mature WASM bindings exist (`@hyzyla/pdfium`, actively maintained).
- ~2–3 MB additional bundle, comparable to MuPDF.

### Why not all-PDFium

- PDFium renders to RGB even for CMYK PDFs. The RGB→CMY conversion is approximate and would regress current good CMY accuracy on color pages.
- Hybrid keeps each engine doing what it's best at.

### Files touched

- `package.json` — add `@hyzyla/pdfium` (or equivalent maintained binding).
- `src/lib/pdfiumRender.ts` — **new**. Lazy-loads PDFium WASM, opens the document once per `analyzePdfColors` call, renders one page at 150 DPI RGBA with AA flags off, returns the raw pixel buffer. Exposes a small wrapper that handles init + per-page render + cleanup.
- `src/lib/inkAnalysis.ts` — in `analyzePdfColors`:
  - Load PDFium document alongside the existing MuPDF document.
  - For each page, do the existing MuPDF render (used for C/M/Y).
  - Also render the same page via PDFium → walk the RGBA buffer → for each pixel compute `k = 255 - Math.max(r, g, b)`, accumulate `kSum` and pixel count → `blackPct = (kSum / (totalPixels * 255)) * 100`.
  - Replace the current MuPDF-derived `blackPct` with the PDFium one.
  - Update `reason` string to note K source.
  - Mark `source` as `'mupdf-cmyk+pdfium-k'` (extend `ColorDetectionSource` union in `src/lib/types.ts`).

### Validation

After implementation, re-run `book.pdf` and compare to APFill `book.xls`:

- **Per-page K** on text pages 2, 5, 6, 7 should land within ±0.1% of APFill (vs current −2.5 to −3.9%).
- **Avg K** should land near APFill's 3.34% (vs current ~3.25%).
- **CMY** should be unchanged.
- **Color/K-only verdict** should be unchanged on all pages.

If K matches APFill within ±0.2% across all pages → ship it. If it doesn't materially improve over current MuPDF K, revert and document the limitation rather than escalate to Ghostscript.

### Risk & rollback

- **Bundle size**: +2–3 MB WASM. Loaded lazily on first ink analysis only — no impact on initial page load.
- **Performance**: doubles per-page render time during ink analysis (one MuPDF + one PDFium render). Acceptable; ink analysis already shows a progress bar.
- **Binding maturity**: pin the exact PDFium-WASM package version. If init fails, surface a clear error and fall back to MuPDF-only K so the feature still works.
- **Rollback**: single commit; reverting restores current behavior.

### Out of scope

- Replacing MuPDF for color-space detection, page count, or sheet composition.
- Spot color (S1–S8) separation.
- Ghostscript path (only revisit if PDFium proves insufficient).
- Re-rendering on-screen previews.

