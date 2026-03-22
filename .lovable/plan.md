

## Fix: Hardcover and Saddle Stitch height formulas

**File:** `src/lib/calculations.ts` — `calcRealDimensions` function

**Hardcover:**
- Current: `hr: 2 * h + 2 * bleed` ✗
- Correct: `hr: h + 2 * bleed` ✓

**Saddle Stitch:**
- Current: `hr: 2 * h` ✗
- Correct: `hr: h + 2 * bleed` ✓

Width formulas remain unchanged.

