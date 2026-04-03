

## Plan: Improve color space detection to handle ICCBased profiles

### Problem
Many print-ready PDFs use `/ICCBased` color profiles where the color space isn't named "CMYK" literally. Instead, the number of components (`/N 4` = CMYK, `/N 3` = RGB, `/N 1` = Gray) defines the space. Current regex misses these.

### Change

**`src/lib/inkAnalysis.ts`** — `detectColorSpace` function (lines 6-18)

Update detection logic to also check for ICCBased component counts:
- `/N 4` near `/ICCBased` → CMYK
- `/N 3` near `/ICCBased` → RGB  
- `/N 1` near `/ICCBased` → Gray
- Keep existing `/DeviceCMYK`, `/DeviceRGB`, `/DeviceGray` checks
- Priority order: CMYK > RGB > Gray > Unknown

