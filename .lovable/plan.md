

## Plan: Add optional mixed-orientation imposition calculation

### What it does
Adds a toggle checkbox "Try mixed orientations" that, when enabled, also calculates layouts where portrait and landscape pages share the same sheet — split by a single full-width or full-height guillotine cut. Only shown when the mixed result beats the best single-orientation result.

### New type — `src/lib/types.ts`

```ts
interface MixedImpositionResult {
  device: PrintDevice;
  paper: PaperSize;
  splitDirection: 'horizontal' | 'vertical';
  splitPosition: number; // mm from top or left
  zoneA: { cols: number; rows: number; orientation: 'portrait' | 'landscape' };
  zoneB: { cols: number; rows: number; orientation: 'portrait' | 'landscape' };
  totalPagesPerSheet: number;
  waste: number;
  printableWidth: number;
  printableHeight: number;
}
```

### New function — `src/lib/calculations.ts`

`calcMixedImposition(wr, hr, device, paper, cutMarks) → MixedImpositionResult | null`

Algorithm:
1. Compute printable area (same as existing)
2. **Horizontal splits**: for each number of portrait rows (1..max), compute portrait cols fitting full width, then in remaining height compute landscape rows/cols. Also try landscape-on-top + portrait-below.
3. **Vertical splits**: same logic but columns left/right
4. Pick the combination with most total pages (then least waste)
5. Return only if total > best single-orientation count from `calcImposition`

### UI toggle — `src/pages/Index.tsx`

- New state: `mixedOrientations: boolean` (default false)
- Checkbox near the cut marks input: "Try mixed orientations"
- When enabled + calculating: call `calcMixedImposition` for each device/paper combo, collect best mixed results for block and cover
- Pass mixed results to `ResultsSection`

### Display — `src/components/ResultsSection.tsx`

- Accept optional `mixedBlockResult` and `mixedCoverResult` props
- If present, show a card labeled "Mixed orientation" below the standard best result, with the visualization

### Visualization — `src/components/SheetVisualization.tsx`

- New variant or component `MixedSheetVisualization` accepting `MixedImpositionResult`
- Renders two colored zones (blue/green) with a dashed red line at the split
- Labels each zone with orientation and count

### SinglePaperCheck — `src/components/SinglePaperCheck.tsx`

- Accept `mixedOrientations` prop
- When enabled, also compute and display mixed result for the selected device/paper

### PDF Export — `src/lib/pdfExport.ts`

- Accept optional mixed results in `ExportData`
- Render mixed section after standard results with zone details

### Files to change
1. `src/lib/types.ts` — add `MixedImpositionResult`
2. `src/lib/calculations.ts` — add `calcMixedImposition`
3. `src/components/SheetVisualization.tsx` — add mixed rendering
4. `src/pages/Index.tsx` — toggle state, compute mixed results
5. `src/components/ResultsSection.tsx` — display mixed results
6. `src/components/SinglePaperCheck.tsx` — compute mixed for single check
7. `src/lib/pdfExport.ts` — include in export

