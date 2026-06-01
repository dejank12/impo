# APFill-only mode in Color Whisperer

When an APFill `.xls` is imported, the app should (a) trust it 100%, (b) skip the built-in CMYK render for any page APFill covers, and (c) give the user an **instant rundown straight from the .xls — no PDF required**. The PDF only needs to be loaded later to do sheet-level imposition, splitting, and per-page rendering.

## 1. Parse + instant rundown (no PDF required)

In `src/components/InkCoveragePage.tsx` `handleApfillFile`:

- Parse the file (existing `parseApfillXls`, which already locates the `Page | C | M | Y | K` header — the row-6 start in APFill's layout — and reads every per-page row that follows).
- Build a lightweight per-page classification directly from the APFill rows, using the same thresholds the analyzer uses:
  - **Color** if `max(C,M,Y) > 0.05%`
  - **K-only** otherwise
  - **Borderline / "close — look at them"** if the page is K-only but any of C/M/Y is between `0.01%` and `0.05%`, OR it is Color but `max(C,M,Y) < 0.15%`. These are the pages worth a human glance.
- Render an **APFill Rundown** card immediately, above the analyze controls, with:
  - Counts: `Color: X · K-only: Y · Borderline: Z · Total: N`
  - Compact page-range lists (e.g. `1–5, 6, 9–12, 18`), one row each for Color, K-only, and Borderline, using a small `formatPageRanges(pages: number[])` helper that collapses consecutive numbers.
  - A note: *"Source: APFill `<filename>`. Built-in CMYK measurement is disabled while this file is loaded."*
  - A **Clear APFill** button that drops `apfillOverride`, `apfillFileName`, the rundown, and any `pageResults`.
- If a PDF is also loaded and `map.size !== pdfPages`, keep the existing mismatch alert but reword: *"APFill covers M of N PDF pages. Missing pages will be reported as K-only."*

The rundown is purely derived from the APFill rows, so it appears the instant the file is parsed, even with no PDF.

## 2. APFill-authoritative analyze path (PDF loaded)

In `handleAnalyze`:

- If `apfillOverride` is set, build the full `PageResult[]` directly from the APFill rows (using `pdfPages` as the page count), skip `analyzePdfColors` entirely, and feed `composeSheets` as today.
- Pages missing from APFill → `isColor=false`, `0/0/0/0`, `reason: "no APFill row — treated as K-only"`. No silent MuPDF fallback.
- Change the analyze button label to *"Apply APFill values"* when `apfillOverride` is set (vs *"Analyze PDF"*). No progress bar needed in this path — it's instant.
- The per-page list already shows the green `APFill` badge; leave it.

The existing parser stays as is; only add a clarifying comment confirming the row-6 expectation.

## Files touched

- `src/components/InkCoveragePage.tsx` — instant rundown card, APFill-only analyze path, clear button, button label, `formatPageRanges` helper.
- `src/lib/translations.ts` — sr+en strings: rundown title, *Color* / *K-only* / *Borderline* / *Total* labels, "Source: APFill …" note, reworded mismatch alert, *Clear APFill*, *Apply APFill values*.
- `src/lib/apfillImport.ts` — comment clarifying row-6 start.

## Out of scope

No changes to `analyzePdfColors`, `composeSheets`, sheet aggregation, PDF splitting, exports, or any other tab.
