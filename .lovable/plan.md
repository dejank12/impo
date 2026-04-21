

## Plan: Fix Ghostscript K over-reporting on RGB/color pages

### Symptom

| Page | Content | APFill K | Ours K |
|------|---------|----------|--------|
| 11 | BW image + text | ~match | ~match |
| 46 | BW image + text | 1.7% | 4.5% |
| 7–9 | Color images | low | much higher |

We're over-reporting K specifically on pages where bitmaps live in an RGB color space (or where color images undergo RGB→CMYK separation).

### Root cause

`inkcov` operates after Ghostscript's color pipeline. When a PDF page contains:

- **RGB images** (most "BW" scans are saved as 8-bit RGB, not grayscale) — GS converts RGB → CMYK using its **default sRGB → SWOP/Coated CMYK** profile, which applies aggressive **UCR/GCR**. This generates a K plate even from light grey RGB pixels.
- **Color images (sRGB)** — same conversion adds substantial K under saturated/dark colors via GCR.

Page 11 matches because its image is probably already grayscale (DeviceGray) → goes straight to K in both tools the same way.
Page 46's "BW image" is almost certainly RGB-encoded → APFill keeps it as light grey on K, GS pumps it through GCR and inflates K.
Pages 7–9 (color) — same GCR over-generation of K.

APFill, by contrast, uses a **K = darkness of pixel** model (or a no-GCR / minimal-GCR conversion), so RGB greys produce far less K.

### The fix — tune Ghostscript's color conversion to suppress GCR

Three concrete changes to `public/wasm/gs-worker.js`, ordered by likelihood of impact:

1. **Disable / minimize GCR + UCR** by switching default CMYK profile or by passing flags that force "no black generation" for non-K source content. Concretely add:

   ```
   -dOverrideICC
   -sDefaultRGBProfile=srgb.icc
   -sOutputICCProfile=default_cmyk.icc
   -dRenderIntent=1
   -dBlackPtComp=0
   -dKPreserve=0
   ```

   And the key one — force light/no GCR via a custom **transfer function** or by selecting a CMYK output profile with no black generation. The cleanest GS-native way is:

   ```
   -dColorConversionStrategy=/CMYK
   -dProcessColorModel=/DeviceCMYK
   -sColorConversionStrategyForImages=/LeaveColorUnchanged
   ```

   Setting `LeaveColorUnchanged` for images means RGB images are not separated into CMYK at all for ink-cov purposes — they're treated by their luminance only, much closer to APFill's behavior.

2. **Alternatively / additionally — pre-convert via grayscale path for K only**, while keeping the existing run for CMY:
   - Run `inkcov` once with `-sColorConversionStrategy=Gray` to get pure luminance-based K (matches APFill on greyscale-feeling content).
   - Keep MuPDF for true CMY (already working).
   - This sidesteps GCR entirely.

3. **If GS flags don't tame GCR enough**, fall back to the simplest model: **render the page to grayscale via GS (`-sDEVICE=pgmraw -sColorConversionStrategy=Gray`) and compute K = `(255 − pixel) / 255` averaged**. This is exactly what APFill effectively does for RGB-sourced black ink and will match its numbers on pages 11 and 46. We lose some "true K plate" purity for native CMYK pages — acceptable trade-off given current overshoot.

### Recommended path

Start with **option 1** (the GS flag tuning) as a single-line change. Re-test against `book.pdf`. If pages 7/8/9/46 still over-report by >0.5%, escalate to **option 3** (grayscale luminance render) — it's the model APFill effectively uses and will give the closest match across the board.

### Files touched

- `public/wasm/gs-worker.js` — add color-conversion / GCR-suppression flags to the `gs` argv.
- `src/lib/gsRender.ts` — no API change; bump internal version comment.
- `src/lib/inkAnalysis.ts` — no change unless we add a second GS pass for grayscale K.

### Validation

Re-run `book.pdf` and compare per-page against the uploaded `book_ap-cw_comparison.xls`:

- Page 11: stays matched.
- Page 46: target 1.7% ± 0.3%.
- Pages 7–9: within ± 0.5% of APFill.
- Pages 2/5/6/7 (text): K stays in current good range (no regression).

If option 1 doesn't land, switch to option 3 (grayscale luminance) in a follow-up — same file, different device + flags.

### Risk & rollback

- Tuning GS color flags is non-destructive — wrong flags either error out (worker reports failure → MuPDF fallback) or shift numbers, never crash the app.
- Single-file change in `gs-worker.js`; revert by removing added flags.

### Out of scope

- Replacing CMY pipeline (still MuPDF, still accurate).
- Spot colors.
- On-screen previews.

