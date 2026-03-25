

## Plan: Add lamination margin control for cover

### Changes

**1. `src/pages/Index.tsx`**
- Add state: `const [lamination, setLamination] = useState(5);`
- Pass `lamination` to `CoverSection` component
- In `realCover` memo and imposition calculation, add lamination: use `realCover.wr + 2 * lamination` and `realCover.hr + 2 * lamination` when passing to `calcImposition`
- Display the lamination-adjusted dimensions in the cover info box

**2. `src/components/CoverSection.tsx`**
- Add `lamination` and `onLaminationChange` props
- When cover is enabled, show a `NumberInput` control (same as bleed/cut marks) labeled "Lamination margin" with default 5mm, min 0, max 30, step 0.5

**3. Cover imposition calculation (`Index.tsx` lines 68-69)**
- Change from `calcImposition(realCover.wr, realCover.hr, ...)` to `calcImposition(realCover.wr + 2 * lamination, realCover.hr + 2 * lamination, ...)`
- Same adjustment in the cover optimization suggestions block

**4. Display update (lines 175-186)**
- Show both raw cover dims and lamination-adjusted dims, e.g. "Real cover: 450.2 × 160.5 mm (with lamination: 460.2 × 170.5 mm)"

