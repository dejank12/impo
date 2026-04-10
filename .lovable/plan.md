

## Plan: Add logos to analysis PDF footer

### Changes in `src/lib/colorWhispererExport.ts`

After all content is written and before saving, add a footer section at the bottom of the last page:

1. **Load logo images** — Convert `/imposinator_logo.png` and `/birograf_logo.png` to base64 data URLs (embed them inline so the PDF export works without network requests). We'll fetch both images at the start of `exportAnalysisPdf` (make it `async`), convert to base64 via canvas, then use `doc.addImage()`.

2. **Draw footer on every page** — After all content, loop through pages and on each page draw:
   - Left side: Imposinator logo + "BiroGraf Imposinator" text + "Hasta la vista, waste." tagline
   - Right side: BiroGraf logo
   - A thin separator line above the footer area
   - Position at y ≈ 280mm (bottom of A4)

3. **Update function signature** — `exportAnalysisPdf` becomes `async` (caller in `InkCoveragePage.tsx` already uses `await` pattern or we add it).

### Files to edit

- **`src/lib/colorWhispererExport.ts`** — Add image loading helper, make `exportAnalysisPdf` async, add footer drawing logic after content and before save
- **`src/components/InkCoveragePage.tsx`** — Ensure the export call uses `await` if not already

