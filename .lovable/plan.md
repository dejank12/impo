# APFill rundown: copy buttons + APFill-only analyze

Two changes on the Color Whisperer tab.

## 1. Copyable page-range lists

In the APFill rundown card, each of the three page lists (Color / K-only / Borderline) gets:

- Title row: `Color (42)` label + small `Copy` icon-button on the right.
- Click → `navigator.clipboard.writeText(formatNumberRanges(pages))` copies the canonical Pitstop-friendly form `2,4,6,8-10,…`. Icon flips to a check for ~1.5s (per-list `copied` state).
- Below the title: existing monospace chips for visual scanning + `Show all / Show less` toggle (unchanged).

New translations: `apfillCopyList`, `apfillCopied`.

## 2. APFill-only analyze mode (skip PDF)

When an APFill `.xls` is loaded, Analyze should work **without** a PDF, using page count + physical dimensions from the `.xls` (`Width`/`Height` px, `Resolution` dpi → mm).

### Behaviour

- **Analyze button** becomes enabled as soon as APFill is loaded (no PDF needed). Label stays `apfillApplyValues`.
- **`handleAnalyze` APFill-only branch**:
  - `pageCount = max(page)` from APFill rows.
  - `pageSizeMm` derived from `dims` map (px / dpi * 25.4).
  - Builds full `PageColorResult[]` from the `.xls` (already implemented).
  - Feeds existing `composeSheets` + results pipeline with `source: 'apfill-xls'`. No `analyzePdfColors` call, no `File` required.
- **Mixed page sizes** → **block + warn**:
  - Group dims by rounded mm size, count pages per group.
  - If >1 distinct size: show a warning panel listing each size with page count (e.g. `176.0 × 250.0 mm — 98 pages`, `210.0 × 297.0 mm — 2 pages`) and a `Select size to use` dropdown (defaults to the dominant size).
  - Analyze button is disabled until the user confirms a size; the chosen size is then used for sheet composition. Pages not matching the chosen size are still analyzed for ink, but flagged in the results header as `Off-size pages: 51, 99`.
- **PDF-dependent features become conditional on PDF presence**:
  - Per-sheet PDF preview thumbnails → hidden with notice `apfillNeedsPdfForPreview`.
  - PDF splitting / Fiery insertion PDFs → button disabled with notice `apfillNeedsPdfForSplit`.
  - CSV/PDF reports, sheet aggregation, color/K-only sheet lists, ink totals → all work (only need `PageColorResult[]` + composed sheets).
- **Source indicator** in the results header: `APFill .xls only` vs `APFill .xls + PDF`. Uploading a PDF later layers rendering/splitting on top without re-analyzing.

### New translations

`apfillOnlyMode`, `apfillNeedsPdfForPreview`, `apfillNeedsPdfForSplit`, `apfillMixedSizesTitle`, `apfillMixedSizesHint`, `apfillSelectSize`, `apfillOffSizePages`.

## Files touched

- `src/components/InkCoveragePage.tsx` — copy buttons, mixed-size warn/select UI, APFill-only analyze branch, conditional PDF-only UI, source indicator.
- `src/lib/translations.ts` — new strings above.

## Out of scope

`composeSheets` internals, PDF splitting code, exports, other tabs. PDF rendering/splitting stays as-is, just gated behind "PDF present".
