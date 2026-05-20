
## 1. Persistence of paper list (answer to your question)

**Today:** papers live in `useState(defaultPapers)` only. Any paper a user adds/edits/deletes disappears on page refresh. Cache clear has no extra effect — refresh already wipes it.

**Plan:** mirror the existing `coverSettings` pattern.
- Persist `papers` to `localStorage` under key `papers-v1`.
- On mount: load from localStorage if present, else fall back to `defaultPapers`.
- Each browser keeps its own list. Clearing site data / cache → resets to defaults.
- Add a "Reset to defaults" button in the manager popup so users can recover after experimenting.
- When we ship new default papers in a future release, existing users keep their custom list (we won't auto-merge — too risky). The reset button is the escape hatch.

This is purely client-side, per-browser. No account, no sync across devices.

## 2. Papers to add

Dropping 60g offset and all exotics except GC1/GC2. Thicknesses below are typical mill/stock averages (mm) — happy to swap any for your measured values.

**Offset** (uncoated, bulk ≈ 1.25)
- 150g offset — 0.188
- 160g offset — 0.200
- 350g offset — 0.438

**Kunmat** (matt coated, bulk ≈ 0.85)
- 90g kunmat — 0.077
- 100g kunmat — 0.085
- 135g kunmat — 0.115
- 190g kunmat — 0.162

**Kunsilk** (silk coated, bulk ≈ 0.85)
- 100g kunsilk — 0.085
- 135g kunsilk — 0.115
- 190g kunsilk — 0.162

**Kunsjaj** (gloss coated, bulk ≈ 0.80)
- 90g kunsjaj — 0.072
- 100g kunsjaj — 0.080
- 130g kunsjaj — 0.104
- 135g kunsjaj — 0.108
- 190g kunsjaj — 0.152

**Samoa** (bulky, bulk ≈ 1.30 — matches your existing 120g/0.145)
- 80g samoa — 0.104
- 90g samoa — 0.117
- 100g samoa — 0.130
- 115g samoa — 0.150
- 130g samoa — 0.170
- 150g samoa — 0.195

**GC1 / GC2** (folding boxboard, bulk ≈ 1.45)
- 230g GC2 — 0.330
- 250g GC1 — 0.365
- 280g GC1 — 0.410
- 350g GC1 — 0.510
- 400g GC1 — 0.580

All entries get `deviceIds: [...ALL_DEVICE_IDS]` and the list is re-sorted by weight.

## 3. Picker UX — filtered popup

Replace the long `Select` dropdown in `PaperSelector` with a popover picker.

```text
┌────────────────────── Paper ──────────────────────┐
│ [Search ………………………………………………]                       │
│ [ All ][ Offset ][ Kunmat ][ Kunsilk ]            │
│ [ Kunsjaj ][ Samoa ][ GC1/GC2 ][ Other ]          │
├───────────────────────────────────────────────────┤
│  70g  offset                          0.077 mm    │
│  80g  offset                          0.089 mm    │
│  90g  kunsilk                         0.082 mm    │
│  …                                                │
└───────────────────────────────────────────────────┘
```

- Category derived from the paper name (`offset` / `kunmat` / `kunsilk` / `kunsjaj` / `samoa` / `gc1|gc2` → "GC1/GC2" / everything else → "Other").
- Default tab: All. Sticky search at top. Within a tab, list is sorted by weight.
- Clicking a row selects it and closes the popover.
- The "Manage" gear (existing dialog) stays — that's where add/edit/delete/reset live.

## 4. Manage dialog tweaks

- Add category filter chips at the top (same set).
- Add a "Reset to defaults" button (with confirm) that restores `defaultPapers` and writes to localStorage.

## Technical notes (files)

- `src/lib/defaultData.ts` — append the new papers, keep weight-sorted.
- `src/pages/Index.tsx` — hydrate `papers` from `localStorage['papers-v1']`; write on change (same pattern as `coverSettings`).
- `src/components/PaperSelector.tsx` — swap the `Select` for a `Popover` + tabs + search; add `Reset to defaults` in the manage dialog. No type changes; categorization is a local helper based on `name.toLowerCase()`.

## Out of scope

- No cross-device sync, no backend.
- No automatic merge of new defaults into existing users' lists (reset button only).
