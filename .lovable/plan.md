## Goal

Add an optional "cover flaps" feature to **perfect bind** cover calculation. When enabled, the cover width grows by `2 × flapWidth`. Default flap width = 50% of book block width, rounded to the nearest 5 mm (e.g. 50, 55, 60, 65, 70, 75…).

## Changes

**`src/lib/types.ts`** — extend `CoverSettings.perfect`:
```ts
perfect?: { spineExtra?: number; flapsEnabled?: boolean; flapWidth?: number };
```

**`src/lib/calculations.ts`**:
- Add helper `defaultFlapWidth(w: number) => Math.round((w * 0.5) / 5) * 5`.
- In `calcCoverDimensions` `case 'perfect'`: if `settings.perfect.flapsEnabled`, add `2 * (settings.perfect.flapWidth ?? defaultFlapWidth(w))` to `wr`.
- Export `defaultFlapWidth` so the UI can seed the input.

**`src/components/CoverSection.tsx`** — in the settings popover, `binding === 'perfect'` block, below the existing `spineExtra` input:
- Add a `Checkbox` "Cover flaps" bound to `settings.perfect.flapsEnabled`.
- When enabled, show a `NumberInput` "Flap width (mm)" bound to `settings.perfect.flapWidth`, defaulting to `defaultFlapWidth(pdf.width)`. Range 0–200, step 5.
- To seed the default when the user first enables flaps without a value, on checkbox toggle-on set `flapWidth` to `defaultFlapWidth(pdf.width)` if currently undefined.
- CoverSection needs the block width — pass `pdfWidth?: number` prop from `Index.tsx` (`pdfInfo?.width`).

**`src/pages/Index.tsx`**:
- Pass `pdfWidth={pdfInfo?.width}` to `<CoverSection />`.
- No changes to `realCover` memo needed — it already re-runs on `coverSettings` change and `calcCoverDimensions` will pick up the new width.
- The real-cover readout line (`realCover.wr × realCover.hr`) will automatically reflect the widened cover. Optionally append `(+ 2 × Nmm flaps)` note when flaps are active — nice-to-have, skip for the minimal change.

**`src/lib/translations.ts`** — add en/sr keys: `settingFlapsEnabled` ("Cover flaps" / "Klapne"), `settingFlapWidth` ("Flap width (mm)" / "Širina klapne (mm)").

## Notes

- Only affects perfect bind. All other bindings unchanged.
- Snap-to-5 only applies to the default; the user can still type any value in the NumberInput.
- Cover imposition calculation (`calcImposition` call in `Index.tsx`) uses `realCover.wr` so no additional wiring needed.
