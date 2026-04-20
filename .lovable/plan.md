

## Plan: Fix sawing sheet ordering — innermost first (per signature)

### Confirmed grouping (set of 16)

```text
Physical sheet 1: pages [7, 8, 9, 10]   (Front 10-7, Back 9-8)
Physical sheet 2: pages [5, 6, 11, 12]  (Front 12-5, Back 11-6)
Physical sheet 3: pages [3, 4, 13, 14]  (Front 14-3, Back 13-4)
Physical sheet 4: pages [1, 2, 15, 16]  (Front 16-1, Back 15-2)
```

So per signature, sheets go **innermost → outermost** (opposite of saddle-stitch).

### Current behavior (wrong)

`composeSawing` in `src/lib/inkAnalysis.ts` iterates `i = 0 → sigSize/4 - 1` outermost-first, producing:
- Sheet 1: [1,2,15,16]
- Sheet 2: [3,4,13,14]
- Sheet 3: [5,6,11,12]
- Sheet 4: [7,8,9,10]

### The fix (one function, one loop direction)

In `src/lib/inkAnalysis.ts` → `composeSawing`, reverse the per-signature loop so `i` runs from `sigSize/4 - 1` down to `0`. The 4-page math stays identical; only the emission order flips.

Result: sheet 1 of each signature is the innermost group, sheet `sigSize/4` is the outermost. The "Pages as printed (sides)" table picks up the new order automatically via `composeSides` (Front = outer pair = e.g. [7,10], Back = inner pair = [8,9]).

### Unchanged

- Saddle-stitch ordering (genuinely outermost-first / cover first).
- Per-page table.
- `composeSides` Front/Back logic.
- PDF split / export ordering (flag separately if you want it updated too).

### Files touched

- `src/lib/inkAnalysis.ts` — flip loop direction in `composeSawing` only.

