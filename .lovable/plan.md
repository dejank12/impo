

## Plan: Many-to-many "Compatible devices" for paper types

### Data model
Add `deviceIds?: string[]` to `PaperType` in `src/lib/types.ts`. Empty/missing = compatible with all devices (backward compat for existing localStorage entries).

### Default data
In `src/lib/defaultData.ts`, tag built-in papers:
- "offset" papers → all device IDs (`['d1','d2','d3','d4']`) since offset stocks are broadly usable
- "kun" papers → same, until you tell us otherwise

(We can refine which papers belong to which press in a follow-up — for now defaults stay broad to avoid hiding stocks.)

### `PaperSelector.tsx`
1. New prop: `selectedDeviceId: string`.
2. Filter `Select` options: show paper if `!p.deviceIds?.length || p.deviceIds.includes(selectedDeviceId)`.
3. If currently selected paper becomes incompatible after device change, show a small inline warning chip ("Not compatible with current device") but keep the value — don't auto-reset.
4. Manage dialog: add a "Devices" column showing compatible device names as small badges. Edit mode = a compact multi-select (checkbox list in a Popover) of all devices. Add-row gets the same multi-select.
5. Search also matches device name.

### `Index.tsx`
Pass `selectedDeviceId` into `<PaperSelector>`. No layout reorder for now (you can request that separately) — keeps this change focused.

### Translations
Add keys in `src/lib/translations.ts`:
- `compatibleDevices` → "Compatible devices" / "Kompatibilni uređaji"
- `notCompatibleWithDevice` → "Not compatible with current device" / "Nije kompatibilno sa trenutnim uređajem"

### Files touched
- `src/lib/types.ts` — add `deviceIds?: string[]`
- `src/lib/defaultData.ts` — tag defaults
- `src/components/PaperSelector.tsx` — filter, warning chip, devices column + multi-select editor, search
- `src/pages/Index.tsx` — pass `selectedDeviceId`
- `src/lib/translations.ts` — 2 keys × 2 languages

### Out of scope
- Reordering the page so paper sits below device/cover (separate request)
- Auto-reset of paper on device change
- Per-device default paper

