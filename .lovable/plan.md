

## Plan: 4 improvements

### 1. Localize the PDF export

The PDF currently hardcodes English strings. Make `exportResultsPdf` language-aware:

- Add a `lang: Lang` (and a small `t(key)` helper or a passed-in `t` function) to `ExportData`.
- Replace every hardcoded label ("Imposition Calculation Report", "Input Parameters", "PDF Dimensions", "Bleed", "Best Block Imposition Result", "Gap between columns", binding labels, "With lamination", "Optimization tips", "Reducing bleed by 1mm", etc.) with translation keys.
- Pass `lang` from `ResultsSection` (which already uses `useLanguage`) into `exportResultsPdf`.
- For dynamic suggestion strings ("Reducing bleed by 1mm") — refactor `OptimizationSuggestion` to carry a structured `kind: 'bleed' | 'cutMarks' | 'both'` plus the delta, and let the renderer (UI + PDF) format the localized sentence. This kills the last English-only string.
- Add ~25 new translation keys (EN + SR) for PDF section titles, field labels, formula prefaces, and suggestion templates.

### 2. New binding: **Spiral (Spiralni povez)**

- Extend `BindingType` union with `'spiral'`.
- `calcRealDimensions` for spiral: same as perfect/free-bind → `Wr = Wpdf + 2·bleed`, `Hr = Hpdf + 2·bleed`.
- `calcCoverDimensions` for spiral: cover = block dimensions (`Wpdf + 2·bleed × Hpdf + 2·bleed`), like saddle-stitch.
- Add to `BindingSelector` with translations `spiral` / `spiralDesc` ("Plastic/metal spiral binding") and short label `spiralShort`.
- Add binding label & cover-formula branch in `pdfExport.ts`.
- **Spiral diameter recommendation**: shown in the on-screen results block (under "Real cover") and in the PDF report:
  - `recommendedSpiralDiameter = blockThickness + spiralAddition` (default `spiralAddition = 4 mm`, range 3–5).
  - Where `blockThickness = (pages / 2) · paperThickness` (same formula as spine).

### 3. CoverLab-style **cover settings** popover (cog icon)

Add a settings cog button next to the "Cover calculation" step header. Clicking it opens a popover (using existing `popover.tsx`) with binding-specific tunable values that currently live as constants inside `calcCoverDimensions`:

| Binding | Editable settings (with current defaults) |
|---|---|
| perfect | spine extra (`+1 mm`) |
| perfect-sawing | spine multiplier (`1.15×`), spine extra (`+1 mm`) |
| hardcover | edge inset (`-4 mm`), wrap (`+10 mm`), spine multiplier (`1.15×`), foot extra (`+4 mm`), board margin (`20 mm`), height extra (`+6 mm`) |
| saddle-stitch | (none) |
| free-bind | (none) |
| spiral | spiral addition (`+4 mm`, range 3–5) |

Implementation:
- New `CoverSettings` type held in `Index.tsx` state, persisted in `localStorage` so user's tweaks survive reloads.
- Refactor `calcCoverDimensions(pdf, bleed, binding, spineThickness, settings?)` to read from the settings object (falling back to current hardcoded defaults if not provided).
- `CoverSection` accepts a `settings` + `onSettingsChange` prop and renders a cog button that opens the popover.
- The popover renders only the fields relevant to the currently selected binding. A "Reset to defaults" button restores the original constants.
- Pass `settings` through to `calcCoverDimensions` everywhere it's called (`Index.tsx`, `pdfExport.ts`, `SinglePaperCheck.tsx` if used).
- Cover formula description in the PDF uses the user's overridden values.

### 4. Surface the bleed/cut-mark optimization for **all** results, not just the current best

Today `calcOptimizationSuggestions` only suggests a tweak if it would *exceed the current best* layout. So when the current best is already good but a small tweak would unlock a *strictly better* layout that the search missed at higher params (your 205×285 / 750×530 case), the suggestion gets gated out by a too-conservative threshold.

Fix:
- Lower the gating threshold from `waste < currentBest.waste - 1` to `waste < currentBest.waste - 0.1` AND also flag `pagesPerSheet === currentBest.totalPagesPerSheet && waste < currentBest.waste` (any waste improvement).
- Expand the tweak grid: try `bleed -1, -2, -3 mm` and `cutMarks -1, -2, -3 mm` (down to 0) and all combinations. Deduplicate suggestions by resulting (pages, waste, bleed, cutMarks) tuple, keep top 3 by improvement.
- Also evaluate suggestions against all device/paper combos *including the current best's paper* — currently the search aggregates across all papers, which is correct, but we'll surface the resulting paper/device in each suggestion ("→ 12 per sheet on Konica 750×530, waste 8.2%") so the operator sees *where* the improvement is.
- Add `paperName` and `deviceName` fields to `OptimizationSuggestion` and update the UI + PDF rendering. Translate the new template via the structured-suggestion approach from change #1.

### Files touched

- `src/lib/types.ts` — add `'spiral'` to `BindingType`; add `CoverSettings` type
- `src/lib/calculations.ts` — spiral branches in `calcRealDimensions` / `calcCoverDimensions`; settings parameter; expanded suggestion grid; structured suggestion fields
- `src/lib/translations.ts` — ~30 new EN + SR keys (PDF labels, spiral binding, cover settings fields, suggestion templates, spiral diameter)
- `src/components/BindingSelector.tsx` — add spiral option
- `src/components/CoverSection.tsx` — cog button + popover with binding-specific settings, spiral diameter input/display
- `src/pages/Index.tsx` — `coverSettings` state with `localStorage` persistence; pass to calcs and exports; spiral diameter readout
- `src/lib/pdfExport.ts` — `lang` param + full localization, spiral binding cover formula, cover-settings-aware formulas, structured suggestion rendering, spiral diameter line
- `src/components/ResultsSection.tsx` — pass `lang` and `coverSettings` to PDF export; render structured suggestion text via `t()`
- `src/components/SinglePaperCheck.tsx` — pass `coverSettings` if it computes covers

### Out of scope (ask if you want them)

- Auto-applying a suggestion to the actual calculation with one click
- Per-job (not global) cover-settings persistence
- A history/undo of cover-settings tweaks

