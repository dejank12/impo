## Split optimization recommendations: digital vs offset

Right now `calcOptimizationSuggestions` is one-size-fits-all and happily proposes:
- 2×5 (10-up) results
- mixed-orientation layouts

Both are invalid for offset (folded signatures need `cols×rows` that fold cleanly — effectively power-of-2 per axis — and mixed orientation can't be folded at all). They are fine for digital.

### Change

In `src/lib/calculations.ts`, branch `calcOptimizationSuggestions` by `device.kind`:

1. **Determine job type** from `currentBest.device.kind` (default `'digital'`).
2. **Digital path** — unchanged: single + mixed candidates, any `cols×rows`.
3. **Offset path**:
   - **Skip mixed-orientation entirely** — never push a `'mixed'` candidate.
   - **Filter `calcImposition` results** to only those where both `cols` and `rows` are powers of 2 (`isPow2(n) = n>0 && (n & (n-1)) === 0`). This is the same constraint already used by `suggestNextPow2` and matches the folding rule.
   - Only suggest if the filtered best beats `currentBest` on pages-per-sheet, or ties with less waste.
   - Same probe loop over `bAdj`/`cAdj` reductions, same dedupe, same top-3 cap.

### Wiring

No call-site changes needed in `src/pages/Index.tsx` — the function picks the branch from `currentBest.device.kind`. Suggestions for offset devices will simply stop proposing 2×5 or mixed layouts.

`SuggestionsList.tsx` / translations unchanged: offset suggestions just won't carry the `mixed` suffix.

### Edge cases

- If user has mixed digital + offset devices and the global best is digital, digital branch runs (current behavior is fine — user picked digital).
- Cover suggestions follow the same rule (cover is also offset-folded when binding requires it).
- Power-of-2 helper already exists locally inside `suggestNextPow2`; extract to a small `isPow2` util at top of file and reuse.

### Files touched

- `src/lib/calculations.ts` — branch logic + `isPow2` helper extraction.

No UI, no translation, no type changes.
