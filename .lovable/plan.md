
# Polish the APFill Rundown card

Make the instant rundown that appears after an APFill `.xls` is loaded clearer and more informative — better list typography, per-channel averages, average total coverage, and the page size from the `.xls` shown in mm.

## 1. Parser — capture more columns

`src/lib/apfillImport.ts`

The APFill "Results" sheet header is:
`Page | C | M | Y | K | S1..S8 | Resolution | Width | Height`

- Extend `parseApfillXls` to also read `Resolution` (DPI), `Width` (px), `Height` (px) per page when present.
- Return a richer shape: keep the existing `CmykOverride` map for back-compat (so `composeSheets` and the analyze path don't change), and additionally return `dimsByPage: Map<number, { wPx, hPx, dpi }>`.
- Type change: `parseApfillXls` returns `{ cmyk: CmykOverride; dims: Map<number, {wPx:number; hPx:number; dpi:number}> }`. Update the single call site in `InkCoveragePage.tsx` and store `apfillDims` in a new state.

## 2. Rundown maths

`src/components/InkCoveragePage.tsx` — extend the `apfillRundown` memo:

- Per-channel averages across **all** APFill pages: `avgC`, `avgM`, `avgY`, `avgK` (mean of each channel %).
- Average total ink coverage: mean of `(C+M+Y+K)` per page.
- Average page dimensions in mm using `wPx / dpi * 25.4`. If all pages share the same dims, show a single value (e.g. `176 × 250 mm @ 300 dpi`); otherwise show the most common size plus a small "mixed" note. Round to 1 decimal.
- Keep the existing `colorPages`, `kOnlyPages`, `borderlinePages` arrays.

## 3. UI polish

Rework the rundown card so it reads cleanly at a glance:

- **Header strip** — title + filename + Clear button on the right (existing). Keep `apfillRundownNote` as muted text below.
- **Stats row** — 4 small tiles using `bg-card`/`border` with label + big number:
  `Color pages`, `K-only pages`, `Borderline`, `Total`.
- **Coverage tiles** — second row of 5 small tiles, color-coded swatch + label + value:
  - Cyan dot · `Avg C` · `x.xx %`
  - Magenta dot · `Avg M` · `x.xx %`
  - Yellow dot · `Avg Y` · `x.xx %`
  - Black dot · `Avg K` · `x.xx %`
  - Muted · `Avg total` · `x.xx %`
  Swatches use literal CMYK reference colors (`bg-cyan-400`, `bg-fuchsia-500`, `bg-yellow-300`, `bg-neutral-900`).
- **Page size line** — `Page size: 176.0 × 250.0 mm  ·  300 dpi` (or `Mixed sizes — most common: …` when not uniform). Hidden if dims unavailable.
- **Page lists** — keep the three rows (Color / K-only / Borderline) but:
  - Render ranges as monospace chips (`font-mono text-xs px-1.5 py-0.5 rounded bg-muted`) split on commas, instead of one long wrapping string. Much easier to scan.
  - Show the count next to each label, e.g. `Color (42)`.
  - Cap each list at ~80 chips with a `Show all` toggle (local `useState`) — long books otherwise blow the card out.

No behavioural change to analyze / compose / split / exports.

## 4. Translations

`src/lib/translations.ts` — add sr+en strings:
`apfillAvgC`, `apfillAvgM`, `apfillAvgY`, `apfillAvgK`, `apfillAvgTotal`, `apfillPageSize`, `apfillPageSizeMixed`, `apfillDpi`, `apfillShowAll`, `apfillShowLess`.

## Files touched

- `src/lib/apfillImport.ts` — return `{ cmyk, dims }` with per-page Resolution/Width/Height.
- `src/components/InkCoveragePage.tsx` — new `apfillDims` state, extended `apfillRundown` memo (averages + size), restyled rundown card, chip list with show-all toggle.
- `src/lib/translations.ts` — new strings.

## Out of scope

`analyzePdfColors`, `composeSheets`, sheet aggregation, PDF splitting, exports, other tabs.
