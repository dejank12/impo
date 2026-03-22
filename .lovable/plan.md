

## Signature Set Splitting — Recommended Sets for Sawing/Hardcover

### What it does
When binding is **perfect-sawing** or **hardcover**, show a "Recommended signature split" section. It calculates how to divide the book's pages into signature sets, using two adjacent set sizes (differing by 4 pages), and warns if any set exceeds the 2mm sawing thickness limit.

### Logic

1. **Round pages up** to nearest 4 (since each sheet = 4 pages)
2. **Pick default set size** based on page count: ≤250→16, 251-500→24, >500→32
3. **Divide**: `quotient = totalPages / setSize`, `remainder = totalPages % setSize`
4. **Split into two sizes**: If remainder > 0, use `(setSize)` and `(setSize + 4)`. Reduce the count of smaller sets by `remainder/4`, add that many larger sets. Result: `A × setSize` + `B × (setSize+4)`, totalling all pages.
5. **Thickness check**: `(pagesInSet / 4) × 2 × paperThickness ≤ 2mm`. If exceeded, auto-reduce default set size by 4 and recalculate; show info message about the adjustment.
6. User can manually override set sizes.

### Example: 262 pages, 80g offset (0.1mm)
- Round up: 264
- Default set: 16 pages
- 264 / 16 = 16 remainder 8 → 8/4 = 2 extra sheets to redistribute
- Result: **14 × 16 + 2 × 20** (224 + 40 = 264) ✓
- Thickness: 20 pages → 5 sheets × 2 × 0.1 = 1.0mm ✓

### Changes

**1. `src/lib/types.ts`** — Add `SignatureSplit` interface:
```ts
export interface SignatureSplit {
  setsA: number;      // count of smaller sets
  pagesA: number;     // pages per smaller set
  setsB: number;      // count of larger sets (0 if even division)
  pagesB: number;     // pages per larger set
  thicknessA: number; // mm
  thicknessB: number; // mm
  warning: string | null; // thickness warning
}
```

**2. `src/lib/calculations.ts`** — Add `calcSignatureSplit(pages, paperThickness)` function implementing the logic above. Returns a `SignatureSplit`.

**3. New component `src/components/SignatureSection.tsx`** — Displays the recommended split (e.g. "14 × 16 pages + 2 × 20 pages"), thickness per set, and any warnings. Allows user to override the two set sizes via number inputs.

**4. `src/pages/Index.tsx`** — Show `SignatureSection` between binding (step 3) and cover (step 4), only when binding is `perfect-sawing` or `hardcover`. Pass `pdfInfo.pages` and selected paper's thickness. Add state for user overrides.

