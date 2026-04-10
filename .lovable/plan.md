

## Plan: Color the download buttons

### Changes in `src/components/InkCoveragePage.tsx`

Three buttons need distinct background colors instead of plain `outline` variant:

1. **Color PDF button** (line 328-329): Change to `className="gap-2 bg-orange-500 text-white hover:bg-orange-600 border-orange-500"` — orange to match the color sheets section
2. **BW PDF button** (line 342-344): Change to `className="gap-2 bg-emerald-600 text-white hover:bg-emerald-700 border-emerald-600"` — green to match the K-only sheets section
3. **Export Analysis button** (line 357-359): Change to `className="gap-2 bg-blue-600 text-white hover:bg-blue-700 border-blue-600"` — blue for the report

All three keep `variant="outline"` but the className overrides will give them distinct, always-visible colors.

