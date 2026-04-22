

## Plan: Confirm spine = imposition value, and widen number inputs

### Part 1 — Confirmation (no code change)
The "Spine: X mm" value now displayed is **exactly** what feeds the cover imposition. Trace:
- `Index.tsx` computes cover dims via `calcCoverDimensions(pdfInfo, bleed, binding, rt, coverSettings)`
- That function uses `spineMultiplier` / `spineExtra` to build `wr` (cover width)
- The same `coverCalcDims` (line 142–146) is passed into the imposition engine for cover sheet placement

So the breakdown shown next to "Spine:" (e.g. `6.75 mm (Rt 5.0 × 1.15 + 1.0)`) is the real cover spine used downstream. No logic change needed.

### Part 2 — Widen NumberInput to fit decimals

**Problem**: `NumberInput` uses `w-20` (80px) with `pr-8` (32px reserved for the "mm" suffix). Only ~48px remains for the digits, so values like `123.45` or even `12.55` get visually clipped.

**File**: `src/components/NumberInput.tsx`

**Change**: 
- Bump input width from `w-20` → `w-24` (96px) so 5-character values like `123.5` fit comfortably alongside the unit suffix.
- Keep `pr-8` so the unit doesn't overlap digits.
- Keep the rest of the layout (h-9, font-mono, centered) unchanged.

This affects every place that uses `NumberInput`: bleed, cut marks, paper thickness, lamination, all cover settings (spineExtra, spineMultiplier, edgeInset, wrap, etc.). All benefit equally — no other component needs editing.

### Acceptance check
1. Enter `123.45` in a NumberInput → all 6 characters visible, "mm" suffix still readable, no overlap.
2. Enter `1.15` (spineMultiplier) → fully visible.
3. Layout doesn't wrap or shift on the cover settings popover (popover is `w-80` = 320px, plenty of room).
4. The "Spine: X mm (...)" line on the results panel continues to update live as the user changes spineExtra/multiplier (already working — verified in code trace).

