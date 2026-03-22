

## Fix: Perfect binding + sawing height formula

**Current (wrong):**
- `Wr = 2 × Wpdf + 2 × bleed` ✓
- `Hr = 2 × Hpdf + 2 × bleed` ✗

**Correct:**
- `Wr = 2 × Wpdf + 2 × bleed` ✓
- `Hr = Hpdf + 2 × bleed` ✓

### Change
**File:** `src/lib/calculations.ts` — In `calcRealDimensions`, change the `perfect-sawing` case to return `hr: h + 2 * bleed` instead of `hr: 2 * h + 2 * bleed`.

