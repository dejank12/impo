## Goal

In the Color Whisperer "Scale to sheet" panel, account for the fact that **perfect-sawing** and **hardcover** bindings produce **2 PDF pages per production** (the press sheet is sawn in half). For all other bindings, 1 production = 1 PDF page (unchanged).

## Behavior changes (sawing/hardcover only)

Define `pagesPerProduction = (binding === 'perfect-sawing' || binding === 'hardcover') ? 2 : 1`.

In `src/components/InkCoveragePage.tsx`, around the scale-to-sheet logic (lines ~282–301):

- **Suggested productions:** `suggestedN = floor(sNew / (pagesPerProduction * sPdf))`
- **Sheet fill k:** `k = (productionsN * pagesPerProduction * sPdf) / sNew`
- **Needed area:** `neededArea = productionsN * pagesPerProduction * sPdf`
- Scaled total coverage formula stays `avgCoverage.total * k` (unchanged — k already reflects the correct fill).

So for sawing/hardcover, picking "1 production" already covers 2 PDF pages of area on the sheet — the user enters half of what they would for other bindings, matching how the press actually runs.

## UI additions

In the scale-to-sheet panel (only when `pagesPerProduction === 2`):

1. **Info note next to the "Productions per sheet" input:** small muted line like  
   *"Sawing/hardcover: 1 production = 2 PDF pages (press sheet is sawn in half). Enter productions, not PDF pages."*

2. **PDF dimensions line** (currently `PDF: 176×250 mm`) — append the real production block:  
   `· Production block: 352×250 mm (2 × PDF page)` (use `pagesPerProduction * pdfDimensions.w × pdfDimensions.h`, joined along the saw axis — keep it simple as `2 × PDF page`, no need to imply orientation since the area math is what matters for coverage).

3. **Result line** at line 759 — add `(${productionsN * 2} PDF pages)` after the productions count when `pagesPerProduction === 2`.

## Translations

Add to `src/lib/translations.ts` (EN + SR):

- `sawingProductionNote` — the info note text above
- `productionBlock` — label "Production block"
- `pdfPagesShort` — "PDF pages"

## Out of scope

- No changes to imposition, signature splitting, or PDF export.
- No change to per-page coverage analysis.
- Other bindings behave identically to today.

## Acceptance

- Switch binding to **Perfect (sawing)**: with PDF 176×250 and target 320×450, suggestedN drops from 2 to 1; entering 1 shows "1 production · sheet fill ~61%" and scaled total ≈ avg×0.61.
- Switch back to **Perfect**: behavior identical to before this change.
- Info note is visible only for sawing/hardcover.
