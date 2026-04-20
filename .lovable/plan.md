

## Plan: Optimization tips inside "Check specific paper"

Show the same `SuggestionsList`-style tips inside `SinglePaperCheck` so when the operator picks a specific device/paper combo and sees a suboptimal result, the app proposes bleed/cut-mark reductions that would unlock more pages-per-sheet *on that exact paper* (or flag a better alternative).

### Behavior

When a device + paper is selected in the Single Paper Check expander:
- Compute suggestions **scoped to the selected paper only** (so the tip says "on the paper you just picked", not "switch to another paper").
- Render below the block visualization (and optionally below cover) using the existing `SuggestionsList` look — light primary-tinted box with the lightbulb icon.
- If no improvement is possible, render nothing (silent).
- Same gating logic as the main results: more pages OR same pages with less waste.

### Implementation

1. **`calcOptimizationSuggestions`** in `src/lib/calculations.ts` — already accepts a `paperSizes` array. We'll just pass a single-element array `[selectedPaper]` and a single-device array `[selectedDevice]`. No signature change needed.

2. **`SinglePaperCheck.tsx`**:
   - Accept new props: `pdfInfo: PdfInfo`, `bleed: number`, `binding: BindingType`, `lamination: number`, `coverEnabled: boolean` (already there), `coverSettings?: CoverSettings` (for cover suggestion dim calc).
   - Compute `blockSuggestions` and `coverSuggestions` via `useMemo`, calling `calcOptimizationSuggestions` with the single selected device/paper.
   - Reuse the existing `SuggestionsList` component — extract it from `ResultsSection.tsx` into its own file `src/components/SuggestionsList.tsx` so both screens share it.

3. **`ResultsSection.tsx`** — replace inline `SuggestionsList` with the import from the new shared file. No behavioral change.

4. **`Index.tsx`** — pass the new props (`pdfInfo`, `bleed`, `binding`, `lamination`, `coverSettings`) into `<SinglePaperCheck>`.

### Files touched

- `src/components/SuggestionsList.tsx` — **new**, extracted shared component
- `src/components/SinglePaperCheck.tsx` — compute + render suggestions for selected paper
- `src/components/ResultsSection.tsx` — import shared `SuggestionsList`
- `src/pages/Index.tsx` — pass extra props to `<SinglePaperCheck>`

### Out of scope

- A one-click "Apply this suggestion" button (still pending from earlier follow-ups)
- Cross-paper alternatives inside the Single Paper Check (would defeat the "this specific paper" intent)

