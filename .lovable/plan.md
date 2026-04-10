

## Plan: Rename tab to "Color Whisperer" and add Fiery insertion guide

### Changes

**1. Rename tab — `src/pages/Index.tsx` (line 168)**
- Change `Ink Coverage` to `Color Whisperer`

**2. Add page-level lists and Fiery insertion guide — `src/components/InkCoveragePage.tsx`**

After the existing sheet summary/ranges, add three collapsible sections:

**a) Color pages list** — derive from `pageResults`, show compact ranges of color page numbers

**b) BW pages list** — same for BW pages

**c) Fiery insertion guide** — computed from `pageResults`:
- Walk pages 1..N in order
- Count cumulative BW pages
- When a color page group starts, record `{ afterBwPage: cumulativeBw, insertCount: groupSize }`
- Display as table: `after 2 /2/, after 8 /2/`

The logic: color pages are pre-printed and loaded in a tray. The BW job runs, and at each insertion point Fiery pulls from the color tray. So positions are relative to the BW-only page stream.

**Helper functions** (added to `InkCoveragePage.tsx`):
- `formatPageRanges(pages: number[])` — reuse range-formatting logic for page numbers
- `computeInsertionGuide(pageResults)` — returns array of `{ afterBwPage, insertCount }`

**UI**: Use Collapsible components (already available) for the three sections, keeping the main view clean.

