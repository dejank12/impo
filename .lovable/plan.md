

## Fix: Read TrimBox from PDF

### Problem
`page.view` in pdfjs-dist returns CropBox → MediaBox fallback. It never reads the TrimBox, which is what prepress PDFs use for the actual trim size (final page dimensions after cutting).

### Solution
Access the page's internal dictionary to check for TrimBox explicitly, falling back to CropBox → MediaBox.

### Change: `src/components/PdfImport.tsx`

Replace the current dimension extraction (lines 29-34) with:

```ts
// Try TrimBox first, then CropBox, then MediaBox
const pageDict = (page as any).pageDict;
let box: number[] | null = null;

// Check TrimBox
const trimBoxRef = pageDict.get('TrimBox');
if (trimBoxRef) {
  box = trimBoxRef;
}

// Fallback to CropBox
if (!box) {
  const cropBoxRef = pageDict.get('CropBox');
  if (cropBoxRef) {
    box = cropBoxRef;
  }
}

// Fallback to MediaBox (always present)
if (!box) {
  box = pageDict.get('MediaBox');
}

// Final fallback to page.view
if (!box) {
  box = (page as any).view;
}

let width = Math.abs(box[2] - box[0]);
let height = Math.abs(box[3] - box[1]);
```

This correctly prioritizes **TrimBox → CropBox → MediaBox**, giving accurate prepress dimensions.

