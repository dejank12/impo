## Device catalog refresh: Ricoh × 3, HP Indigo 150K, Canon varioPRINT 140

Update the seeded devices in `src/lib/defaultData.ts` with real model specs and a mono/color classification, render a "B&W" badge on mono devices in `DeviceSelector`.

### Type changes (`src/lib/types.ts`)

Add to `PrintDevice`:

```ts
/** Color capability. Defaults to 'color' when omitted. */
colorMode?: 'color' | 'mono';
```

No runtime impact — purely informational, used for the badge.

### Seeded devices (`src/lib/defaultData.ts`)

Replace current `d1`/`d4` and rename `d2`. KBA `d5` stays as-is.

| id  | model | kind | color | sheet min→max (mm) | gsm | max thickness | margins (short/long) |
|-----|-------|------|-------|--------------------|-----|---------------|----------------------|
| d1  | Ricoh Pro C9500 | digital | color | 100×148 → 330×700 | 40–470 | 0.45 mm | 5 / 5 |
| d1b | Ricoh Pro 8200S | digital | mono  | 100×148 → 330×487 | 40–300 | 0.40 mm | 5 / 5 |
| d1c | Ricoh Pro 8300S | digital | mono  | 100×148 → 330×487 | 40–350 | 0.40 mm | 5 / 5 |
| d2  | HP Indigo 150K  | digital | color | 200×200 → 750×530 | 70–450 | 0.45 mm | duplex 12/3 · simplex 7/3 (existing modes) |
| d4  | Canon varioPRINT 140 | digital | mono | 140×182 → 320×488 | 50–300 | 0.32 mm | short 18 / long 6, `maxPrintableWidth: 314`, `minShortSideMargin: 6` (carry over Canon dynamic margin) |
| d5  | KBA Rapida 105 | offset | color | (unchanged) | — | — | — |

New numeric fields used (already exist on `PrintDevice`): `minSheetWidth/Height`, `maxSheetWidth/Height`, `maxPaperThickness`, `maxPaperWeight` (needs adding — see below).

### Add `maxPaperWeight` to `PrintDevice`

```ts
/** Max paper weight the device accepts (gsm). Informational; surfaces in the Advanced popover. */
maxPaperWeight?: number;
```

No calc changes. Surfaced in the **digital** Advanced popover alongside the existing fields (currently only offset has one — add a digital version with `minSheet W/H`, `maxSheet W/H`, `maxPaperThickness`, `maxPaperWeight`, and an editable `colorMode` select).

### Paper sizes (`defaultPaperSizes`)

- Move existing RICOH SRA3-class entries (`ps1`–`ps6`) to all three Ricoh devices: keep on `d1` (C9500, which supports up to 330×700) and clone the SRA3-bounded ones (A4/A3/SRA3/318×438/248×348) to `d1b` and `d1c`. The 330×700 entry stays on `d1` only.
- HP Indigo paper sizes (`ps-hpd-*`) stay on `d2` — already collapsed.
- Canon paper sizes (`ps19`–`ps24`) stay on `d4`, but drop `350×500` (exceeds new 320×488 max).

### Paper compatibility (`PaperType.deviceIds` in defaults + migration)

- Replace the `ALL_DEVICE_IDS` and `DIGITAL_ONLY` constants:
  - `ALL_DEVICE_IDS = ['d1', 'd1b', 'd1c', 'd2', 'd4', 'd5']`
  - `DIGITAL_ONLY = ['d1', 'd1b', 'd1c', 'd2', 'd4']`
- Migration in `loadPapers` (Index.tsx): any persisted `deviceIds` containing `'d1'` is broadened to also include `'d1b'` and `'d1c'` (so users keep their Ricoh paper compatibility on the two new mono presses). Skip color-only stocks if needed — none of the seeded papers are color-only.
- The existing `'d3' → 'd2'` migration stays.

### UI: B&W badge (`DeviceSelector.tsx`)

In the device checklist tile, next to the mode chip:

```tsx
{d.colorMode === 'mono' && (
  <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
    B&W
  </span>
)}
```

Also show the color-mode select in the digital-tab Advanced popover (new): `Color` / `B&W`.

### Translations (`translations.ts`)

Add (en + sr): `maxPaperWeight` ("Max paper weight" / "Maks. gramatura"), `colorMode` ("Color mode" / "Režim boje"), `mono` ("B&W" / "Crno-belo"), `color` ("Color" / "Boja").

### Out of scope

- No imposition / validation logic changes. `colorMode` and `maxPaperWeight` are informational only.
- KBA (`d5`) untouched.
- No Ink Coverage rule changes (mono presses still go through the same K-only sheet aggregation already in place).

### Files touched

- `src/lib/types.ts` — `colorMode`, `maxPaperWeight` on `PrintDevice`.
- `src/lib/defaultData.ts` — three Ricoh devices, HP Indigo 150K rename + spec fields, Canon varioPRINT 140 specs, paper-size + `deviceIds` updates.
- `src/pages/Index.tsx` — `'d1'`-broadening migration in `loadPapers`.
- `src/components/DeviceSelector.tsx` — B&W badge on tile, digital Advanced popover (min/max sheet, max thickness, max weight, color mode).
- `src/lib/translations.ts` — new labels.
