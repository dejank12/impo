## Show which PDF box was used + MediaBox dimensions

After PDF import, the dimensions card in `src/components/PdfImport.tsx` shows width/height/pages but doesn't tell the user which PDF box those numbers came from. Add a small note under the existing card.

### What changes

**1. `src/lib/types.ts` — extend `PdfInfo`:**
```ts
export interface PdfInfo {
  width: number;
  height: number;
  pages: number;
  fileName?: string;
  boxSource?: 'TrimBox' | 'CropBox' | 'MediaBox' | 'page.view';
  mediaBox?: { width: number; height: number }; // mm, only when different from chosen box
}
```

**2. `src/components/PdfImport.tsx` — capture both:**
- In `handleFile`, after raw-byte parse succeeds, also call `extractPageBox` logic to grab MediaBox separately so we can compare. Cheapest: extend `pdfBoxParser` to return *all* found boxes, then in `handleFile` pick priority box as today and additionally compute MediaBox in mm.
- Store `boxSource` (TrimBox / CropBox / MediaBox / page.view) and `mediaBox` on the `PdfInfo` passed to `onChange`.

**3. `pdfBoxParser.ts` — add a second exported helper:**
```ts
export function extractAllBoxes(pdfBytes): { TrimBox?, CropBox?, MediaBox? }
```
Same regex scan, return all hits. Keep existing `extractPageBox` for callers that only want priority.

**4. UI — note under the dimensions card:**
```
Dimensions from TrimBox ✓ (recommended)
MediaBox: 466.1 × 646.1 mm   (shown only if differs)
```
- Color: muted when TrimBox, amber/warning tint when falling back to CropBox/MediaBox/page.view ("no TrimBox found — using CropBox").
- Layout: small `text-xs` line inside the existing bordered card, below the 3-column grid, separated by a thin border-t and `pt-2 mt-2`.
- If `mediaBox` equals chosen box dimensions (within 0.1 mm), don't show the MediaBox line.

**5. Translations (`src/lib/translations.ts`):** add `pdfBoxFrom`, `pdfBoxTrimRecommended`, `pdfBoxFallback`, `pdfMediaBoxLabel` (en + sr).

### Out of scope
- No changes to imposition, calculations, or the InkCoverage page.
- pdfjs fallback path keeps current behavior; it just labels source as `page.view` and shows the warning tint.
