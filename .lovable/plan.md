

## Plan: Update Default Data with User-Provided Values

### Summary
Replace the current default devices, paper sizes, and paper types in `src/lib/defaultData.ts` with the exact data from the uploaded spreadsheets.

### Data to Set

**Devices (from device_margins.xlsx):**
- RICOH — short: 5, long: 5
- HP Indigo (duplex) — short: 12, long: 3
- HP Indigo (simplex) — short: 7, long: 3
- CANON — short: 18, long: 6

**Paper sizes per device (from ricoh/hp/canon sheets):**

RICOH: A4 (210×297), A3 (297×420), SRA3 (330×488), 318x438 (318×438), 248x348 (248×348), 330x700 (330×700)

HP Indigo (duplex) & HP Indigo (simplex) — same sheet list: 640x460 (460×640), 705x520 (520×705), 750x530 (530×750), 700x500 (500×700), 640x480 (480×640), 640x440 (440×640)

CANON: A4 (210×297), A3 (297×420), SRA3 (330×480), 318x428 (318×428), 248x348 (248×348), 350x500 (350×500)

**Paper types (from thickness_paper.xlsx):**
19 paper entries replacing the current 16 — offset and "kun" types with their exact thickness values.

### Changes
**Single file:** `src/lib/defaultData.ts` — replace all three arrays (`defaultPapers`, `defaultDevices`, `defaultPaperSizes`) with the new data.

**Also update `PaperType` in `src/lib/types.ts`:** The current type has a `weight` field (gsm). The new data has paper names like "70g offset" with thickness but no separate weight number. I'll extract the weight from the name (e.g., "70g offset" → weight: 70) to keep the interface compatible.

