

## Plan: Validate user override signature sets with alternatives

### Problem
When user changes Set A / Set B page counts, the current code sometimes produces fractional or invalid set counts. Need to properly validate whether the chosen sizes can sum to totalPages with integer counts, and if not, suggest working alternatives.

### Changes: `src/components/SignatureSection.tsx`

**1. Replace override recalculation logic (lines 34-73)**
- Try to solve: `setsA * pagesA + setsB * pagesB = totalPages` for non-negative integers
- Iterate `setsB` from 0 to `floor(totalPages / pagesB)`, check if remainder divides evenly by `pagesA`
- Also try single-size: if `totalPages % pagesA === 0`, that's valid with setsB=0
- If no integer solution exists, mark as **impossible**

**2. Generate alternatives when impossible**
- When the chosen A/B combo doesn't work, scan nearby set sizes (±4 from each) and find combos that do produce integer solutions
- Show up to 3 alternatives as suggestions

**3. UI updates**
- When valid: show the split as currently done (sets × pages with thickness)
- When impossible: show a destructive alert "Cannot split {totalPages} pages into sets of {A} and {B}" followed by a list of alternative combos that work, e.g. "Try: 12×16 + 1×20" as clickable suggestions that apply the values

### Technical detail

```ts
// Solver function
function solveIntegerSplit(total: number, a: number, b: number): { setsA: number; setsB: number } | null {
  // Try b=0 first (single size)
  if (total % a === 0) return { setsA: total / a, setsB: 0 };
  if (a === b) return null;
  const maxB = Math.floor(total / b);
  for (let nb = 1; nb <= maxB; nb++) {
    const rem = total - nb * b;
    if (rem >= 0 && rem % a === 0) return { setsA: rem / a, setsB: nb };
  }
  return null;
}

// Find alternatives: try pairs from [4,8,12,...,48]
function findAlternatives(total: number, currentA: number, currentB: number): Array<{a: number, b: number, setsA: number, setsB: number}> {
  const sizes = [4,8,12,16,20,24,28,32,36,40,44,48];
  const alts = [];
  for (const a of sizes) {
    for (const b of sizes) {
      if (a === currentA && b === currentB) continue;
      const sol = solveIntegerSplit(total, a, b);
      if (sol && sol.setsA + sol.setsB > 0) alts.push({a, b, ...sol});
    }
  }
  // Sort by fewest total sets, return top 3
  return alts.sort((x,y) => (x.setsA+x.setsB) - (y.setsA+y.setsB)).slice(0, 3);
}
```

Alternatives shown as clickable items that call `onOverrideA`/`onOverrideB` to apply.

