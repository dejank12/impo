## Generalized simplex/duplex margin modes for all digital devices

Every digital device gets an optional per-mode margin set. Users can opt-in per device; if a device has no mode-specific margins, it behaves exactly as today (single margin pair used for both).

### Type changes (`src/lib/types.ts`)

Extend `PrintDevice`:

```ts
modes?: {
  simplex?: { shortSideMargin: number; longSideMargin: number };
  duplex?:  { shortSideMargin: number; longSideMargin: number };
};
defaultMode?: 'simplex' | 'duplex'; // optional; falls back to 'duplex'
```

Top-level `shortSideMargin`/`longSideMargin` remain the source of truth when `modes` is absent or when the active mode entry is missing.

Job state gains:

```ts
deviceMode: 'simplex' | 'duplex';
```

### Margin resolution helper (`src/lib/calculations.ts`)

```ts
export function getEffectiveMargins(device, mode) {
  const m = device.modes?.[mode];
  return {
    shortSideMargin: m?.shortSideMargin ?? device.shortSideMargin,
    longSideMargin:  m?.longSideMargin  ?? device.longSideMargin,
  };
}
```

Every imposition / printable-area / single-paper-check call that currently reads `device.shortSideMargin` / `device.longSideMargin` is routed through this helper with the active `deviceMode`. Offset devices ignore mode (always use top-level + offset-specific fields).

Canon dynamic short-side margin logic stays as-is — it operates on the effective short margin returned by the helper.

### Seed data (`src/lib/defaultData.ts`)

- Collapse `d2` (HP Indigo duplex) + `d3` (HP Indigo simplex) into a single `d2` HP Indigo 120K with:
  ```ts
  modes: {
    duplex:  { shortSideMargin: 12, longSideMargin: 3 },
    simplex: { shortSideMargin: 7,  longSideMargin: 3 },
  },
  defaultMode: 'duplex',
  ```
- Migrate all `ps-hps-*` paper sizes onto `d2`; drop the `d3` set.
- Rewrite `PaperType.deviceIds` entries `'d3' → 'd2'`.
- Hydration migration in the state loader: any persisted device/paper referencing `'d3'` is rewritten to `'d2'`; any job state without `deviceMode` defaults to the chosen device's `defaultMode ?? 'duplex'`.
- RICOH / CANON stay single-margin for now (no `modes` set) — users can add modes themselves in the manage dialog.

### UI

**1. Main device selector (`DeviceSelector.tsx`)** — for the currently selected digital device, show a compact `ToggleGroup` `Simplex | Duplex` if the device has `modes` defined. If not, hide the toggle. Selection writes `deviceMode` to job state. Device checklist summary shows the active mode's margins.

**2. Manage devices dialog → Digital tab**:
- Main row keeps `Name | Short margin | Long margin | Papers | ⋯` for the default/fallback margins.
- New per-row `Modes` chevron/expander reveals two sub-rows: `Simplex: short/long` and `Duplex: short/long`, each inline-editable, each with a "remove mode" button. A "+ add mode" button appears when one side is missing.
- Adding a device offers an optional "Different margins for simplex/duplex" checkbox that reveals the two pairs at create time.

### Translations (`src/lib/translations.ts`)

Add `simplex`, `duplex`, `printMode`, `modes`, `addMode`, `removeMode`, `differentMarginsBySide` (sr + en).

### Out of scope

- No changes to offset devices or KBA logic.
- No changes to paper-size dialog, imposition rules, or cover/binding calculations beyond routing the two margin reads through the helper.
- No changes to printable-width caps (Canon stays as-is).

### Files touched

- `src/lib/types.ts` — `modes`, `defaultMode` on `PrintDevice`; `deviceMode` on job state type.
- `src/lib/defaultData.ts` — collapse d2/d3, migrate paper sizes + deviceIds.
- `src/lib/calculations.ts` — `getEffectiveMargins` helper; route internal margin reads through it.
- `src/components/SinglePaperCheck.tsx` and any other imposition caller — pass `deviceMode` through.
- `src/components/DeviceSelector.tsx` — mode toggle in main selector, dual-margin sub-rows in manage dialog, add-device mode checkbox.
- `src/pages/Index.tsx` — `deviceMode` state, default from device, legacy-`d3` hydration migration, propagate `deviceMode` into calculation calls.
- `src/lib/translations.ts` — new labels.
