

## Plan: Add "Pairs as printed" table for sheet-imposing bindings

### What changes

When the user picks **saddle-stitch**, **perfect-sawing**, or **hardcover**, the Detailed-mode results in `InkCoveragePage.tsx` get a **second table below the per-page table** that shows pages grouped as they will actually hit the press — i.e. as imposed sheet sides (pairs for saddle/sawing).

For **perfect**, **free-bind** (and anything else without sheet imposition), only the existing per-page table is shown — no change.

### Why pairs (not full 4-up sheets)

A duplex sheet has two sides, each side carries 2 PDF pages. If **either page on a side is color**, that side requires color → that's the unit the press operator cares about. So we show one row per **side** (2 PDF page numbers), not per full sheet (4 pages).

For each binding:
- **saddle-stitch** sheet of 4 PDF pages `[p1, p2, p3, p4]` → side A `[p1, p4]`, side B `[p2, p3]`
- **perfect-sawing / hardcover** signature of size N → same imposition, applied per signature using the existing `signatureSetSizes` already passed into `composeSheets`

We already have `composeSheets()` in `src/lib/inkAnalysis.ts` returning `SheetColorResult[]` with `pages: number[]` (4 entries for these bindings). We extend the composition (or derive in the component) to also expose the two **sides** per sheet:
- side 1 = outer pair (lowest + highest page numbers of the sheet)
- side 2 = inner pair (the two middle page numbers)

### UI

New table below the existing per-page detailed table, only rendered when binding ∈ { saddle-stitch, perfect-sawing, hardcover }:

```text
Sheet  Side  Pages    C%   M%   Y%   K%   Result
1      Front 16, 1   0.2  0.0  0.0  3.1  Color
1      Back  14, 3   0.0  0.0  0.0  2.8  K-only
2      Front 12, 5   ...
...
```

- "Result" = Color if either page on that side is `isColor`, else K-only.
- Per-channel % = max of the two pages on that side (or sum/avg — see open question below).
- Header row groups by sheet number (reuse `pageNumber → result` map).
- Title above table: "Pages as printed (sides)" + small helper "Each row = one duplex side. Color on either page makes the whole side color."

### Files touched

- `src/lib/inkAnalysis.ts` — add helper `composeSides(pageResults, binding, signatureSetSizes)` returning `{ sheetNumber, side: 'front'|'back', pages: [number, number], isColor, cyan, magenta, yellow, black }[]` for the three sheet-imposed bindings; returns `[]` otherwise. Reuses existing pairing logic from `composeSaddleStitch` / `composeSawing`.
- `src/components/InkCoveragePage.tsx` — compute sides via the new helper when `detailedMode && binding ∈ {saddle-stitch, perfect-sawing, hardcover}`, render second table below the per-page table.
- `src/lib/translations.ts` — 3 keys × EN/SR: `pagesAsPrinted`, `pagesAsPrintedDesc`, `side` (+ reuse existing `front`/`back` if present, otherwise add).

### Open question (one)

For the per-channel % shown on a side row, do you want:
- **(a) Max** of the two pages (matches "if one is color, side is color" logic — cleaner), or
- **(b) Average** of the two pages (truer to ink usage)?

I'll default to **(a) Max** unless you say otherwise — it lines up with the Color/K-only verdict in the same row.

### Out of scope

- Including the new sides table in the PDF/CSV export (separate request)
- Showing sides for perfect/free-bind/spiral
- Collapsing front+back into one row per sheet

