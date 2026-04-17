

## Analysis of the discrepancy

### What APFill says (ground truth from your xlsx, 36 pages)

A page has **real color** only if C, M, or Y > 0 (K alone = black-and-white). Looking at your table:

| Type | Pages |
|---|---|
| **True color (any of C/M/Y > 0)** | 1, 5, 6, 7, 19, 21, 22, 23, 24, 36 → **10 pages** |
| **K-only (only K, no CMY)** | 2, 3, 4, 8–18, 20, 25–35 → **26 pages** |

Pages 19, 21, 22, 23, 24, 36 have *very tiny* CMY values (0.06–0.24%) — these are likely faint anti-aliased edges or near-black gray text rendered with a touch of CMY, not "real" color in a printer's sense. A human operator would probably treat them as K-only.

### What our Color Whisperer almost certainly says

Looking at `src/lib/inkAnalysis.ts`:

```ts
const THRESHOLD = 10;            // RGB channel difference
if (Math.abs(r-g)>10 || Math.abs(r-b)>10 || Math.abs(g-b)>10) colorPixels++;
ratio > 0.003                    // 0.3% of pixels = "color page"
```

We render at **72 DPI** to a canvas (so PDF.js converts CMYK→RGB first), then count pixels where RGB channels diverge by >10. A page is flagged color if >0.3% of pixels qualify.

### Three independent sources of discrepancy

**1. CMYK → RGB conversion happens before we measure**
PDF.js renders to an RGB canvas. A pure K page in the source becomes a desaturated gray on canvas — channels stay equal, so it's correctly K-only. But a page with even a *tiny* CMY tint (like p.19 at 0.1% C) gets converted to RGB where some pixels will have channel deltas >10. Our detector then asks "is >0.3% of the page like that?" — for a page with text covering ~5% of pixels, even a small chromatic tint can trip the threshold.

**2. Anti-aliasing of black text creates false color**
At 72 DPI, black text edges are anti-aliased. PDF.js's CMYK→sRGB conversion is not perceptually pure — black text rendered from CMYK K=100 often produces edge pixels with slight R/G/B imbalance (e.g. R=42, G=39, B=37). With our threshold at 10, those edge pixels usually pass. With a low text density they don't trip the 0.3% page threshold, but on text-heavy pages they can.

**3. The Volvo logo / icons**
Pages 1, 6, 7, 23, 36 contain the Volvo logo (silver/colored) and instrument-panel screenshots — these are legitimately color and APFill agrees. We almost certainly catch these too.

### Likely concrete result diff

| Page | APFill | Our app likely says | Why |
|---|---|---|---|
| 1, 6, 7, 23, 36 | Color | Color ✅ | Volvo logo / photos |
| 19, 21, 22, 24 | "Color" by APFill (tiny CMY) | Color ✅ | Both flag, agreement |
| 5 | Color (0.24% CMY) | K-only ❌ probably | Below our 0.3% area threshold after RGB conv |
| **2–4, 8–18, 20, 25–35** | K-only | **Some flagged as color** ❌ | Anti-aliasing of K text in CMYK→RGB at 72 DPI |

So the most likely symptom: **our app over-reports color pages on text-only K pages**, because we measure in RGB after a lossy conversion at low DPI.

### Where in the code the discrepancy is born

`src/lib/inkAnalysis.ts` lines ~38–75:
- `const DPI = 72` — too low; anti-aliasing dominates
- Renders to RGB canvas → information loss for CMYK source
- Measures RGB channel divergence, not actual CMY ink presence
- Single 0.3% area threshold treats faint tint = real color

APFill operates directly on the CMYK channel data in the PDF, so it sees true ink coverage per separation. We're approximating that from a rasterized RGB preview — fundamentally a different measurement.

### Plan to close the gap (no code yet — review first)

1. **Extract CMYK directly, not via RGB raster.** Use `pdfjs-dist` operator-list inspection or, better, parse content streams with our existing `pdfBoxParser.ts` approach to find:
   - Any `sc`/`SC`/`scn`/`SCN` calls with non-zero C, M, or Y
   - Any image XObject with `/DeviceCMYK` or `/ICCBased N=4` colorspace whose decoded sample has CMY > threshold
   - Any `/Separation` / spot color (treat as color)
   If a page only ever sets `K` (DeviceGray or CMYK with C=M=Y=0), it's K-only — period.

2. **Keep the raster pass as a fallback** for pages with images we can't decode cheaply, but raise DPI to 150 and tighten threshold to channel-delta > 20 with area > 1% to suppress anti-aliasing noise.

3. **Add a per-page debug column** ("max CMY ink %, K ink %, source: vector|raster") in the results table behind a "Detailed mode" toggle so you can compare against APFill row-by-row.

4. **Add an APFill-style mode toggle**: "Strict" (any CMY > 0) vs "Operator" (CMY > 0.5%) — matches how you'd actually decide at the press.

If you approve, I'll implement step 1 (vector CMYK scan) + step 3 (debug column) first — that alone should bring our results in line with APFill on this booklet. Step 2 only matters for image-heavy PDFs.

