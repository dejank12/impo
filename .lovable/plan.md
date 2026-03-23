

## Plan: Default manual entry values from PDF or B5

### Changes: `src/components/PdfImport.tsx`

1. Change initial `manual` state to use B5 dimensions: `{ width: 176, height: 250, pages: 100 }`

2. When the "Enter manually" dialog opens, pre-fill with current `pdfInfo` values if a PDF was previously imported. Add an effect or handler on `setManualOpen(true)` that sets `manual` to `pdfInfo` if it exists, otherwise keeps B5 defaults.

Specifically: add a handler for the dialog open that does:
```ts
const openManual = () => {
  if (pdfInfo) {
    setManual({ width: pdfInfo.width, height: pdfInfo.height, pages: pdfInfo.pages });
  } else {
    setManual({ width: 176, height: 250, pages: 100 });
  }
  setManualOpen(true);
};
```

Then use `openManual()` instead of relying on `DialogTrigger` to open the dialog.

