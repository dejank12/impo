## Highlight spine-calc context in the cover dimensions box

When "Calculate cover dimensions" is enabled, the cover info block in `src/pages/Index.tsx` (around lines 360–405) shows real cover, spine breakdown, and optional lamination. It doesn't tell the user which paper + binding the spine was based on — easy to miss if they later change those inputs.

### Changes

**1. `src/pages/Index.tsx` — add a highlighted "calculated for" note inside the cover info block**

Right after the lamination row (around line 405), append a small framed sub-box (still inside the cover section so it only appears when cover is enabled and `realCover` exists). It shows:

- Paper: `<selectedPaper.name> (<w>×<h> mm, <thickness> mm)` — from the already-available `selectedPaper` used by spiral diameter
- Binding: translated label for current `binding`

Styling: a distinct colored frame so users notice it — use semantic tokens (e.g. `border-2 border-accent/50 bg-accent/10 text-accent-foreground` or `border-primary/40 bg-primary/5` matching the existing SinglePaperCheck highlight). Small `text-xs`, rounded, `p-2 mt-2`, two short lines or one line with separator.

Fallback: if `selectedPaper` is undefined (no book-block paper picked yet), show a muted "select book block paper" hint instead — but per existing flow paper selection is mandatory before cover calc, so this is just a safety net.

**2. `src/lib/translations.ts`** — add 3 keys (en + sr):
- `spineCalculatedFor` — "Spine calculated for:" / "Hrbat izračunat za:"
- `paperLabel` — "Paper" / "Papir" (reuse existing if present)
- `bindingLabel` — "Binding" / "Povez" (reuse if present)

Reuse existing binding name translations (`perfect`, `perfectSawing`, `hardcover`, `saddleStitch`, `freeBind`, `spiral`) via a small `bindingLabelKey(binding)` helper inline.

### Out of scope
- No calculation changes.
- No PDF/CSV export changes.
- No restructuring of the cover info block — just an appended highlighted row.
