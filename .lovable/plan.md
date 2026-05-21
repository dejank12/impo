## Split "Manage devices" dialog by kind: Digital vs Offset

The dialog currently shows only `name / shortMargin / longMargin / papers`, which is the digital model. Offset devices (KBA) hide their real fields (`gripperMargin`, `colorBarMargin`, `productionGutter`, `maxSheetWidth/Height`, `maxPaperThickness`, `makeReadyWaste`, `minEconomicalRun`, `maxSignatureThickness`). We'll restructure the dialog so each kind shows and edits the fields that actually matter for it.

### UI structure (in `src/components/DeviceSelector.tsx`)

Inside the existing `manageDevices` Dialog, add a `Tabs` (shadcn `tabs.tsx`) with two tabs:

- **Digital** — lists devices where `kind !== 'offset'`
- **Offset** — lists devices where `kind === 'offset'`

Each tab has its own table + "add device" row, scoped to that kind's fields.

#### Digital tab
Columns (unchanged from today):
`Name | Short margin | Long margin | Papers | ⋯`

Add row inputs: `name`, `shortSideMargin`, `longSideMargin`. New device defaults `kind: 'digital'`.

#### Offset tab
Columns:
`Name | Gripper | Color bar | Gutter | Max sheet (W×H) | Papers | ⋯`

Inline-editable cells for the offset-only numeric fields (same pattern as paper-size inline edit already in this file: pencil → input → check/cancel).

Add row inputs (compact, wrap to 2 lines if needed):
`name`, `gripperMargin`, `colorBarMargin`, `productionGutter`, `maxSheetWidth`, `maxSheetHeight`. New device defaults `kind: 'offset'`.

A small secondary "Advanced" collapsible per offset row (or a popover trigger on a `Settings` icon) reveals the rarely-changed fields so the row stays readable:
`minSheetWidth`, `minSheetHeight`, `maxPaperThickness`, `maxSignatureThickness`, `makeReadyWaste`, `minEconomicalRun`.

### Device checklist (bottom of the component)
The summary line currently shows `margins: X/Y mm`. Branch by kind:
- digital → `margins: short/long mm` (unchanged)
- offset → `gripper Xmm · gutter Ymm` (compact)

### State changes
- Replace the single `newDevice` state with two: `newDigital` and `newOffset`, each shaped to its own fields.
- Add inline edit state for offset rows (mirror existing `editingPaperId` / `editPaperDraft` pattern, scoped to devices).
- `addDevice` becomes `addDigitalDevice` / `addOffsetDevice`; both produce a `PrintDevice` with `kind` set correctly and a `crypto.randomUUID()` id.

### Translations (`src/lib/translations.ts`)
Add keys (sr/en): `digital`, `offset`, `gripper`, `colorBar`, `gutter`, `maxSheet`, `minSheet`, `maxPaperThickness`, `maxSignatureThickness`, `makeReadyWaste`, `minEconomicalRun`, `advanced`. Reuse existing `shortMargin`, `longMargin`, `papers`, `sizes`, `name`.

### Out of scope
- No changes to `calcImposition`, `validateOffsetJob`, or types.
- No changes to the question of "inter-signature gutter" (separate decision).
- Paper-sizes sub-dialog stays as-is.

### Files touched
- `src/components/DeviceSelector.tsx` — tabs, two tables, two add rows, inline edit for offset numeric fields, kind-aware checklist summary.
- `src/lib/translations.ts` — new labels.
