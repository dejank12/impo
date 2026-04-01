

## Plan: Add PDF filename to export report

### Problem
The exported PDF report doesn't show which PDF file the calculation was for.

### Changes

**1. `src/lib/types.ts`** — Add optional `fileName` to `PdfInfo`:
```ts
export interface PdfInfo {
  width: number;
  height: number;
  pages: number;
  fileName?: string;  // NEW
}
```

**2. `src/components/PdfImport.tsx`** — Capture filename on import:
- In `handleFile`, pass `file.name` into `onChange`: `onChange({ width, height, pages: numPages, fileName: file.name })`
- Manual entry sets no fileName (or clears it)

**3. `src/lib/pdfExport.ts`** — Add `pdfFileName` to `ExportData` and display it:
- Add `pdfFileName?: string` to the `ExportData` interface
- After the "Generated:" date line, add: `Source file: {pdfFileName}` (or "Manual entry" if none)

**4. `src/pages/Index.tsx`** — Pass `pdfInfo?.fileName` through to `ResultsSection`

**5. `src/components/ResultsSection.tsx`** — Forward `pdfFileName` prop to `exportResultsPdf`

