

## Plan: Replace PDFium-K with Ghostscript-WASM for accurate K coverage

### Goal

Swap the K-coverage path from PDFium (stuck at ~2.94% vs APFill's 3.34%) to Ghostscript-WASM, which uses the same rendering pipeline family as APFill and commercial pre-press tools. CMY stays on MuPDF (already accurate).

### What we're building

A new K-rendering module backed by Ghostscript compiled to WebAssembly. It runs the PDF through Ghostscript's `tiffsep1` (or `psdcmyk`) device, which produces real per-channel CMYK separations — not RGB-derived K. We sum the K channel directly per page.

### Approach

1. **Add Ghostscript-WASM** as a lazy-loaded module. Use the maintained `@jspawn/ghostscript-wasm` port (or equivalent — we'll pin whichever has working CMYK separation device support and an active maintainer at implementation time).

2. **New file `src/lib/gsRender.ts`** — wraps Ghostscript:
   - Lazy-init the WASM module on first call (cached across pages).
   - Write the input PDF into Ghostscript's virtual FS.
   - Run `gs -dNOPAUSE -dBATCH -sDEVICE=tiffsep1 -r150 -dTextAlphaBits=4 -dGraphicsAlphaBits=4 -o page-%d.tif input.pdf` (or psdcmyk for combined output).
   - Read back the K separation TIFF per page, walk pixel buffer, compute K coverage as `(sum of K samples) / (totalPixels * 255) * 100`.
   - Return a `Map<pageNumber, kPct>` shape compatible with the current `pdfiumK` map.
   - Clean up VFS files after each run.

3. **Update `src/lib/inkAnalysis.ts`**:
   - Replace the `analyzePdfKCoverage` (PDFium) call with `analyzePdfKWithGhostscript`.
   - Keep the same fallback chain: if Ghostscript fails to init or render, fall back to MuPDF-derived K (existing behavior).
   - Update `source` enum value from `mupdf-cmyk+pdfium-k` to `mupdf-cmyk+gs-k`.
   - Update the `reason` string to note "K via Ghostscript" / "K via MuPDF fallback".

4. **Remove PDFium**:
   - Delete `src/lib/pdfiumRender.ts`.
   - Remove `@hyzyla/pdfium` from `package.json`.
   - Remove the PDFium-specific `?url` import for the WASM asset.

5. **Type updates** in `src/lib/types.ts`:
   - Replace `'mupdf-cmyk+pdfium-k'` with `'mupdf-cmyk+gs-k'` in `ColorDetectionSource`.

### Performance & UX

- **Bundle**: Ghostscript-WASM is ~10–14 MB compressed. Lazy-loaded only on first ink analysis — zero impact on initial page load.
- **Worker**: Run Ghostscript inside a Web Worker so the main thread stays responsive during the multi-second render. Progress reported back via `postMessage` and surfaced through the existing progress callback.
- **Speed**: Expect 50–150 ms per page on a modern laptop for A5/A4 at 150 DPI. A 100-page book ≈ 10–15 s, comparable to current PDFium time, behind the existing progress bar.
- **Memory**: Per-page peak ~3–5 MB freed immediately. Total Ghostscript heap pre-allocated to ~256 MB (configurable).

### Validation plan

After implementation, re-run `book.pdf` and compare to `book.xls`:

- **Avg K**: target 3.34% ± 0.1%.
- **Per-page K** on text pages 2/5/6/7: within ± 0.15% of APFill.
- **CMY**: unchanged.
- **Verdicts**: unchanged.

Then validate against 2–3 other test PDFs (image-heavy, halftone, mixed) to confirm Ghostscript generalizes — the whole point of switching engines.

### Risk & rollback

- **Bundle bloat**: +10 MB lazy WASM. Mitigated by lazy load + worker isolation.
- **First-render latency**: ~1–2 s WASM init on first analysis. Acceptable behind progress bar; cached for subsequent analyses in the same session.
- **Library maturity**: Ghostscript-WASM ports are less polished than PDFium's. If the chosen port has bugs (broken CMYK separation, init failures), we either patch our wrapper or escalate to a different port. The MuPDF-K fallback ensures the feature never fully breaks.
- **Rollback**: Revert the commit. PDFium implementation can be restored from git history if needed.

### Files touched

- `package.json` — remove `@hyzyla/pdfium`, add Ghostscript-WASM package.
- `src/lib/gsRender.ts` — **new**. Ghostscript wrapper + worker.
- `src/lib/gsWorker.ts` — **new**. Web Worker hosting Ghostscript.
- `src/lib/inkAnalysis.ts` — swap PDFium call for Ghostscript call; update source/reason strings.
- `src/lib/types.ts` — update `ColorDetectionSource` enum.
- `src/lib/pdfiumRender.ts` — **delete**.
- `vite.config.ts` — add Ghostscript WASM to `optimizeDeps.exclude`, ensure worker format is ES.

### Out of scope

- Replacing MuPDF for CMY (working well, no reason to change).
- Spot-color (S1–S8) separation — possible later with `tiffsep` (multi-plate) but adds complexity.
- Server-side Ghostscript (Option D from prior plan) — not needed if WASM works.
- Replacing on-screen PDF previews.

### Decision point during implementation

If the chosen Ghostscript-WASM port fails to expose CMYK separation devices or won't init in the browser worker, I'll stop and report back rather than silently fall back to a worse approach. At that point we'd evaluate either: (a) a different port, (b) building our own Emscripten compile (multi-day effort), or (c) accepting Option A's calibration factor as the pragmatic answer.

