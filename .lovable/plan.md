

## Plan: Fix gap formula — outer cut marks only on the two outside edges

### Your formula (correct interpretation)
Cut marks sit on the **outside** of the imposition block (one allowance per outer edge), not between pages. So we subtract `2·cutMarks` from the usable space — period. The remaining free space is divided by `(rows − 1)` (the actual number of inter-page gaps).

```text
usableH = longSide  − 2·device.longSideMargin
usableW = shortSide − 2·effectiveShortMargin(device)

freeV = usableH − rows·pageH − 2·cutMarks
freeH = usableW − cols·pageW − 2·cutMarks

gapV = (rows > 1) ? freeV / (rows − 1) : freeV
gapH = (cols > 1) ? freeH / (cols − 1) : freeH
```

### Verification with your examples
Sheet long side = 640, machine longSideMargin = 3, cutMarks = 3:

**Example 1** — 2 rows × 276:
```
640 − 2·276 − 2·3 − 2·3 = 640 − 552 − 6 − 6 = 76
gapV = 76 / 1 = 76 mm  ✓
```

**Example 2** — 3 rows × 200:
```
640 − 3·200 − 2·3 − 2·3 = 640 − 600 − 6 − 6 = 28
gapV = 28 / 2 = 14 mm  ✓
```

### Difference vs. today
Today's `calcInterGaps()` uses `cutMarks · (rows − 1)` (between pages). Corrected version uses `2·cutMarks` (outer edges only). Same change mirrored on the horizontal axis.

### Files touched
- **`src/lib/calculations.ts`**
  - `calcInterGaps()` — replace `cutMarks·(rows−1)` with `2·cutMarks`, same for cols.
  - `calcMixedInterGaps()` — apply `2·cutMarks` to each zone's outer edges. The guillotine split line is shared between zones; treat each zone as bounded by sheet edges on the outside and the cut line on the split side (no extra cut-mark allowance on the split side — the guillotine cut itself separates them).
  - `calcImposition()` / `calcMixedImposition()` — update the **fitting check** to use the same `2·cutMarks` allowance so layouts that don't actually fit get rejected.

### No UI changes
`cutMarks` input already exists. `SheetVisualization.tsx` continues to read `gapH` / `gapV` and render unchanged.

### Acceptance check
1. cutMarks = 3, 2 rows × 276, longSideMargin = 3 → `gapV = 76 mm`
2. cutMarks = 3, 3 rows × 200, longSideMargin = 3 → `gapV = 14 mm`
3. cutMarks = 0 → identical to today's behavior (since `2·0 = 0` and old `(rows−1)·0 = 0`).
4. Layouts that previously squeezed in by ignoring outer cut-mark space and now don't fit are correctly excluded from results.

