

## Plan: Dynamic Short Side Margin for Canon

### What's happening
Canon has a variable short side margin that depends on sheet width. The max printable width is 314mm. For wider sheets the margin grows, for narrower sheets (below 326mm) the margin stays at 6mm.

Formula: `effectiveMargin = max(6, (shortSide - 314) / 2)`

### Changes

**1. `src/lib/types.ts` — Extend `PrintDevice`**

Add optional fields for dynamic margin logic:
```
maxPrintableWidth?: number;  // e.g. 314 for Canon
minShortSideMargin?: number; // e.g. 6 for Canon
```

When these are set, the short side margin is calculated dynamically instead of using the fixed `shortSideMargin` value.

**2. `src/lib/calculations.ts` — Add helper + update `calcImposition`**

Add a function:
```
function getEffectiveShortMargin(device, shortSide):
  if device.maxPrintableWidth defined:
    return max(device.minShortSideMargin, (shortSide - device.maxPrintableWidth) / 2)
  else:
    return device.shortSideMargin
```

Use this in `calcImposition` when computing `printableShort`.

**3. `src/lib/defaultData.ts` — Set Canon's dynamic margin fields**

Add `maxPrintableWidth: 314` and `minShortSideMargin: 6` to the Canon device entry. The existing `shortSideMargin: 18` stays as a display/reference value.

