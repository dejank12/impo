

## Plan: Fix detached ArrayBuffer and Unknown color space bugs

### Bug 1: Detached ArrayBuffer
In `handleFile` (line 73), `pdfjsLib.getDocument({ data: arrayBuffer })` transfers the ArrayBuffer, making it unusable later. Fix: clone it with `arrayBuffer.slice(0)` before storing, so the stored copy remains valid for analysis.

### Bug 2: Unknown color space
The regex scan misses ICCBased profiles that don't contain literal "CMYK" text. Also the operator precedence in the `hasCMYK` check is wrong — `||` and `&&` need parentheses. Fix: add parentheses and also detect `/Separation` entries (spot colors imply CMYK workflow).

### Files to change

**1. `src/components/InkCoveragePage.tsx`** (lines 61-74)
- Clone the ArrayBuffer before passing to pdfjs: `const data = arrayBuffer.slice(0);`
- Store the clone in state, pass original to pdfjs (or vice versa)
- Also clone before passing to `detectColorSpace` to be safe

**2. `src/lib/inkAnalysis.ts`** (lines 6-18)
- Fix operator precedence: `const hasCMYK = /\/DeviceCMYK/i.test(text) || (/\/ICCBased/.test(text) && /CMYK/i.test(text));`
- Also clone the ArrayBuffer at the start of `analyzePdfColors` to prevent detach issues there too

**3. `src/lib/inkAnalysis.ts`** — `analyzePdfColors` (line 31)
- Clone data before passing to pdfjs: `pdfjsLib.getDocument({ data: new Uint8Array(data) })`
- Using `new Uint8Array(data)` creates a copy that pdfjs can transfer without affecting the original

