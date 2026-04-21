

## Plan: Use raw weighted K on all pages (drop binary-K correction)

### Diagnosis

Current code uses **binary K** (`kBinarySum`, cutoff 8/255) on K-only pages and **raw K** on color pages. Result on `book.pdf`:

- APFill avg K = 3.34%
- CW avg K = 4.03% → ~21% over

But your earlier comparison showed **raw weighted K was already accurate**, only ~2.5–4% under APFill:

| Page | APFill | CW raw K | Diff |
|------|--------|----------|------|
| 2    | 3.62   | 3.48     | -3.9% |
| 5    | 5.53   | 5.40     | -2.4% |
| 6    | 5.45   | 5.30     | -2.8% |
| 7    | 2.90   | 2.83     | -2.4% |

The binary-K correction was solving a problem that was already small, and it overshoots because cutoff=8 (≈3% of 255) promotes every faintly anti-aliased edge pixel to fully inked (255). On dense text pages this stacks up to a +20% overshoot.

The cleanest answer: **drop the binary-K correction entirely** — raw K matches APFill within ~3%, well within real-world tolerances and far better than the +21% overshoot we have now.

### The fix (one file, minimal)

In `src/lib/inkAnalysis.ts` → `analyzePdfColors`:

1. Use `blackRawPct` for **all pages** (no more isColor-based switch).
2. Remove the now-unused `kBinarySum` accumulator and `if (k >= PIXEL_BINARIZE_CUTOFF) kBinarySum += 255;` line in the pixel loop.
3. Remove the `blackBinaryPct` derivation.
4. Remove the `PIXEL_BINARIZE_CUTOFF` constant and its big comment block (no longer used).

CMY logic stays exactly as it is now (raw weighted, matches APFill).

### Expected outcome

- Avg K on `book.pdf` drops from 4.03% → ~3.25–3.30%, within ~0.05–0.1% of APFill's 3.34%.
- Per-page K returns to the previously-verified values (page 2 ≈ 3.48, page 5 ≈ 5.40, etc.).
- CMY unchanged (already accurate).
- Color/K-only verdicts unchanged (uses CMY threshold, not K).

### Files touched

- `src/lib/inkAnalysis.ts` — remove binary-K accumulator + constant; always report raw K.

### Out of scope

- Trying to close the last ~2–3% K gap to APFill exactly. That gap is the unavoidable residual from MuPDF anti-aliasing vs APFill's hard-pixel counting model; closing it requires either a proper render-time AA disable (not exposed by the binding) or a per-pixel scheme more nuanced than a single cutoff. Not worth the regression risk given current accuracy.

