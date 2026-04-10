

## Plan: Add page pairs under color/BW page lists

### What changes

**`src/components/InkCoveragePage.tsx`** — In the "Page-level detail" collapsible section (lines 322-331), add a second line under each page list showing the **page pairs** (i.e., the physical sheet pairs that contain those pages).

### How it works

- **Color page pairs**: Take `colorSheets` (already computed), map each sheet's `.pages` array into pair notation (e.g., `1-2`, `3-4`), join with commas. Count = `colorSheets.length`.
- **BW page pairs**: Same using `kSheets`.

This shows the user:
```
Color pages (18): 1, 3-4, 11-12, 21, 28-31, ...
Color page PAIRS (12): 1-2, 3-4, 11-12, 21-22, 28-32, ...

BW pages (82): 2, 5-10, 13-20, ...
BW page PAIRS (38): ...
```

### Implementation

- Compute two `useMemo` values: `colorPairs` and `bwPairs` from `colorSheets`/`kSheets`, formatting each sheet's pages as `min-max` (or single number if only 1 page).
- Add a muted secondary line under each existing page range in the collapsible.

