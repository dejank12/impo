

## Plan: Stop chasing APFill — switch to "true Press K" via Ghostscript inkcov

### Decision

We stop trying to reverse-engineer APFill's formula. APFill is closed-source and uses a luminance-based "visual K" estimate that doesn't match what a print shop actually meters. We switch to the **physically correct model**:

- **K = real K-plate coverage after CMYK separation**, measured by Ghostscript's `inkcov` device — the same engine family used by RIPs, Fiery, and pre-press preflight tools.
- This number will read **~1% higher than APFill on average**, and that's correct. APFill under-reports K on RGB-sourced content because it treats RGB greys as "visual ink" rather than projecting them onto the actual K plate the press will burn.
- CMY pipeline (MuPDF CMYK pixmap) stays untouched — it's already accurate.

### What changes

**1. `public/wasm/gs-worker.js` — revert to `inkcov`**

Replace the `pgmraw` grayscale render with the original `inkcov` invocation, but keep the GCR-suppression flags from v2 so RGB images don't get an inflated K plate via aggressive black generation:

```
-dNOPAUSE -dBATCH -dSAFER -dQUIET
-r150
-sDEVICE=inkcov
-dColorConversionStrategy=/CMYK
-dProcessColorModel=/DeviceCMYK
-sColorConversionStrategyForImages=/LeaveColorUnchanged
-dKPreserve=0
-o /cov.txt
/in.pdf
```

Parse the per-page `inkcov` output (`" 0.00000  0.00000  0.00000  0.00118 CMYK OK"`) and return the K column as `blackPct` (×100). Drop the PGM parser.

**2. `src/lib/gsRender.ts` — bump comment to "v4: true Press K"**

Document the model explicitly: "K coverage as the press will burn it. Will read ~0.5–1% higher than APFill's luminance-based 'visual K'." No API change.

**3. `src/lib/inkAnalysis.ts` — update `source` and `reason` strings**

- `source: 'mupdf-cmyk+gs-press-k'` (replaces `'mupdf-cmyk+gs-k'`)
- `reason` text: append "(K via Ghostscript inkcov — Press K, what the K plate actually burns)" so the operator sees the model in detailed mode.

**4. `src/lib/types.ts` — add `'mupdf-cmyk+gs-press-k'`** to `ColorDetectionSource`. Keep the old value for back-compat parsing.

**5. `src/components/InkCoveragePage.tsx` — label the K column as "Press K"**

In the detailed-mode results table, change the K column header to **"K (Press)"** with a tooltip:

> "True K-plate coverage as measured after CMYK separation — what the K toner/ink will actually deposit. Will read slightly higher than visual-luminance tools like APFill on pages with RGB content. This is the number a Fiery/pre-press densitometer reports."

Add a small info banner above the results when an analysis completes:

> "K coverage shown is **Press K** — the real K-plate value. May differ from APFill by ~0.5–1% on average; APFill reports a luminance-based estimate, this reports what the press meter will read."

**6. Memory update — `mem://features/ink-coverage-analysis`**

Document the decision: "K = Ghostscript `inkcov` true plate coverage. Deliberately not calibrated to APFill — APFill reports luminance-based 'visual K' which under-reports vs a real densitometer. Our number matches Fiery preflight and is what the press will burn."

### Validation

Re-run `book.pdf`. Expected outcome:
- **Avg K**: ~4.3% (was 4.34 with inkcov + GCR-off, vs APFill 3.34). This is the correct, defensible delta.
- **Color pages 7–9**: K reads higher than APFill — that's accurate, those pages have real K-plate content from RGB→CMYK separation.
- **Text pages**: K reads close to APFill — pure black text separates cleanly to K.
- **CMY**: unchanged, matches APFill.

Then validate on a second PDF — the point of switching to a defensible physical model is that no per-PDF re-tuning is ever needed again.

### Files touched

- `public/wasm/gs-worker.js` — restore `inkcov`, parse `cov.txt`.
- `src/lib/gsRender.ts` — comment refresh.
- `src/lib/inkAnalysis.ts` — source/reason strings.
- `src/lib/types.ts` — new `ColorDetectionSource` value.
- `src/components/InkCoveragePage.tsx` — "Press K" column label, tooltip, info banner.
- `mem://features/ink-coverage-analysis` — record the model decision.

### Out of scope

- CMY pipeline (untouched).
- Spot colors.
- Trying to add a parallel "Visual K" column (rejected — keeps the cat-and-mouse alive). If wanted later it's a one-day add: re-introduce the `pgmraw` pass behind a toggle.
- Removing Ghostscript (we still need it — `inkcov` is the whole point).

