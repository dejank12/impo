

## Plan: Add single paper size quick-check mode

### What it does
Adds a section in the results area where the user can pick one device and one of its paper sizes, then instantly see how many pages fit and the waste for that specific combination. This is separate from the "best result" which searches across all selected devices/papers.

### Changes

**1. New component: `src/components/SinglePaperCheck.tsx`**
- Two dropdowns: Device (from selected devices) and Paper Size (filtered by chosen device)
- On selection, runs `calcImposition` for that single device+paper combo and displays:
  - Layout (cols x rows), orientation, pages per sheet, waste %
  - A `SheetVisualization` for the result
- Shows both portrait and landscape options if both fit

**2. `src/pages/Index.tsx`**
- Import and render `SinglePaperCheck` below the main results section
- Pass: `devices` (filtered to selected), `paperSizes`, `realBlock` dims, `realCover` dims, `cutMarks`, `coverEnabled`, `lamination`
- Only visible after calculation has run (when results exist)

**3. Component details**
- State: `selectedDeviceId`, `selectedPaperSizeId`
- On change of either dropdown, immediately compute imposition using `calcImposition(wr, hr, device, paper, cutMarks)` — no need to press Calculate again
- Show block result, and if cover enabled, cover result too
- Styled as a collapsible section with header "Check specific paper size"

### Technical notes
- Reuses existing `calcImposition` and `SheetVisualization` — no new calculation logic needed
- The dropdowns filter: paper sizes shown only for the selected device

