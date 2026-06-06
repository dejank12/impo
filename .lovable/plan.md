# Open in CoverLab Handoff

Add a button under the cover dimensions box in Imposinator that opens the sibling **BiroGraf CoverLab** app pre-filled with the current job's cover data.

## Behavior

Visible only when cover calculation is enabled AND `binding` is one of:
- `hardcover` → show **flat / round** radio (default: flat) + button
- `perfect-binding` (and `perfect-sawing`?) → button only, no radio

For `saddle-stitch` / `spiral` / `free-bind` / `wire-o` → button hidden.

Button: "Open in CoverLab" (translated). Opens `https://birograf-coverlab.lovable.app/?...` in a new tab.

## URL params passed

| Param  | Source (Imposinator)                                  |
| ------ | ----------------------------------------------------- |
| `book` | PDF filename (without `.pdf`), else empty             |
| `pages`| current page count                                    |
| `w`    | trimmed cover width  (cover W minus bleed/margin used in cover calc) |
| `h`    | trimmed cover height                                  |
| `t`    | calculated spine thickness (mm, the `Rt × 1.15` value already shown) |
| `bind` | `perfect` \| `hardcover_flat` \| `hardcover_round`   |

Width/height = the book block trimmed `width × height` already in state (NOT the full `realCover` 359.8×256 number — CoverLab adds its own bleed/cover allowance from `w/h/thickness`).

## Files to change

### Imposinator (this project)

**`src/pages/Index.tsx`** — under the existing amber "Spine calculated for" box, add a new sub-block:
- If `binding === 'hardcover'`: `RadioGroup` flat/round (local state `hardcoverSpine`, default `'flat'`)
- Button → builds query string with the params above and `window.open(url, '_blank')`
- Filename source: existing PDF import state (likely `pdfInfo.fileName` or similar — verify when implementing)

**`src/lib/translations.ts`** — add 4 keys (en + sr):
- `openInCoverLab` ("Open in CoverLab" / "Otvori u CoverLab")
- `hardcoverSpineType` ("Hardcover spine type" / "Tip hrbata")
- `spineFlat` ("Flat" / "Ravan")
- `spineRound` ("Round" / "Zaobljen")

### CoverLab (sibling project — separate change)

**`src/pages/Index.tsx`** — read `URLSearchParams` on mount and pre-populate `bookName`, `pages`, `width`, `height`, `thickness`, `bindingType` (with mapping `perfect|hardcover_flat|hardcover_round`). Out of scope here: I'll do this in a follow-up turn after this plan is approved, or you can switch to CoverLab and I'll patch it there.

## Out of scope

- Modifying CoverLab's PDF templates or calculation logic
- Auto-triggering PDF generation in CoverLab (user clicks Export themselves)
- Passing client / our-ref / adjustments — keep handoff minimal
