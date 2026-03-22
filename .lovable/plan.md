

## Plan: Fix Orientation Logic, Show Only Best Result, Add Optimization Suggestions

### Problem 1: Orientation labeling is wrong
The current code tries 4 combinations (2 page orientations × 2 sheet rotations) but labels them incorrectly. For sheet 330×700 with Wr=176, Hr=246:
- It labels "portrait 3×1" when pages are actually placed landscape (700/176=3, 330/246=1)

The fix: simplify to 2 real cases — place pages on the sheet with printable area as `[short×long]`, trying both page orientations. Remove the second sheet rotation loop since it just creates mislabeled duplicates.

### Problem 2: Only show best result
Currently shows up to 8 results. Change to show only the single best (most pages per sheet, then least waste).

### Problem 3: Suggest optimizations
After showing the best result, try recalculating with bleed -1mm and/or cut marks -1mm. If any yields less waste, show a suggestion like "Reducing bleed by 1mm → 2 per sheet, 28% waste".

### Changes

**1. `src/lib/calculations.ts` — Fix `calcImposition`**
- Remove the inner loop over `[printableShort, printableLong], [printableLong, printableShort]`
- Use a single printable area (short side = width, long side = height)
- Try both page orientations on that area:
  - Portrait: cols = floor(printableW / wr), rows = floor(printableH / hr)
  - Landscape: cols = floor(printableW / hr), rows = floor(printableH / wr)
- Label orientation based on how pages are placed

**2. `src/lib/calculations.ts` — Add `calcOptimizationSuggestions`**
New function that takes current best result params and tries:
- bleed - 1mm
- cutMarks - 1mm
- both -1mm
Returns suggestions where waste improves.

**3. `src/components/ResultsSection.tsx` — Show only best + suggestions**
- Display only the single best block result and single best cover result
- Below each, show optimization suggestions if any exist
- Keep CSV export for the single result

**4. `src/pages/Index.tsx` — Pass bleed/cutMarks to results, compute suggestions**
- Pass `bleed` and `cutMarks` to `ResultsSection` or compute suggestions in Index and pass them down

