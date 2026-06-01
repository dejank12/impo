## Replace "Show more/less" with HP Indigo coverage estimator

The "Show more / Show less" toggle at the bottom of the APFill rundown card (`src/components/InkCoveragePage.tsx`, lines ~1434–1444) is removed — chip lists always render in full.

In its place: a new "HP Indigo coverage on 750 × 530 mm" tile that scales the APFill average coverages by the proportion of the press sheet actually covered by the source pages.

### 1. Compute pages-per-sheet on 750 × 530

Helper inside the component (pure, no new deps):

```ts
const HP_SHEET_W = 750;
const HP_SHEET_H = 530;

function fitOnHpSheet(pw: number, ph: number) {
  // Try page portrait and page landscape against the 750x530 sheet.
  const a = Math.floor(HP_SHEET_W / pw) * Math.floor(HP_SHEET_H / ph);
  const b = Math.floor(HP_SHEET_W / ph) * Math.floor(HP_SHEET_H / pw);
  const n = Math.max(a, b, 0);
  const orient = b > a ? 'landscape' : 'portrait';
  return { n, orient };
}
```

Run it on `rundown.pageSize.wMm / hMm` (already snapped). Recommended `n` = `fitOnHpSheet(...).n`. If `pageSize` is missing or `n === 0`, the tile shows a friendly "Page too large for 750 × 530 mm" notice with the manual stepper still available (min 1).

### 2. Proportional coverage formula

```
areaPages  = n * pageW * pageH
areaSheet  = 750 * 530
ratio      = areaPages / areaSheet      // 0..1, capped at 1
hpAvgC     = rundown.avgC * ratio
hpAvgM     = rundown.avgM * ratio
hpAvgY     = rundown.avgY * ratio
hpAvgK     = rundown.avgK * ratio
hpAvgTotal = rundown.avgTotal * ratio
```

Example: 460 × 640 mm source → n = 1 (landscape on sheet), ratio = 294 400 / 397 500 ≈ 0.741 → coverages multiplied by 0.741.

### 3. UI — new tile (replaces the show-more/less block)

Added directly under the existing Page-size row:

```text
HP Indigo coverage · sheet 750 × 530 mm
[ − ] [ 1 ] [ + ]  pages / sheet      auto: 1 (landscape)   sheet usage 74.1%
  C 12.3   M  8.1   Y  4.2   K 22.0   Σ 46.6
```

- Stepper for `pagesPerSheet` (number input + −/+ buttons), min 1, max = `max(auto, 8)`. Defaults to auto; changing it sets a `userOverride` flag and shows a small "reset to auto" link.
- "auto: N (orient)" badge stays visible so user sees what the app recommends.
- Coverage tiles reuse the existing `CovTile` styling for visual continuity (cyan / magenta / yellow / black / total).
- When `userOverride` is on, ratio uses the user's N instead of auto.
- Wrapped in a `rounded-md border bg-background/60` block tinted like the existing emerald card.

### 4. Translation keys

Add to `src/lib/translations.ts` (en + sr):

- `apfillHpTitle` — "HP Indigo coverage"
- `apfillHpSheet` — "Sheet 750 × 530 mm"
- `apfillHpPagesPerSheet` — "Pages per sheet"
- `apfillHpAuto` — "auto"
- `apfillHpReset` — "reset to auto"
- `apfillHpUsage` — "sheet usage"
- `apfillHpTooLarge` — "Page too large for 750 × 530 mm sheet"

Remove `apfillShowAll` and `apfillShowLess` usage (keys themselves can stay in translations.ts to avoid churn elsewhere; they're no longer referenced).

### 5. Drop the show-more/less mechanism

- Delete the `{showToggle && …}` block at lines ~1434–1444.
- Stop slicing chip lists: in `renderChips`, always render full `ranges`.
- Remove the now-unused `showAll`, `onToggleShowAll`, `CHIP_CAP`, and `showToggle` from the rundown component props / state (keep the parent state cleanup minimal — only remove what becomes dead).

### Out of scope

- APFill parser, page-size detection, snap-mm helper, and existing color/K-only/borderline classification are unchanged.
- No PDF/CSV export changes — this is a display-only addition.
- No new dependencies.
