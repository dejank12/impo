## Plan: Add visuals to PDF export for Mixed Rotation and Single Paper Check

### Current state in `src/lib/pdfExport.ts`
- **Best Block / Best Cover**: include a small sheet visualization (gray sheet + blue grid of pages) inside `drawResult()`.
- **Mixed Block / Mixed Cover** (`drawMixed`): only labels, no visual.
- **Single Paper Check**: only labels, no visual.

### Goal
Render the same style of mini sheet diagram for the two sections that are missing it, mirroring what `SheetVisualization` / `MixedSheetVisualization` show on screen.

### Changes (single file: `src/lib/pdfExport.ts`)

1. **Extract the existing visualization code** in `drawResult` into a small helper `drawSheetViz(result, wr, hr)` that draws:
   - gray sheet rectangle scaled to fit ~80×50 mm area
   - centered grid of `cols × rows` blue page rectangles
   - (returns the height consumed so layout flow continues correctly)

2. **Add a parallel helper `drawMixedSheetViz(mixed, wr, hr)`**:
   - gray sheet rectangle (same scaling)
   - Zone A pages in primary blue, Zone B pages in green (same color scheme as on-screen `MixedSheetVisualization`)
   - dashed red guillotine line at `splitPosition` (horizontal or vertical)
   - centering math identical to the on-screen component (zoneA/zoneB grid centered within their respective sub-area)

3. **Call `drawMixedSheetViz` inside `drawMixed()`** after the labels, with proper `checkPage(55)` and spacing — using `data.wrBlock/hrBlock` for the block mixed result and `data.wrCover/hrCover` for the cover mixed result (same wr/hr resolution already done for gaps).

4. **Single Paper Check section**: after the existing Block/Cover label blocks, call `drawSheetViz` for `singleCheckBlock` (using `wrBlock/hrBlock`) and for `singleCheckCover` (using `wrCover/hrCover`) when present. Also add the gap rows already shown for best results (`calcInterGaps` → gapH/gapV labels) so the data matches the on-screen Single Paper Check card.

### Out of scope
- No changes to on-screen UI, calculations, or translations.
- No new export options — visuals are added unconditionally whenever the corresponding section is already being printed.

### Acceptance check
- Run a job that produces both a mixed result and a single-paper-check result, export PDF: each of those four possible blocks (mixed block, mixed cover, single block, single cover) shows a small sheet diagram matching the on-screen visualization, plus the same numeric data.
- Pages flow correctly (no overlap with following sections) thanks to `checkPage` before each viz.
