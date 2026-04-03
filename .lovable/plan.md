

## Plan: Include Single Paper Check results in PDF export

### What changes
Add the single paper check result as an additional section in the exported PDF report, after the best block/cover results.

### Changes

**1. `src/lib/pdfExport.ts`**
- Add optional `singleCheckBlock?: ImpositionResult | null` and `singleCheckCover?: ImpositionResult | null` fields to `ExportData`
- Add optional `singleCheckDeviceName?: string` and `singleCheckPaperName?: string` for labeling
- After the best block/cover sections, add a new section "Single Paper Check" using the existing `drawResult` helper
- Only rendered if singleCheckBlock or singleCheckCover exist

**2. `src/components/SinglePaperCheck.tsx`**
- Expose the computed block/cover results and selected device/paper info via a callback prop (e.g., `onResultsChange`) or lift state up

**3. `src/pages/Index.tsx`**
- Store single check results in state (lifted from SinglePaperCheck)
- Pass them to `ResultsSection`

**4. `src/components/ResultsSection.tsx`**
- Accept new optional props for single check results
- Pass them through to `exportResultsPdf`

### Section in PDF
```
Single Paper Check
  Device: [selected device]
  Paper: [selected paper size]
  Block: cols x rows, pages/sheet, waste%
  Cover: cols x rows, pages/sheet, waste% (if applicable)
  [Sheet visualization]
```

