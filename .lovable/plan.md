

## Investigation

The user reports: for 205×285 open-bind on (presumably) 750×530, the current best layout fits N pages in single-orientation, but reducing bleed or cut-marks by 1 mm would unlock a **mixed-orientation** layout with 5 productions per sheet — and the optimization tips don't surface this.

Looking at `calcOptimizationSuggestions` (per memory + earlier work), it currently only evaluates single-orientation `calcImposition` results when probing reduced bleed/cut-marks. It never tries `calcMixedImposition` in the probe loop, so any improvement that only materializes in mixed mode is invisible.

## Plan: Include mixed-orientation in optimization probing

### Change

In `src/lib/calculations.ts` → `calcOptimizationSuggestions`:

1. For each `(device, paper, bleed', cutMarks')` probe combination, compute **both**:
   - `calcImposition(...)` → take its best single-orientation result
   - `calcMixedImposition(...)` → returns a mixed layout (or null)
2. Pick whichever yields more `totalPagesPerSheet` (tiebreak: lower waste) as the candidate for that probe.
3. Compare candidate against `currentBest` using existing gating (more pages, OR same pages with ≥0.1% less waste).
4. Add a new field to `OptimizationSuggestion`: `layout: 'single' | 'mixed'` so the UI can label mixed-only wins.
5. The candidate-dimension callback already handles bleed; mixed uses the same `Wr/Hr`, no extra plumbing.

### UI: surface "mixed" tag

In `src/components/SuggestionsList.tsx`, when `s.layout === 'mixed'`, append a small `(mixed orientation)` suffix to the formatted line so the operator knows the gain requires enabling mixed mode.

Add 1 translation key: `sugMixedSuffix` → "(mixed orientation)" / "(mešana orijentacija)".

### Gating consideration

Mixed-orientation is an opt-in mode (per `mem://logic/mixed-orientation-imposition`). Suggestions should appear regardless of whether the user currently has mixed enabled — the suffix tells them to turn it on. This matches the spirit of "tips you might miss".

### Files touched

- `src/lib/calculations.ts` — probe `calcMixedImposition` alongside `calcImposition`; add `layout` field to `OptimizationSuggestion`
- `src/components/SuggestionsList.tsx` — render mixed suffix when applicable
- `src/lib/translations.ts` — 1 key × 2 languages
- `src/lib/pdfExport.ts` — include the mixed suffix in PDF suggestion lines

### Out of scope

- Auto-enabling mixed mode when applying the suggestion (still no apply button)
- Suggesting the *opposite* (turning mixed off when single is better) — current best already reflects user's chosen mode

