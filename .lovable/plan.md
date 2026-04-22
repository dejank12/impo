

## Plan: Show effective cover spine width (with adjustments)

### Problem
The "Spine: X mm" value next to "Real cover" shows the raw block thickness `Rt = (pages/2) × paperThickness`. It ignores the user's spine adjustments (`spineMultiplier`, `spineExtra`), so the number doesn't match the spine portion that's actually used in the cover Wr formula.

### What changes

In `src/pages/Index.tsx`, the cover info panel (around line 283) will display the **effective spine width on the cover**, computed per binding type, instead of the raw `Rt`.

Effective spine formula by binding (mirrors `calcCoverDimensions`):

| Binding | Effective spine shown |
|---|---|
| `perfect` | `Rt + spineExtra` |
| `perfect-sawing` | `spineMultiplier × Rt + spineExtra` |
| `hardcover` | `spineMultiplier × Rt` (board margins/wrap don't belong to spine width) |
| `spiral` / `saddle-stitch` / `free-bind` | `Rt` (no adjustment) |

To keep the math transparent, the displayed line will show both:
```
Spine: 12.5 mm  (Rt 10.0 × 1.15 + 1.0)
```
- Raw `Rt` first (so users still see the block thickness)
- Followed by the adjustment breakdown in muted text, only when adjustments apply

### Files touched
- `src/pages/Index.tsx` — replace the single `Spine` span with a small helper that computes the effective spine + breakdown string from `binding`, `Rt`, and `coverSettings`.
- `src/lib/translations.ts` — add a key like `spineEffective` / `spineRaw` if needed for localization (en / sr-Latn / sr-Cyrl).

### Out of scope
- `calcCoverDimensions` (already correct — Wr already uses adjustments).
- PDF export (already correct — formula lines already show the adjusted spine math).
- `calcSpineThickness` signature (kept as raw block thickness; used elsewhere for signature splits & spiral diameter where raw is correct).

### Acceptance check
1. Binding = perfect-sawing, spineMultiplier = 1.15, spineExtra = 1, 100 pages × 0.1mm paper → `Rt = 5.0 mm`, displayed spine = `6.75 mm (Rt 5.0 × 1.15 + 1.0)`.
2. Change spineExtra to 3 → displayed spine updates to `8.75 mm` immediately.
3. Binding = saddle-stitch → displayed spine = `5.0 mm` with no breakdown suffix.
4. Cover Wr value stays consistent with the new spine number (Wr − 2·Wpdf − 2·bleed = displayed spine).

