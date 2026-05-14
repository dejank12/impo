## Problem

For `savcic.pdf`:
- APFill: avg K = **11.11%**, max 82, sum 1911 (per-page mostly 2–9%, two outliers at 39 and 82)
- Our app: avg K ≈ **45%**

C / M / Y channels match APFill within ~1% — those come from MuPDF's DeviceCMYK pixmap. Only K is wrong.

## Root cause

`src/lib/inkAnalysis.ts` computes K twice:
1. **MuPDF K** from the same DeviceCMYK pixmap as C/M/Y (`kSum / (totalPixels * 255)`).
2. **Ghostscript K** via `inkcov` device with `-dColorConversionStrategy=/CMYK -dProcessColorModel=/DeviceCMYK`.

When GS succeeds, we override MuPDF K with GS K (the "Press K" path).

The Ghostscript pipeline forces a fresh CMYK separation of all RGB content. Even with `-dKPreserve=0`, GS applies its default black-generation/UCR curves, which on RGB-source pages (most of this PDF) generates a much larger K plate than what a printer's RIP would actually do for this file, and far more than what APFill reports. Result: 4× inflated K.

The original intent ("True Press K = what the K plate burns") was sound in theory, but in practice the GS defaults don't match real Fiery/RIP behavior either, and they don't match APFill — which is the reference the user actually compares against. Net effect: confusing, inflated K with no clear physical meaning.

## Fix

### 1. Drop Ghostscript K — use MuPDF K (default)

In `src/lib/inkAnalysis.ts`:
- Remove the `analyzePdfKCoverage` call and the `gsK` override.
- Use `mupdfBlackPct` (already computed) as the final K value.
- Update `source` to `'mupdf-cmyk'` and `reason` text accordingly.
- Keep `src/lib/gsRender.ts` and the worker files in place but unused (don't delete — easy to re-enable behind a flag later).

Expected: K for `savcic.pdf` drops from ~45% avg into the same range as APFill (single-digit avg with a couple of high-K outlier pages). C/M/Y unchanged.

### 2. Add optional APFill XLS upload as authoritative override

The user already has APFill installed for some jobs. Let them drop the `.xls` next to the PDF and trust it 100%.

In `src/components/InkCoveragePage.tsx`:
- Add a small "Import APFill .xls (optional)" file input next to the existing PDF picker.
- Parse with `xlsx` (already in `node_modules` via shadcn? — check; if not, add `xlsx` package).
- Read sheet `Results`, find the header row (`Page | C | M | Y | K | …`), build a `Map<pageNumber, {C,M,Y,K}>`.
- When present, replace the per-page `cyan/magenta/yellow/black` from MuPDF with APFill values before `composeSheets` / `composeSides` run. Set `source = 'apfill-xls'` and a clear `reason` ("Imported from APFill XLS").
- Show a small badge "APFill" on each page in the results table when override is active.
- Validation: warn if APFill page count ≠ PDF page count; let the user proceed (apply for matching pages, fall back to MuPDF for the rest).

### 3. UI surface

- Settings/info tooltip on the Color Whisperer header: "K coverage is measured from a 150-DPI CMYK render (matches APFill within ~1%). For exact press numbers, import the APFill .xls."
- No changes to sheet aggregation logic, binding rules, or PDF export.

## Files

- `src/lib/inkAnalysis.ts` — drop GS K override; accept optional `apfillOverride: Map<number, {C,M,Y,K}>` param.
- `src/components/InkCoveragePage.tsx` — add APFill upload input, parse XLS, pass override to analyzer, badge in table.
- `src/lib/types.ts` — add `'apfill-xls'` to `ColorDetectionSource`.
- `package.json` — add `xlsx` if not present.
- `src/lib/gsRender.ts`, `public/wasm/*` — leave in place (unused).

## Out of scope

- No changes to imposition, signature splitting, PDF export, or sheet composition.
- No removal of the Ghostscript WASM assets (keeps option open to revisit with a tuned GCR profile later).

## Acceptance

1. Re-analyze `savcic.pdf` → avg K ≈ 11%, max ≈ 82, matches APFill within ~1% per page.
2. Upload the provided `savcic.pdf.CMYK_COVERAGE.xls` → per-page values exactly match the XLS; source badge shows "APFill" on each page.
3. C/M/Y values unchanged from today.
4. Sheet color/K-only verdicts recompute correctly with the lower K values.
