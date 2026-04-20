

## Plan: "Scale total ink coverage to a target sheet size"

### Math (confirmed correct)

Given:
- `S_pdf` = PDF page area (from imported PDF Wpdf × Hpdf, mm²)
- `S_new` = chosen target sheet area (mm²)
- `N` = productions per sheet
- `k = (N × S_pdf) / S_new` (must be ≤ 1)

`scaledTotal = avgTotal × k`

If `k > 1` → physically impossible, block and warn.

### UI (added inside the Average Ink Coverage block in `InkCoveragePage.tsx`, only in detailedMode)

Below the 5 channel cards:

1. Checkbox: **"Estimate coverage on a printing sheet"**
2. When checked, reveal a compact panel:
   - **Sheet size**: `Select` populated from papers compatible with the currently selected device(s) (reuse the same `isCompatible` filter logic), plus a `Custom…` option. Custom reveals two `NumberInput`s (W mm, H mm).
   - **Productions per sheet (N)**: `NumberInput`. Auto-prefilled with `floor(S_new / S_pdf)` as a hint; user can override. Recomputes the suggestion when sheet size changes (only if user hasn't manually edited — track with a small `userEditedN` flag; reset it when sheet changes).
   - **Result row**: a single big card matching the existing Total card style showing `scaledTotal %` with sub-label `"on {W}×{H} mm, {N} productions/sheet (fill {k×100}%)"`.
   - If `k > 1`: hide the result card, show a destructive `Alert` with text "N productions don't fit on this sheet (needs {needed} mm² > {S_new} mm²). Reduce N or pick a larger sheet."
   - If PDF dimensions unknown (no import / manual mode): show muted note "Import a PDF to enable scaling" and disable the inputs.

### Data sources

- PDF dims: already on `Index.tsx` state from the importer (`Wpdf`, `Hpdf` — pass them down as a new prop `pdfDimensions?: {w:number; h:number}` to `InkCoveragePage`).
- Papers + active device IDs: already passed to `PaperSelector`; pass the same `papers` and `selectedDeviceIds` (or pre-filtered list) into `InkCoveragePage`.

### Files touched

- `src/components/InkCoveragePage.tsx`
  - New local state: `scaleEnabled`, `targetPaperId | 'custom'`, `customW`, `customH`, `productionsN`, `userEditedN`.
  - New `useMemo` for `k` and `scaledTotal`.
  - Render the new panel inside the existing avg block (above the per-page table).
- `src/pages/Index.tsx`
  - Pass `pdfDimensions`, `papers`, `selectedDeviceIds` (or compatible-papers list) into `<InkCoveragePage>`.
- `src/lib/translations.ts` — EN + SR keys: `scaleToSheet`, `scaleToSheetDesc`, `targetSheetSize`, `customSize`, `productionsPerSheet`, `sheetFill`, `scaledTotalCoverage`, `doesNotFitWarning`, `importPdfFirst`.

### Out of scope

- Scaling C/M/Y/K individually (you chose Total only).
- Accounting for gutters, bleed, cut marks between productions on the new sheet (pure area ratio; UI labels it as estimate).
- Persisting scale settings between sessions.
- Adding scaled value to PDF/CSV export.

