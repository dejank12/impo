
## Plan: Make PDF import reliably use TrimBox (fallback CropBox)

### What I found
- In your uploaded `test.pdf`, page 1 clearly contains:
  - `TrimBox [0 0 595.277 420.945]` → **210 × 148.5 mm**
  - `BleedBox/MediaBox [-8.504 -8.504 603.781 429.449]` → **216 × 154.5 mm**
- Console shows current app is using `page.view (fallback)`, so the current `pdfjs-dist` private access (`pageDict`) is not reliably available in this runtime.

### Implementation approach
1. **Replace box extraction logic in `src/components/PdfImport.tsx`**
   - Stop relying on `page.pageDict` / `xref` private internals from pdf.js.
   - Parse with a box-aware API that supports page boxes directly.
   - Read first page dimensions using **TrimBox first**, then fallback chain.

2. **Use deterministic fallback order**
   - Effective order will be:
     1. TrimBox  
     2. CropBox  
     3. MediaBox (only if CropBox is missing)
   - This matches your requirement (“use trim, if no trim then crop”).

3. **Keep existing UI flow unchanged**
   - Keep same Import button, manual fallback dialog, and output fields.
   - No extra prompt dialogs.
   - Only dimension source logic changes.

4. **Validation with your file**
   - Re-test with your attached PDF and verify imported size becomes **210 × 148.5 mm** (not 216 × 154.5).
   - Confirm page count behavior remains unchanged.

### Technical details
- `src/components/PdfImport.tsx`: replace current `pageDict/getArray/get/view` block with a robust box API path and keep current mm conversion/rounding logic.
- If needed, add a small helper in `src/lib` to keep parsing logic isolated and easier to maintain.
