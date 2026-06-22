## Goal

Make the mixed-orientation preview in suggestion cards match physical reality (like the reference mockup) instead of the abstract "two zones centered around a dashed line" rendering it has today.

## What changes (visual)

For `MixedSheetVisualization` in `src/components/SheetVisualization.tsx`:

1. Draw the sheet in true proportions (already does) and add a visible **margin band** on all four edges sized by the device's real margins:
   - short-side margins (left/right when sheet is landscape) = `getEffectiveShortMargin(device, sw)`
   - long-side margins (top/bottom) = `getLongAxisMargin(device) / 2` on each edge
   - Shown as a hatched/lighter band so the user can see the printable area.
   - Margin values labelled in mm in the corners (e.g. `11mm`, like the mockup).

2. Place pages against the printable area instead of centering each zone:
   - Zone A is pushed against its outer margin edge; Zone B is pushed against the opposite outer margin edge.
   - Within a zone, pages are separated by the device's real gutter (currently they're flush).
   - All slack collapses into a single visible gap at the guillotine cut — that gap matches the real leftover (e.g. 6mm for 205×297 on 750×530 HP Indigo).

3. Draw the guillotine cut as a thin solid line at the actual cut position (between the two zones, not down the middle of the slack). Keep it red so it stays recognizable.

4. Optionally label the slack gap in mm next to the cut line (e.g. `6mm`) so the user immediately sees how much room is left.

5. Page rectangles keep the current Zone A blue / Zone B green colors and the rounded look.

## What does NOT change

- Calculation logic (`calcMixedImposition`, `calcMixedInterGaps`) is untouched — the imposition result is already correct; only the drawing is being fixed.
- The non-mixed `SheetVisualization` is left alone for this pass (user complaint is specifically about the mixed card).
- Suggestion list, results table, and tip text are untouched.

## Files

- `src/components/SheetVisualization.tsx` — rewrite the SVG section of `MixedSheetVisualization` (lines ~121–206) to compute and render margin band, edge-anchored zones, real gutters, true cut position, and corner/slack labels.
- `src/lib/translations.ts` — add one short label key if we end up showing "slack" in the SVG (e.g. `slackAtCut`). EN + SR.

No changes to types, calculations, or other components.
