

## Fix: Saddle Stitch real block width formula

**File:** `src/lib/calculations.ts` — `calcRealDimensions` function

**Current:** `wr: 2 * w` → **Correct:** `wr: 2 * w + 2 * bleed`

This makes saddle stitch consistent: `Wr = 2 × Wpdf + 2 × bleed`, `Hr = Hpdf + 2 × bleed`.

