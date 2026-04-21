

## Plan: Replace global CMYK binarization with a hybrid APFill-matching model

### What is wrong now

The current implementation in `src/lib/inkAnalysis.ts` applies the same hard cutoff to **all four channels**:

- `C`, `M`, `Y`, and `K` are each converted to either `0` or `255`
- that helps K-only text pages a bit
- but it also inflates color pages, because soft/partial CMY pixels get counted as full ink

That matches your report exactly: after the tuning, **CMY jumped too high** and K can also overshoot.

### Fix strategy

Use a **hybrid** calculation instead of one global rule:

1. **Compute raw weighted coverage for all channels first**
   - `C/M/Y/K` should be summed from the original MuPDF sample bytes
   - this preserves realistic CMY values on color pages

2. **Decide whether the page is Color or K-only from the raw CMY values**
   - keep the existing page-level color rule based on CMY percentages
   - this avoids false color inflation from thresholded pixels

3. **Apply the APFill-style correction only to K-only text pages**
   - for pages where CMY is below the color threshold, calculate an alternate **binary K** value using the current cutoff logic
   - use that corrected K only for those K-only pages
   - on color pages, keep **raw K**, not binary K

This gives the best of both:
- CMY stays close to APFill on color pages
- K-only text pages still get the slight boost needed to match APFill

### Expected behavior after the fix

For your test PDF:

- Pages like 8, 9, 10, 11 should keep CMY near the APFill Excel values instead of doubling/tripling
- K-only pages like 2, 5, 6, 7 should stay close to APFill, instead of falling back too low
- AVG C/M/Y/K should return close to the APFill summary row

### Code changes

#### `src/lib/inkAnalysis.ts`

Inside `analyzePdfColors`:

- keep two parallel calculations during the pixel loop:
  - **raw sums** for `cRaw`, `mRaw`, `yRaw`, `kRaw`
  - **binary K-only sum** for `kBinary`
- stop binarizing `C`, `M`, and `Y` entirely
- derive:
  - `cyanPct`, `magentaPct`, `yellowPct` from raw sums
  - `blackPct` from:
    - `kBinary` on K-only pages
    - `kRaw` on color pages
- keep `isColor`, `reason`, `maxCmy`, and channel fields based on the corrected hybrid output

### Implementation shape

```text
for each pixel:
  read raw c,m,y,k
  add raw c,m,y,k to weighted sums
  add binary-only k to separate K correction sum

after loop:
  raw CMY % = weighted sums
  isColor = any raw CMY % > threshold

  if isColor:
    final K = raw K %
  else:
    final K = binary-corrected K %
```

### Why this is the right correction

- The previous tweak was too broad: it treated every faint CMY edge pixel as solid ink
- Your earlier mismatch was specifically a **K-only text-page problem**
- So the correction should be **limited to K on K-only pages**, not applied to all CMYK everywhere

### Files touched

- `src/lib/inkAnalysis.ts`

### Validation to run after implementation

Re-check against the uploaded APFill Excel for `book.pdf`, especially:

- K-only pages: 2, 5, 6, 7
- color pages: 8, 9, 10, 11
- overall AVG row

Success criteria:
- CMY no longer inflated
- K-only pages remain close to APFill
- average row is back in line

