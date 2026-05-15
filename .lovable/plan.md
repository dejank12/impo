## Goal

Update `src/lib/defaultData.ts` from the uploaded `paper_summary_tables.xlsx`:
- Replace `defaultPapers` with the 21 rows from sheet **Paper Avg Thickness** (microns → mm).
- Replace HP Indigo (duplex, `d2`) and HP Indigo (simplex, `d3`) entries in `defaultPaperSizes` with the 24 rows from sheet **Unique Dimensions** (applied to both devices).
- Keep RICOH (`d1`) and CANON (`d4`) paper sizes untouched.
- Keep all four devices in `defaultDevices` unchanged.

## New `defaultPapers` (21 entries)

All compatible with all 4 devices (`deviceIds: [...ALL_DEVICE_IDS]`). Thickness = `avg_thickness_microns / 1000`, rounded to 4 decimals.

| name | weight | thickness (mm) |
|---|---|---|
| 70g offset | 70 | 0.0767 |
| 80g offset | 80 | 0.0890 |
| 90g kunsilk | 90 | 0.0822 |
| 100g offset | 100 | 0.1000 |
| 115g kunmat | 115 | 0.0940 |
| 120g samoa | 120 | 0.1450 |
| 130g kunsilk | 130 | 0.1092 |
| 135g Condat perigord mat | 135 | 0.1300 |
| 140g offset | 140 | 0.1400 |
| 150g kunmat | 150 | 0.1235 |
| 170g kunsilk | 170 | 0.1455 |
| 190g offset | 190 | 0.2000 |
| 200g kunsjaj | 200 | 0.1930 |
| 230g Silver Mirror | 230 | 0.3500 |
| 250g kunmat | 250 | 0.2886 |
| 270g Koehler Eho Clay | 270 | 0.3825 |
| 295g GC1 | 295 | 0.4350 |
| 300g kunsjaj | 300 | 0.2838 |
| 325g GC1 | 325 | 0.4500 |
| 335g GC1 | 335 | 0.4500 |
| 350g kunsjaj | 350 | 0.3343 |

Manufacturer field will be inferred from the name (e.g. `offset`, `kunsilk`, `kunmat`, `kunsjaj`, `samoa`, `Condat`, `Silver Mirror`, `Koehler`, `GC1`).

## New HP paper sizes (24 entries × 2 devices = 48 rows)

For each device (`d2` = HP duplex, `d3` = HP simplex), one row per dimension with `name` set to the `dimension` string (e.g. `"640 x 460"`):

560×400, 580×430, 590×430, 600×430, 610×429, 640×440, 640×460, 640×480, 640×530, 680×480, 680×490, 699×499, 700×330, 700×499, 700×500, 701×500, 703×500, 705×519, 705×520, 710×500, 710×505, 720×510, 750×520, 750×530.

Width/height stored exactly as in the sheet (no orientation flip).

RICOH (`ps1`–`ps6`) and CANON (`ps19`–`ps24`) entries remain unchanged.

## Implementation

Single edit to `src/lib/defaultData.ts`:
1. Rewrite the `defaultPapers` array with the 21 entries above.
2. In `defaultPaperSizes`, drop entries with `deviceId === 'd2'` or `'d3'` (the existing `ps7`–`ps18`) and replace with the new 48-row block. IDs regenerated as `ps-hpd-1…24` and `ps-hps-1…24` to avoid collisions.

No other files affected. No type changes.

## Out of scope

- No UI/dropdown component changes (they read from these arrays).
- No migration for users with already-persisted localStorage state — fresh state will pick up the new defaults; existing state is preserved as-is.
