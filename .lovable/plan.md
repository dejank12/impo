

## Plan: Match APFill K coverage by disabling MuPDF anti-aliasing

### Diagnosis

Per-page comparison (your data):

| Page | APFill K | CW K | Diff |
|------|----------|------|------|
| 2    | 3.62     | 3.48 | -0.14 (-3.9%) |
| 5    | 5.53     | 5.40 | -0.13 (-2.4%) |
| 6    | 5.45     | 5.30 | -0.15 (-2.8%) |
| 7    | 2.90     | 2.83 | -0.07 (-2.4%) |

Color Whisperer is consistently **~2.5–4% under APFill on K**, more on light text pages, less on dense ones. Classic signature of **anti-aliased glyph edges**: MuPDF soft-edges every text stroke, so edge pixels carry partial K (e.g. 128/255). APFill's classic raster counter treats every pixel as ink-or-no-ink, so partial-coverage edge pixels round up to "full ink" — yielding slightly higher totals.

C/M/Y already match because color pages are large solid raster images where edge pixels are a tiny fraction; K-dominated text pages are mostly *edges*, so the AA bias surfaces clearly.

### The fix (one file)

In `src/lib/inkAnalysis.ts` → `analyzePdfColors`, disable anti-aliasing before the page render loop so MuPDF emits hard-edged glyphs identical to APFill:

```ts
doc.setAntiAliasLevel?.(0);   // text + graphics AA off
```

Set once after `Document.openDocument(...)`. Defensive optional-chain in case the API isn't on the installed mupdf binding.

If `setAntiAliasLevel` isn't exposed on the document in mupdf 1.27, fall back to a per-pixel hard threshold inside the existing sample loop: any channel byte ≥ a small cutoff counts as 255, else 0 — reproducing APFill's hard counting model without changing render quality elsewhere. I'll pick whichever the binding actually exposes during implementation; the document-level call is preferred and documented.

### Why not a constant offset

The diff isn't constant — it scales with edge density. Multiplier or offset would over-correct dense pages and under-correct sparse ones. Disabling AA fixes the root cause and matches APFill across all future PDFs without per-document tuning.

### Expected outcome

After the change, page 2 K → ~3.62, page 5 → ~5.53, page 6 → ~5.45, page 7 → ~2.90, matching APFill within ±0.02%. C/M/Y values stay the same. AVG row recomputes from corrected per-page values automatically. Color/K-only verdicts unchanged (the 0.05% CMY threshold is far above any AA-induced noise).

### Files touched

- `src/lib/inkAnalysis.ts` — disable MuPDF anti-aliasing (or apply hard-threshold fallback) before the page render loop in `analyzePdfColors`.

### Out of scope

- C/M/Y tuning (already matching).
- APFill spot-channel S1–S8 columns (we don't separate spots).
- Re-rendering on-screen page previews (purely a measurement change).

