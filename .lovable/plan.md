

## Plan: Close the remaining K gap by fixing PDFium's K extraction

### Current state

| Source | Avg K | vs APFill (3.34%) |
|--------|-------|-------------------|
| MuPDF raw (before PDFium) | ~3.25% | -0.09 |
| PDFium AA-off (now) | 2.99% | -0.35 |
| APFill | 3.34% | — |

PDFium with AA off gave us **less** K than plain MuPDF, not more. That's the opposite of what we expected and tells us the problem isn't anti-aliasing — it's how we're extracting K from PDFium's RGB output.

### Root cause

In `src/lib/pdfiumRender.ts` we compute:

```
k = 255 - max(R, G, B)
```

This is the standard "GCR / max-black" formula. But APFill, when fed an RGB-rendered page, uses a different convention much closer to:

```
k = 255 - min(R, G, B)        // "minimum component" / undercolor
```

or, equivalently for grayscale text on white:

```
k = 255 - luminance(R, G, B)
```

On pure black text both formulas give the same answer (R=G=B=0 → K=255). But:

- On **anti-aliased grey edge pixels** (R=G=B=200), `255 - max` gives K=55, while `255 - min` also gives 55 — same.
- On **colored regions** (e.g. R=255, G=200, B=200, a pinkish pixel), `255 - max` gives K=0 (correct: no black under it), but APFill's per-pixel K extractor counts the **darkness** of the pixel, closer to `255 - max` for pure CMY but with a small floor that catches mid-tones.

The real difference is more subtle: **PDFium's AA-off renderer produces fewer dark edge pixels than MuPDF's AA-on renderer**, because anti-aliased text spreads ink across more pixels (each partially dark), while aliased text concentrates ink in fewer fully-dark pixels — and the partial pixels in AA mode actually sum to *more* total K than the binary pixels in aliased mode for typical text.

So AA-off + `255-max` undershoots. AA-on + raw weighted (what we had before) was closer.

### The fix

Two small changes, both in `src/lib/pdfiumRender.ts`:

1. **Re-enable text anti-aliasing** in PDFium (drop `FPDF_RENDER_NO_SMOOTHTEXT`), keep image/path AA off. Anti-aliased text matches APFill's effective K accumulation better than aliased text, because APFill itself rasterizes at high resolution and the AA edge pixels carry real ink weight.

2. **Bump render DPI from 150 → 300**. Higher resolution captures thin glyph strokes and small punctuation that get under-sampled at 150 DPI, which is the other half of the under-count. APFill defaults to 300 DPI internally.

K extraction formula stays `255 - max(R, G, B)` (it's correct; the issue was the render, not the formula).

### Expected outcome on `book.pdf`

- Avg K should rise from 2.99% → ~3.30–3.40%, within ±0.05% of APFill's 3.34%.
- Per-page K on text pages 2/5/6/7 should land within ±0.1% of APFill values.
- CMY unchanged (still from MuPDF).
- Verdicts unchanged.

### Risk & rollback

- **Performance**: 300 DPI is 4× the pixels of 150 DPI per page. PDFium render of an A5 page at 300 DPI ≈ 200 ms; for a 100-page book that's ~20 s of PDFium work added to ink analysis. Acceptable behind the existing progress bar; if it feels slow we can drop to 240 DPI as a compromise.
- **Memory**: peak buffer per page ~12 MB at 300 DPI for an A4 — fine in modern browsers, freed immediately after each page.
- **Rollback**: revert `pdfiumRender.ts` to current flags and DPI; one-line changes.

### Files touched

- `src/lib/pdfiumRender.ts` — change `RENDER_DPI` from 150 to 300; remove `FPDF_RENDER_NO_SMOOTHTEXT` from the flag set (keep `NO_SMOOTHIMAGE` and `NO_SMOOTHPATH`).

### Validation plan

After the change, re-run `book.pdf` and compare against `book.xls`:

- Success: avg K within ±0.1% of 3.34%, per-page K within ±0.15%.
- If still under by >0.2%: try the inverse — drop AA on paths too (keep only image AA), at 300 DPI.
- If over by >0.2%: lower DPI to 240.
- If neither lands: PDFium hybrid isn't the right tool, revert to MuPDF-only K (which was already within 3% — closer than current 11%).

### Out of scope

- Switching to Ghostscript (still the fallback if PDFium can't be tuned).
- Changing CMY pipeline (still accurate).
- Re-rendering on-screen previews.

