

## Plan: Add user "outside margins" to gap calculation

### Current behavior
`calcInterGaps()` in `src/lib/calculations.ts` only subtracts **device margins** (machine-imposed unprintable area):

```text
usableH = longSide − 2·device.longSideMargin
freeV   = usableH − rows·pageH − cutMarks·(rows−1)
gapV    = freeV / (rows − 1)
```

### What you're asking for
Treat the user's **outside margin** (a printable safety border the user wants kept blank around the whole imposition) as an *additional* subtraction, separate from the machine's hardware margin.

```text
usableH = longSide − 2·device.longSideMargin − 2·outsideMargin
usableW = shortSide − 2·effectiveShortMargin(device) − 2·outsideMargin
freeV   = usableH − rows·pageH − cutMarks·(rows−1)
gapV    = (rows>1) ? freeV/(rows−1) : freeV
```

Worked example (your numbers, sheet 640 long, longSideMargin = 3, outsideMargin = 3, 2 rows × 276, cutMarks = 0):
```
640 − 2·3 − 2·3 = 628
628 − 2·276 = 76
gapV = 76 / 1 = 76 mm
```
Three rows would divide by 2 (two gaps). Same logic mirrored on the short side for `gapH`.

### Open question — the project has no "outside margin" input today
Search confirms: no `outsideMargin` / `outerMargin` field exists on `Device`, `Paper`, or in any settings UI. Today the only "margin-like" inputs are: `bleed` (per-page, already inside Wr/Hr), `cutMarks` (between pages), `lamination` (cover only), and `device.longSideMargin` / `shortSideMargin` (hardware).

Before changing math, we need to know **where this outside margin comes from**. Two reasonable models:

| Option | What it means | Where to put it |
|---|---|---|
| **A. Per-device** | Each printer has a "safe outside margin" (operator preference, gripper/edge tolerance beyond hardware minimum). | New numeric field on `Device` (e.g. `outsideMargin`, default 0). Editable in device management. |
| **B. Global imposition input** | One value the user types per job, applied to every device. | New top-level input near `bleed` / `cutMarks`. |
| **C. Per-paper** | Tied to the sheet (e.g. always leave 5 mm border on this stock). | New field on `Paper`. |

### Proposed implementation (after you pick A / B / C)

1. **Schema** — add `outsideMargin?: number` (mm, default 0) to the chosen entity in `src/lib/types.ts`.
2. **Math** — update `calcInterGaps` and `calcMixedInterGaps` in `src/lib/calculations.ts` to subtract `2·outsideMargin` from both `usableW` and `usableH`. Also feed it into the **imposition fitting** loop (`calcImposition`) so layouts that don't fit the reduced printable area are correctly rejected — otherwise the visualization would show a layout the printer can't actually produce within the user's safety border.
3. **UI** —
   - Option A: add a `NumberInput` ("Outside margin, mm") in the device edit dialog.
   - Option B: add a `NumberInput` in the main controls block alongside Bleed / Cut marks.
   - Option C: add it in the paper edit dialog.
4. **Visualization** — `SheetVisualization.tsx` draws a thin dashed inner rectangle showing the outside-margin boundary so users can see the safety border.
5. **PDF report** — include the outside-margin value in the exported PDF metadata block (`pdfExport.ts`).
6. **Defaults / migration** — existing devices/papers get `outsideMargin = 0`, so behavior is unchanged until the user sets a value.

### Files to touch
- `src/lib/types.ts` — add field to chosen entity
- `src/lib/calculations.ts` — `calcInterGaps`, `calcMixedInterGaps`, `calcImposition`, `calcMixedImposition`
- `src/components/SheetVisualization.tsx` — dashed boundary + show value in info grid
- `src/components/DeviceSelector.tsx` *or* `src/pages/Index.tsx` *or* `src/components/PaperSelector.tsx` — input UI (depends on A/B/C)
- `src/lib/translations.ts` — `outsideMargin` label in en / sr-Latn / sr-Cyrl
- `src/lib/defaultData.ts` — set `0` on built-in devices/papers
- `src/lib/pdfExport.ts` — include in report

### Out of scope
- Asymmetric margins (different top/bottom/left/right) — symmetric only, matching how device margins work today.
- Cover sheet imposition (uses its own dimensions; can be added in a follow-up if needed).

### Decision needed
**Where should "outside margin" live?** Pick A (per-device), B (global input per job), or C (per-paper). The math change is identical; only the input location differs.

