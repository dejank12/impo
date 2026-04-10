

## Plan: Split PDF by color/BW and export analysis report

### What the user gets

1. **Split PDF** — Two buttons: "Download Color pages PDF" and "Download BW pages PDF" that extract the respective pages from the uploaded PDF into separate downloadable files
2. **Export Analysis PDF** — A button that generates a PDF report containing: sheet summary, color/BW page lists, page pairs, and the Fiery insertion guide

### Technical approach

**New dependency**: `pdf-lib` (lightweight, client-side PDF manipulation — extract pages by index)

**File changes**:

**1. `src/components/InkCoveragePage.tsx`**
- Add three export buttons in the Results section (after the summary cards):
  - "Download Color PDF" — extracts color sheet pages into a new PDF
  - "Download BW PDF" — extracts BW sheet pages into a new PDF  
  - "Export Analysis PDF" — generates a text-based report PDF
- Import and call new helper functions for each

**2. New file: `src/lib/colorWhispererExport.ts`**
- `splitPdfByColor(pdfData: ArrayBuffer, colorPageNumbers: number[], bwPageNumbers: number[])` — uses `pdf-lib` to create two PDFs, returns `{ colorPdf: Uint8Array, bwPdf: Uint8Array }`
- `exportAnalysisPdf(data)` — uses `jsPDF` (already installed) to generate a report containing:
  - File name, page count, binding type
  - Color sheets count + ranges
  - BW sheets count + ranges
  - Color pages list + pairs
  - BW pages list + pairs
  - Fiery insertion guide table + summary string
- Utility: `downloadBlob(data, filename)` helper

### Page extraction logic

For the split PDFs, we use the **pages from sheets** (not individual color/BW pages), since physical printing is sheet-based. Color PDF gets all pages belonging to color sheets, BW PDF gets all pages belonging to BW sheets. This matches the Fiery workflow.

