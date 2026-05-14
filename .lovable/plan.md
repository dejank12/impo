## Plan: Make "Check specific paper" section stand out

### Change (single file: `src/components/SinglePaperCheck.tsx`)

Wrap the existing `Collapsible` in a bordered card-like container and recolor the title so it draws the eye at the bottom of the results panel.

- Add a wrapper `div` around the `Collapsible` with: `rounded-lg border-2 border-primary/40 bg-primary/5 p-4 mt-2`.
- On the `CollapsibleTrigger`:
  - Change `Search` icon color to `text-primary`.
  - Change title `<span>` to `text-primary` and bump weight to `font-bold`, size `text-base`.
  - Keep chevron as-is (muted).
- No logic, translation, or layout changes inside the collapsible body.

### Why these tokens
Uses semantic `primary` token (already blue-family in this project's theme), so it adapts to light/dark mode and stays consistent with the design system — no hardcoded colors.

### Out of scope
- No changes to other sections, calculations, or PDF export.
- No new translations.
