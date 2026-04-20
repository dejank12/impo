

## Plan: Show inter-production gaps in imposition results

Add a per-axis "gap between productions" readout to every imposition visualization, so the operator immediately knows how much breathing room exists between rows/columns on the sheet.

### The math (matches your example)

For a layout of `cols × rows` productions on a paper `W × H` with device margins `(mt, mb, ml, mr)` and cut-mark allowance `cm` per gap:

```text
usable_width  = W - ml - mr
usable_height = H - mt - mb

total_h_marks_space = cm * (cols - 1)   // cut marks live in gaps
total_v_marks_space = cm * (rows - 1)

free_h = usable_width  - cols * Wr - total_h_marks_space
free_v = usable_height - rows * Hr - total_v_marks_space

gap_h = cols > 1 ? free_h / (cols - 1) : free_h   // mm between columns
gap_v = rows > 1 ? free_v / (rows - 1) : free_v   // mm between rows
```

Your example sanity-check: HP Duplex, 700×500, 3×1 portrait, Hr (with bleed) = 206, long-side margin 4+4=8, no cut marks → `usable = 500 - 8 = 492`; wait — your example uses width 700 with 3 productions vertically, margin 2+4=6 long side, marks `2*3=6` → `700 - 6 - 6 = 688`; `688 - 3*206 = 70`; `70 / 2 = 35 mm` between productions. ✓

### Where it appears

**1. `SheetVisualization.tsx`** — add a small two-line readout below the existing "X×Y per sheet · waste %" caption:
```text
Gap between columns: 35.0 mm
Gap between rows: 12.5 mm
```
Only show the relevant axis when `cols > 1` or `rows > 1`; hide the line when there's only one production on that axis.

**2. `MixedSheetVisualization`** — same readout, computed per region of the mixed layout (portrait band + landscape band each get their own gap values). Falls back gracefully if not computable.

**3. PDF export (`pdfExport.ts`)** — append the gap values to the result block so the printed report carries the same info the operator sees on screen.

### Implementation details

- **No changes to `calculations.ts` types**; gaps are derived at render time from `result.cols`, `result.rows`, `result.paper`, `result.device`, `wr`, `hr`, and the `cutMarks` value already in scope.
- Add a tiny pure helper `calcInterGaps(result, wr, hr, cutMarks)` in `src/lib/calculations.ts` returning `{ gapH, gapV, freeH, freeV }` so both the React component and the PDF exporter use the same source of truth.
- Round display to **1 decimal mm**; keep raw value for export.
- Respect existing margin model — including Canon's dynamic short-side margins (the helper just reads whatever margins the result already used).

### Translations

Add to `src/lib/translations.ts` (EN + SR):
- `gapBetweenColumns` — "Gap between columns" / "Razmak između kolona"
- `gapBetweenRows` — "Gap between rows" / "Razmak između redova"
- `gapUnit` — "mm"

### Files touched

- `src/lib/calculations.ts` — add `calcInterGaps()` helper
- `src/components/SheetVisualization.tsx` — render gap readout under both `SheetVisualization` and `MixedSheetVisualization`
- `src/lib/pdfExport.ts` — include gaps in the imposition result block
- `src/lib/translations.ts` — 3 new keys × 2 languages

### Out of scope (ask if you want them)

- Visualizing the gap as a measured dimension line on the SVG (could clutter small thumbnails)
- A "minimum gap" warning when the gap drops below a threshold (e.g. < 5 mm = hard for the cutter)

