

## Plan: Fix re-analysis and binding switch behavior

### Problems identified

1. **ArrayBuffer detached after first analysis**: `analyzePdfColors` passes the data to `pdfjs.getDocument` which transfers the ArrayBuffer. On second click, `pdfData` is detached and unusable.

2. **Binding change clears page results unnecessarily**: Line 182 sets both `pageResults` and `sheetResults` to null. Page-level color detection doesn't depend on binding — only sheet composition does. Clearing page results forces a full re-analysis when only re-composition is needed.

### Fix

**`src/components/InkCoveragePage.tsx`**

1. **Clone data before analysis** (line 83): Pass `pdfData.slice(0)` to `analyzePdfColors` so the stored ArrayBuffer is never transferred.

2. **On binding change, keep page results, only clear sheet results** (line 182): Change from clearing both to only `setSheetResults(null)`.

3. **Auto-recompose sheets when binding/signature changes**: Add a `useEffect` that runs `composeSheets` whenever `pageResults`, `binding`, or `sigSplit` change — so switching binding immediately shows updated results without re-clicking analyze.

4. **Analyze button behavior**: If `pageResults` already exists, skip the pixel analysis and just recompose sheets. Only do full analysis when `pageResults` is null (new PDF uploaded).

### Result
- First analyze: full pixel scan, compose sheets, show results
- Change binding: results update instantly (recompose only)
- Switch back: results update instantly
- New PDF upload: clears everything, requires fresh analysis

