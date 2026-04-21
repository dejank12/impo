

## Plan: Switch K extraction to grayscale luminance render (Option 3)

### Where we are

| Approach | Avg K (book.pdf) | vs APFill (3.34%) |
|---|---|---|
| MuPDF only | 3.25% | -0.09 |
| PDFium AA-off 300dpi | 2.94% | -0.40 |
| Ghostscript inkcov + GCR off (current) | ~4.34% | **+1.0** |
| APFill | 3.34% | — |

GCR-suppression flags helped on color pages but the document average is still ~1% high. The remaining overshoot comes from `inkcov` measuring the **K plate after CMYK separation** — even with `LeaveColorUnchanged`, GS still generates K from any source that reaches the K channel (vector text, native CMYK content, PDF objects with explicit K).

APFill effectively ignores "what plate the ink is on" and uses **per-pixel darkness (luminance)** as the K coverage proxy. We need to do the same.

### Approach — render to grayscale and compute K = (255 − pixel)/255

Replace the `inkcov` device in the worker with a grayscale raster pass:

1. Render each page via `-sDEVICE=pgmraw -sColorConversionStrategy=Gray -dOverrideICC` at 150 DPI.
2. `pgmraw` outputs concatenated 8-bit grayscale pixmaps (one per page, with PGM headers we parse).
3. For each page, walk the pixel buffer and compute `K_pct = mean(255 - pixel) / 255 * 100`.
4. Return the same `GsInkResult[]` shape — `blackPct` populated; CMY left undefined (already covered by MuPDF).

This is exactly how APFill's "K from luminance" model works on RGB-sourced content, and it generalises across:
- pure text pages (luminance ≈ ink coverage)
- BW images (whether DeviceGray or RGB-encoded)
- color images (only the dark portions contribute)
- native CMYK pages (rendered to grey via GS's standard CMYK→Gray conversion)

### Files touched

- `public/wasm/gs-worker.js` — replace `inkcov` invocation with `pgmraw` + grayscale strategy. Parse PGM stream (each page: `P5\n<W> <H>\n255\n<W*H bytes>`) and compute average darkness per page. Drop the inkcov text parser.
- `src/lib/gsRender.ts` — bump comment to "v3: grayscale luminance K"; result shape unchanged (`blackPct` set, CMY left undefined). MuPDF continues to provide CMY upstream.
- `src/lib/inkAnalysis.ts` — no API change. The merge logic already prefers GS K and falls back to MuPDF on failure; unchanged.

### Performance

- Grayscale raw at 150 DPI for A5 ≈ 1.5 MB per page → ~150 MB peak for 100 pages. We process **one page at a time** by running GS once per page (or in small batches) and freeing the buffer after each. Slight slowdown vs single-shot inkcov but still under 20 s for 100 pages.
- Alternative: keep single-shot run, parse the concatenated PGM stream sequentially without holding all pages in memory at once. Preferred — same speed as current.

### Validation

Re-run `book.pdf`:
- **Avg K**: target 3.34% ± 0.15%.
- **Page 11** (BW image + text): stays matched.
- **Page 46** (RGB BW image): target 1.7% ± 0.3% (was 4.5% pre-fix, ~? after Option 1).
- **Pages 7–9** (color images): within ± 0.5% of APFill.
- **Pages 2/5/6** (text-heavy): no regression.

If avg now lands within ±0.15%, ship. If still off by >0.5% on a class of pages, that points to a DPI mismatch with APFill — try 200 or 240 DPI.

### Risk & rollback

- Single-file change in `gs-worker.js`. If grayscale render fails, MuPDF K fallback still kicks in (existing chain in `inkAnalysis.ts`).
- We're moving from "true K plate measurement" to "luminance-based K estimate". This is a deliberate alignment with APFill's model, which is what the user is comparing against. Documented in the worker comment header.

### Out of scope

- CMY pipeline (still MuPDF, untouched).
- Spot colors.
- On-screen previews.

