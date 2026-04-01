

## Plan: Add full cover dimension formulas to PDF export

### Problem
The PDF export only shows `Spine = (pages / 2) × paper_thickness` but doesn't show the full cover width/height calculation formulas per binding type.

### Changes: `src/lib/pdfExport.ts` (lines 175-186)

After the spine formula line, add the binding-specific cover dimension formulas:

**Perfect binding:**
```
Wr = 2 × Wpdf + Rt + 1 + 2 × bleed = 2 × 210 + 15.6 + 1 + 2 × 3 = 442.6 mm
Hr = Hpdf + 2 × bleed = 297 + 2 × 3 = 303 mm
```

**Perfect + Sawing:**
```
Wr = 2 × Wpdf + 1.15 × Rt + 1 + 2 × bleed = ...
Hr = Hpdf + 2 × bleed = ...
```

**Hardcover:**
```
Wr = 2 × (Wpdf - 4 + 10) + 1.15 × Rt + 4 + 2 × 20 = ...
Hr = Hpdf + 6 + 2 × 20 = ...
```

**Saddle Stitch:**
```
Wr = Wpdf + 2 × bleed = ...
Hr = Hpdf + 2 × bleed = ...
```

Also add lamination info if lamination > 0:
```
With lamination: Wr + 2 × lam = ... mm, Hr + 2 × lam = ... mm
```

### Implementation
- Add `lamination` to `ExportData` interface (passed from `ResultsSection`)
- Build a `describeCoverFormula()` function (similar to existing `describeBlockFormula()`) that returns formula lines based on binding type, substituting actual values
- Render each line after the spine calculation

