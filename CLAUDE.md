# CLAUDE.md — Tabakomat (fork 3, was "Imposinator Proof")

> **This is FORK 3, "Imposinator Proof"** (v4.0+, 2026-12-02), at
> `D:\My-Claude-Apps\birograf\imposinator-fork3`, cloned from Imposinator Easy v3.2 (d21af20).
> No `origin`. Portable builds: `D:\My-Claude-Apps\birograf\imposinator-fork3-builds\Tabakomat_latest.html`.
> Renamed 2026-12-04: app **Tabakomat**, tabs **Detektiv za montažu / Detektiv za boje**
> (EN Imposition Detective / Color Detective; key `tabImposition`, `colorWhisperer`). Folder,
> package and localStorage keys keep the old names on purpose.
> Preview: `imposinator-proof` (port 8093) in `D:\My-Claude-Apps\.claude\launch.json`.
> Differences from Easy: `ResultsSection` takes `proofHeader` / `proofStrip` / `hideAdvisor`;
> the best sheet is drawn with `SheetVisualization rulers`; `ProofStrip` (one result per
> machine × sheet from `stripSheets`, computed in `calculate()` at STANDARD settings even
> while a sheet is pinned, + `advice.better` options) applies a `PackingChoice` directly —
> no apply dialog. `SinglePaperCheck` is no longer rendered. Palette tokens in `index.css`
> (cyan = primary, magenta = `--warning`, conditions only); fonts from `@fontsource/barlow*`.
> Color Whisperer has a `SheetMap` above the sides groups.
> **Coverage on the sheet (v4.2)**: `SheetCoverageCard` + `lib/sheetCoverage.ts` — page coverage
> × n pages × page area ÷ sheet area, for the chosen sheet and for HP's 750 × 530 (HP quotes
> coverage against it). Imposition type is ignored on purpose (dk). EPM per pixel in
> `measureCmykSamples`: min(100,C+K)+min(100,M+K)+min(100,Y+K) (GAMA workbook); neutral page → 3 × K.

> **Press sheets by colours (v4.24)**: `lib/pressSheets.ts` + `PressSheetsCard`. NOT `sheetSides.ts`,
> which is about book leaves. Page order per fill ('same' / 'stack' / 'order') is explained in the file
> header; the default fill must keep `sheets × repeats` equal to `runSheets` (test). Sewn / hardcover:
> `setsOk` in `InkCoveragePage` gates the card and the report until the operator confirms the sets.

# CLAUDE.md — Imposinator Easy (fork)

> **This is the EASY FORK** (v3.0+, 2026-11-25), at `D:\My-Claude-Apps\birograf\imposinator-easy`.
> The original Imposinator lives at `D:\My-Claude-Apps\birograf\imposinator` (GitHub
> `birograf-imposinator`, Lovable) and is NOT touched from here. This repo has **no
> `origin` yet** — it gets its own GitHub repo / Lovable project. Portable builds go to
> `D:\My-Claude-Apps\birograf\imposinator-easy-builds\ImposinatorEasy_latest.html`.
> Preview: `imposinator-easy` (port 8092) in `D:\My-Claude-Apps\.claude\launch.json`.
> Differences from the original: results are LIVE (an effect calls `calculate()` 120 ms after
> any input change — the explicit run is still the only producer); two-column layout;
> `AnswerCard`, `JobsPicker` + `lib/savedJobs.ts` (`easy-jobs` in localStorage), compare-row
> → `SinglePaperCheck` selection, Color Whisperer auto-runs. Both apps share `file://`
> localStorage when opened from disk, so keep stored formats compatible.
> Everything below is the original's notes and still applies unless it says otherwise.

# Imposinator (original notes)

## What this is
An **imposition calculator** for Birograf Comp DOO (Serbian print shop, Zemun). Sole
developer/owner: **Dejan Kojić (dk)**. Answers "how many up fits on which sheet on which
machine, how much do I waste, how thick is the spine, how do I split signatures" — plus a
second tab that measures **ink coverage** from the actual PDF.

Tagline baked into the reports: *"Hasta la vista, waste."*

It is a **calculator, not an imposer.** It does not produce imposed print-ready PDFs — that is
**ImpoZilla**'s job (`D:\My-Claude-Apps\birograf\impozilla\imposer-app`, the Kodak Preps replacement).
Do not confuse the two.

## Lovable sync — READ THIS FIRST
This repo is **two-way synced with Lovable** via GitHub.

- GitHub: `https://github.com/dejank12/birograf-imposinator`, branch `main`
- Lovable commits land as `gpt-engineer-app[bot]` with messages like "Changes" / "Work in progress"
- **`git push` to `main` → Lovable pulls it in.** That is the delivery mechanism.

**Rules:**
1. **`git pull` before starting any work.** dk may have used Lovable's chat since last session.
2. Prefer doing all code changes here, treating Lovable as the preview/deploy surface. Editing in
   both places invites conflicts.
3. `.lovable/plan.md` (present in ZIP downloads, not in git) is the spec of the change Lovable
   **most recently shipped** — it is a record, *not* a pending to-do. Verify against the code
   before "implementing" it.
4. ZIP downloads from Lovable contain container leftovers that are correctly absent from git:
   `src/lib/gsRender.ts` (dead, zero importers) and `public/wasm/gs.*` (16 MB, abandoned
   Ghostscript path). Do not re-add them.
5. `core.autocrlf=true` — diffing a ZIP download against the repo shows *every* file as changed.
   Use `diff --strip-trailing-cr` or you will chase ghosts.

## Stack & commands
React 18 + TypeScript + Vite (SWC) + Tailwind + shadcn/ui. No backend, no database — everything
is client-side and persisted to **localStorage**.

```
npm install
npm run dev      # Vite on port 8080  (9300/5180 = WO app, 9400/5190 = rk-bundle — don't reuse)
npm run build
npm test         # vitest, 222 tests — MUST stay green
npm run lint
```

The repo lives at `D:\My-Claude-Apps\birograf\imposinator`.
⚠️ **Never put it under a path containing a space.** It sat in `…\lovable apps\…`
for a while and Vite 5.4 could not load a single module from there — the dev
server came up, served raw untransformed TSX, and the page stayed blank with
`Failed to load url /src/main.tsx`. Build and tests were unaffected, which is
why it went unnoticed. Renaming the folder fixed it.

`.claude/launch.json` is configured for the browser preview pane (`imposinator`, port 8080).

### Version
`src/version.ts` holds `APP_VERSION`, the same arrangement ImpoZilla uses: **bump it on
every meaningful change and add a CHANGELOG.md entry**. It drives the badge in the header
and the archived portable build (`Imposinator_v<version>.html`).

Next to it, `BUILD_STAMP` (date + short commit) is injected by both Vite configs and shown
when hovering the badge. The version alone cannot answer "am I running the newest one" —
a stale portable file carries the same version number as a fresh build, which is exactly
how a Desktop copy sat four days and two features behind without anyone noticing. The
stamp is `dev` under the dev server and falls back to `nogit` where git is unavailable
(Lovable's container, a ZIP download), never failing the build.

### Portable single-file build (`npm run build:local`)
Like ImpoZilla_latest.html: ONE self-contained `dist-local/index.html` (~18 MB), copied
to `D:\My-Claude-Apps\birograf\imposinator-builds\Imposinator_latest.html` plus a versioned copy in
`Imposinator_versions\Imposinator_v<APP_VERSION>.html` (same naming as ImpoZilla, so a
rebuild of the same version overwrites its archive on purpose). Double-click, no server, works offline (Google Fonts falls back
to system fonts). Config is `vite.config.local.ts`; the default `vite.config.ts` that dev
and Lovable use is untouched.

`file://` refuses fetch/XHR and cannot load a sibling worker file, so everything the app
would normally fetch is embedded, and the two fetch-based loaders are swapped by alias for
their `.local.ts` twins (`mupdfLoader`, `pdfWorker` — keep each pair's exports identical):
- **MuPDF WASM (10 MB → 13 MB base64)** lives in an inline `<head>` script that sets
  `globalThis.$libmupdf_wasm_Module = { wasmBinary }` — the hook MuPDF's wrapper passes to
  Emscripten. It MUST be a classic head script, not app code: with every dynamic import
  inlined into one chunk, `import('mupdf')` is no longer lazy and mupdf.js's top-level
  `await` runs at page load, before any app code could set the global. (First attempt set
  it from `loadMupdf()` → "both async and sync fetching of the wasm failed" at startup.)
  Consequence: the WASM compiles on every launch, Imposition tab included.
- **pdf.js runs on the main thread — no worker.** `pdfWorker.local.ts` imports the worker
  module into the bundle and sets `globalThis.pdfjsWorker`, pdf.js's documented hook for
  that ("Setting up fake worker" in the console is expected). The first portable build
  started a Blob module worker and handed it over as `workerPort`; opened from disk the
  worker never answered, and pdf.js only falls back to the main thread for a worker IT
  created — so `getDocument()` hung and the drop zone showed "Reading the PDF…" forever on
  a 144 kB file (2026-09-13). Imposinator only needs page counts and boxes from pdf.js;
  MuPDF does the rendering. Verified: import with zero `Worker` constructions.
- **Images** are imported modules (`src/assets/`), never `/public` paths — on `file://`
  `/x.png` means the drive root. `assetsInlineLimit` inlines them; `.wasm` is excluded so
  the glue's own `new URL("mupdf-wasm.wasm")` copy is not embedded a second time (that
  alone was 13 MB of dead weight: 31 MB instead of 18). `useRecommendedBuildConfig:false`
  on the singlefile plugin, or it forces "inline everything" back on.

- **Router**: `App.tsx` picks `HashRouter` when `location.protocol === "file:"`. Opened
  from disk, BrowserRouter sees the pathname `/C:/Users/.../Imposinator_latest.html`, matches
  only `*`, and the shop got "404 — Oops! Page not found" on launch (2026-09-13). Pinned by
  `src/App.routing.test.tsx`, which puts jsdom at exactly such a URL.

Verified by serving `dist-local/` and driving it: both tabs work, the only network
requests are Google Fonts and the injected test PDF. The Browser pane cannot open `file://`
itself, so the `file://`-origin specifics (localStorage persistence, blob module worker)
were verified on 2026-09-24 (v2.0) with Playwright driving the real Edge (`channel: 'msedge'`,
persistent profile): localStorage written from `file://` survives a full browser relaunch.
Traps in that harness: use `ctx.newPage()` (the profile's initial blank tab never loads), and
poll `waitForFunction` with `polling: 500` in a language-neutral way.

Vite config carries load-bearing MuPDF-WASM settings — do not "clean up":
`optimizeDeps.exclude: ["mupdf"]`, `build.target: esnext`, `rollupOptions.external: ["fs","node:fs"]`.

Playwright is installed but is pure Lovable scaffolding — **no actual e2e specs exist.**

## Layout
```
src/
  pages/Index.tsx          # 869 lines — the whole Imposition tab + app shell
  components/
    InkCoveragePage.tsx    # the Color Whisperer tab (lazy-loaded)
    FileDropZone.tsx       # drop target + file picker + "working" state (both tabs)
    PdfImport.tsx  DeviceSelector.tsx  PaperSelector.tsx  CoverSection.tsx
    ResultsSection.tsx  SheetVisualization.tsx  SignatureSection.tsx
    SinglePaperCheck.tsx  SuggestionsList.tsx  BindingSelector.tsx
    ui/                    # stock shadcn — don't hand-edit
  lib/
    calculations.ts        # 709 lines — THE CALC CORE
    whiteMargins.ts        # rendered-ink margins per page + the relief plan
    sheetGeometry.ts       # sheet/printable/page rects in mm — screen + PDF share it
                           #   `productionShape` says what one slot holds; the preview
                           #   draws the pages inside it (splitProduction in the component)
    inkAnalysis.ts         # MuPDF CMYK pixel analysis
    mupdfLoader.ts         # import('mupdf'); .local.ts twin = embedded WASM (portable build)
    pdfWorker.ts           # pdf.js worker by URL; .local.ts twin = main-thread pdf.js (no worker)
    pdfExport.ts           # jsPDF imposition report (localized)
    pdfFont.ts             # embedded-font install + text encoding for both reports
    reportFont.ts          # GENERATED: Liberation Sans subset, base64 (lazy chunk)
    colorWhispererExport.ts# pdf-lib color/BW split + jsPDF analysis report
    pdfBoxParser.ts        # library-free raw-byte TrimBox/CropBox/MediaBox scan
    apfillImport.ts        # APFill .xls ink-coverage import (SheetJS)
    defaultData.ts         # REAL Birograf fleet + 79 real paper stocks
    types.ts  translations.ts (en/sr, 393 keys each)
  contexts/                # LanguageContext, ProfileContext (+ split hook files)
  assets/                  # logos as imported modules (NOT /public — file:// safe)
```
`vite.config.local.ts` — the portable single-file build (see above).
Routes are trivial: `/` → Index, `*` → NotFound. One page, two tabs.

## Domain essentials
**7 binding types** drive nearly every branch:
`perfect | perfect-sawing | hardcover | saddle-stitch | free-bind | spiral | cut-flat`

**n-up engine** — `calcImposition()` (`calculations.ts:334`). Tries portrait + landscape via
`fitCount()` (`:146`): `gutter === 0 ? floor(usable/page) : floor((usable+gutter)/(page+gutter))`
— gutters count only *between* productions, never at the edges.

**Waste** = `(sheetArea − usedArea) / sheetArea × 100`, measured against the **full physical
sheet**, and `usedArea` **ignores gutters** — so gutter space counts as waste. Know this before
"fixing" a waste number that looks high.

**Offset is special-cased** inside `calcImposition` for FOLDED work (since v4.21 flat work — `isFlatWork(jobBinding)`: free-bind, spiral, cut-flat, and every cover — passes `flat` and takes any grid): cols and rows are forced to
powers of two (`floorPow2`, folding validity), 1-up is rejected, oversize sheets short-circuit
to `[]`. **Mixed orientation is never offered for offset** — you can't fold it.

**Margins** — `getEffectiveShortMargin()` (`:123`) implements the Canon varioPRINT dynamic
margin: `max(minShortSideMargin, (shortSide − maxPrintableWidth)/2)`.
`getLongAxisMargin()` (`:132`) is **asymmetric for offset**: `gripperMargin + colorBarMargin`,
vs `2 × longSideMargin` for digital.

**Perfect binding imposes in PAIRS** (2026-09-17, dk's rule, matching ImpoZilla's
`pairGapMm('perfect') = 4`): two pages, the second turned 180°, spine edge to spine edge
with 2 mm of bleed each — `PERFECT_SPINE_GAP_MM = 4` trim-to-trim, **fixed**, not a function
of the job's bleed (ImpoZilla clips the gutter bleed to 2 mm whatever the job carries). So
`calcRealDimensions('perfect')` = `2·w + 4 + 2·bleed`. It used to be a single page — any
"perfect ≡ single" assumption elsewhere is stale. `free-bind` and `spiral` stay single.

⚠️ `totalPagesPerSheet` is **productions per sheet face**, not pages — a pair or a spread
carries two (`pagesPerProduction`). Compare layouts in PAGES or a pair looks half as good
as it is.

⚠️ **Since v2.4 singles are part of the ordinary calculation for perfect binding** (dk,
2026-10-02): `calculate()` and `SinglePaperCheck` impose pairs AND singles on every sheet, tag
results with `pagesPerProduction` / `singles`, and `getBestResults` ranks by `resultPages`
(tie → pairs). Anything that draws or checks the best block must take the singles production
size when `result.singles` (Index's `layoutBlock`). The paragraph below is the older history.

**The singles alternative** — `calcSinglesOptions` (which wraps
`calcPerfectSinglesAlternative`). It **always returns a result for perfect
binding**, with `better` saying whether singles actually won: reporting only
wins made the check look like a missing feature on every job where pairs hold
(dk, 2026-09-18). A pair is rigid, so a strip
too narrow for a second pair is wasted; the same pages laid out singly sometimes fit more.
Compared on the SAME device and sheet as the paired best, in pages, and offered only when
it strictly wins (112 of 689 real device × sheet × trim combinations at the time of writing
— e.g. Indigo 580×430 with A6: 8 pages paired, 10 singly). Never chosen automatically: the
shop gives up the shared gutter, every page needs its own cut, and the spine takes full
bleed.

**Packing into the machine margin** — `whiteMargins.ts` + `MarginRelief` on
`calcImposition`. A digital press's margin is an IMAGING limit, not a transport one: if
every page is white there, the outer productions may hang over it. Relief is capped by the
device's own margin, and is **never applied to offset** — the gripper really does hold the
sheet. It costs the outer crop marks on those edges; dk: acceptable, "let's make it harder
for the guillotine guys".

⚠️ **Measure by RENDERING, never by walking the content stream.** ImpoZilla's `edgeScan.ts`
boxes everything *painted* (its own header: "it errs towards reporting"), so an invisible
white rectangle left by a normaliser counts as ink and the page reports zero margin — the
false positives dk kept hitting. `inkBounds` looks at rendered pixels at 36 DPI: white on
white puts no ink down. A test plants a full-page white rectangle and asserts it reads as
blank. (Not measured, and fine here: spot varnish or a white ink plate.)

**One bad page must not veto the gain.** Every page has to fit every slot, so the governing
white margin is the WORST page — one artefact page would otherwise cost a whole column.
`planMarginRelief` walks outwards (0 offenders, then 1, then 2…) and stops at the first
count that actually buys a better layout, then names the offending pages so the operator
can open them. `classifyBasis` refuses to offer anything when the PDF page is neither the
trim nor trim + bleed: the ink could not be placed against the trim edge honestly.

**Spine** = `(pages / 2) × paperThickness` (`calcSpineThickness`, `:39`).
**`defaultFlapWidth(w)`** (`:60`) = 50 % of block width snapped to nearest 5 mm.

**Signatures** — `calcSignatureSplit()` (`:633`): rounds pages up to ×4, picks set size 16/24/32
by page count, solves `setsA·S + setsB·(S+4) = totalPages`, shrinking `S` while a set exceeds
`maxThickness` (2 mm default).

**The spread is the authority, the split is its summary** (`src/lib/signatureSpread.ts`).
`calcSignatureSplit` answers with two sizes and two counts, which is enough to buy paper but
cannot say WHICH pages land in which signature — the shop sometimes wants the odd set first.
So the ordered list (`[16,16,16,16,20]`) is what everything downstream takes:
`composeSheets(pages, binding, signatureSizes: number[])`, the panel, the report.

⚠️ **Resolve it in exactly one place.** `planSignatures()` takes the pages, the A/B overrides
and the typed spread and returns `{recommended, split, impossible, spread}`; `SignatureSection`,
`Index.tsx` and `InkCoveragePage.tsx` all call it. They each used to re-solve the split on their
own, and the exported report re-derived the bare recommendation — so it printed a split the user
had already overruled on screen, at the wrong thickness limit.

**Two rules on a typed spread**, checked on every keystroke: every set is a multiple of 4 (a sewn
signature is folded sheets of 4 pages), and the sets must sum to at least the page count (surplus
binds as blanks). A spread that breaks either NEVER silently becomes the plan — `resolveSpread`
falls back to the suggestion and reports `problem` so the UI can say which rule broke.

**Calculation is explicit, not reactive** — `calculate()` (`Index.tsx:268`) runs on button press.
A staleness banner (`:754`) compares `lastCalcParams` to current inputs.

## Ink analysis (Color Whisperer tab)
- Renders with **MuPDF WASM** (`import('mupdf')`, lazy) at **150 DPI**. Not pdf.js.
- ⚠️ **Every MuPDF render is synchronous WASM, so the page loop MUST yield.**
  `analyzePdfColors` awaits `yieldToBrowser()` once per page. Without it the whole
  analysis is one task: React never paints, the progress bar stays frozen and the
  button keeps reading "Analyze ink coverage" until the end — measured 6.1 s of
  dead UI on an 84-page job, and minutes on a real image-heavy book. Use
  `yieldToBrowser` (MessageChannel), **not `setTimeout(0)`**: a hidden tab clamps
  timers to ~1/s, which would starve the run to one page per second when dk
  switches tabs. Same helper is awaited before the pdf-lib COLOR/BW split so its
  spinner paints. For the same reason the elapsed/ETA readout derives from the
  per-page progress timestamp, not from an interval — a timer-only clock froze at
  0:06 during a run that took 17 s.
- **Ghostscript `inkcov` was tried and rejected** — black generation/UCR inflated K ~4× on
  RGB-source pages. Do not reintroduce the gs path.

### Coverage figures (v2.7)
`summariseCoverage` (`src/lib/coverageSummary.ts`) is the ONLY place the averages are computed —
the screen's average card and the report both read it. Don't re-average in a component.

### Sheet sides: 4/4 · 4/1 · 1/1 (v2.6)
`classifySheetSides` (`src/lib/sheetSides.ts`) reads each composed sheet front/back: 4-page
sheets = outer pair front, inner pair back (same model as `composeSides`); 2-page leaves = lower
page front; a lone page = 4/0 or 1/0. A side is colour when any page on it is — so the
4-groups are exactly the COLOR split (test). The report (`exportAnalysisPdf`) takes a `t` and
the grouped rows; logos go through its `logo()` helper, which keeps the aspect ratio and embeds
each image once by alias — never `addImage` with a fixed w × h box.

### Two page lists, and only one of them is the one to print
`colorPages` / `bwPages` are the **per-page ink flags** — useful for judging the
file. What actually goes to press is the **sheet-derived** list
(`pagesOfSheets` in `src/lib/pageLists.ts`): one colour page turns its whole
sheet colour, so its partner pages ride along. That is the list shown beside the
sheet numbers, the list the Copy button puts on the clipboard in PitStop syntax
(`pitstopRanges` — ranges, commas, **no spaces**), the list in the exported
report, and the list the COLOR/BW split feeds to pdf-lib. Never quote the
per-page list where a page range for PitStop or an export is meant.

⚠️ **Clamp against the real page count.** Saddle stitch pads to a multiple of 4,
so a 94-page book has sheets carrying pages 95 and 96 — numbers with no page
behind them. `pagesOfSheets` filters them out; before it did, the BW split asked
`copyPages` for an index past the end of the document.

### The colour verdict comes from RGB chroma, never from the CMYK separation
Black generation / UCR / GCR are **rendering-intent decisions, not properties of the
document**: the same neutral black separates to K-only under one profile and to a
four-colour composite under another. So "is this page colour?" is asked of a **DeviceRGB**
render, as `max(R,G,B) − min(R,G,B)` (`measureRgbChroma`), *before* any separation. A grey
pixel is grey in every colour space. Density still comes from the DeviceCMYK pixmap.

Real numbers from the job that forced this (`28-pgs.pdf`, 2026-07-27): neutral pages peak at
a chroma of **5** (anti-aliasing noise), genuinely coloured pages reach **105–172**. The
threshold of 10 sits in that gap.

### ⚠️ The RGB-blending-group trap (PitStop leftover)
PitStop and Acrobat convert page CONTENT to CMYK but routinely leave the page's transparency
group blending in RGB:
```
/Group << /CS /DeviceRGB /S /Transparency /Type /Group >>
```
A conforming renderer must then composite that page **in RGB**, so clean `0 0 0 1 k` text
round-trips through RGB and comes back as composite black (C≈M≈Y≈K≈173/255). The file *looks*
CMYK and *measures* like RGB. Ghostscript (APFill's backend) does not take that route — which
is why APFill and Imposinator disagreed on such files, and why **all 28 pages of that job read
as colour when only 3 were.**

`normalizeBlendSpaceToCmyk()` repairs it **in memory before rendering** (sets `/CS`, does not
delete `/Group` — a soft mask elsewhere may depend on the group's semantics). The caller's
ArrayBuffer is untouched; there's a test asserting that.

Measured effect on that job — phantom CMY summed over its 25 neutral pages, and mean |ΔK| vs
APFill:

| | phantom CMY | mean \|ΔK\| |
|---|---|---|
| unrepaired | 69.02 | 1.246 |
| chroma classification only | 0 (clamped) | 0.644 |
| **blend space repaired** | **0.00 (genuinely)** | **0.199** |

Consequences worth remembering:
- **Take K from the CMYK pixmap, not the RGB render.** Deriving it from RGB reads ~15 % low —
  that was an interim workaround and removing it is what took ΔK from 0.644 to 0.199.
- **CMY is clamped to 0 on a chroma-neutral page.** After the repair it already measures 0,
  but the clamp still earns its place on files whose composite black comes from something we
  don't repair (ICC output intent, Form XObject groups — those are NOT handled).
- The repair is a **deliberate, flagged deviation** from spec compositing. The file is
  self-contradictory and RIPs disagree about it; this reading matches APFill and the operator's
  intent. The UI says so, in both languages.
- **Detect the group via MuPDF's object API, never a byte scan** — any PDF 1.5+ writer may put
  page dicts in a compressed `/ObjStm` where a regex over the file sees nothing. A test asserts
  the byte-scan approach misses the fixture.
- Known unexplained outliers on that job: pages **1, 2, 21** (ΔK 0.59 / 0.37 / 1.62). Page 1
  has an image XObject, 2 and 21 are text-only, so there is no single story. Not tuned away.
- **Density vs inked area are different quantities and both are reported.** An 8 % flat tint =
  ~8 % density but ~100 % area. `measureCmykSamples()` is pure and unit-tested; keep it that way.
- APFill `.xls` can override C/M/Y/K — deliberately **not** `inkedAreaPct`.
- WASM memory is managed by hand: `pixmap.destroy()` / `page.destroy()` / `doc.destroy()`.

## Three PDF libraries, three jobs — don't consolidate
| lib | job |
|---|---|
| `pdfjs-dist` | page **count** only (+ `page.view` size fallback) |
| `mupdf` | CMYK pixmap rendering for ink coverage |
| `pdf-lib` | page surgery (`copyPages`) for the COLOR/BW split |
| `jspdf` | generating the two report PDFs |
| `xlsx` (SheetJS, CDN tarball) | reading APFill `.xls` |

`pdfBoxParser.ts` is **deliberately library-free** (raw `latin1` regex scan) because pdf.js's
`pageDict` API is unreliable for TrimBox. It skips degenerate boxes (<5 mm / >5000 mm) — a
real-world guard against `[0 0 0 0]` placeholders.

⚠️ **Scan the box BEFORE calling `getDocument`.** pdf.js takes ownership of the ArrayBuffer it
is handed and detaches it; `extractPageBox` then reads zero bytes and silently falls back to
`page.view`. The Color Whisperer tab reported a 166 x 246 MediaBox for a file whose TrimBox is
160 x 240 for exactly that reason (fixed 2026-08-13). Pass `arrayBuffer.slice(0)` to anything
that consumes the buffer, and never rely on the original after pdf.js has seen it.

## Export guard rails (v2.0) — `src/lib/exportGuard.ts`
Every download goes through `useExportGuard()` (`components/ExportGuardDialog.tsx`):
`guard(issues, go, okDetail)` downloads straight away with a "Checked: …" toast when there are
no issues, and otherwise shows them with Cancel / Export anyway. Rule: **re-derive, never ask
the producer.** `checkColorSplit` (pages 1..n in exactly one split, analysis covers the file,
printed range text expands back to the list), `verifySplitOutput` (re-opens the pdf-lib bytes:
page count + each page's MediaBox against its source page), `checkImpositionReport` (stale vs
`lastCalcParams`, `used = cols × production edge` with the size the report prints, up = cols ×
rows, waste 0–100, spine, signature spread). A new export must be wired through the guard.
`lastCalcParams` does not capture lamination / cover settings / device mode; the geometry check
catches the first two through `wrCover`, device mode is not caught.

## Packing advisor (v2.1) — `src/lib/packingAdvisor.ts`
`adviseImposition()` runs in `calculate()` (explicit, like everything else) over the selected
devices × sheets and lands in `PackingAdvisor.tsx`. Per sheet axis, `axisPlans()` picks for each
production count the FIRST that fits of: full (gap 2·bleed) → narrower (gap ≥ 2·MIN_CUT_BLEED_MM
= 2, no white needed) → margin → narrower+margin → trim (gap < 2, white ≥ MIN_WHITE_TRIM_MM = 3)
→ trim+margin. dk's rule: only as tight as it has to be. The full tier is pinned against
`calcImposition` on every real device × sheet by a test; keep it that way.
- ⚠️ **Gains are judged per sheet** (`sheetBaseline`). Ranking against the global best
  (B1 KBA, 16 up) hid every digital gain; the first live run showed an empty list.
- White conditions are per PAGE edge: side = fore-edge for pair/spread (odd page right, even
  left), both sides for a single; head/foot = min(top, bottom). Portrait: sheet X meets the page
  sides; landscape swaps. Relief white = relief − bleed + 1 (the singles check's formula).
- Offset (or any gutter > 0) is only ever the full tier via `calcImposition`; mixed is full
  bleed, no margin.
- The white-margin scan lives in `hooks/useWhiteMarginScan.ts`, shared by the advisor and
  `WhiteMarginOffer`; it resets when the PDF, trim or bleed changes.
- Not in the exported report yet.

## "Use this" and the v2.2 GUI
- ⚠️ **An applied option is SETTINGS, never a separate result** (ImpoZilla's Apply). `Index.tsx`
  keeps `packing` (a `PackingChoice` + the settings it replaced); `calculate()` pins the block to
  its machine × sheet and passes its gaps/relief to `calcImposition`. Covers keep the whole
  selection. The advice is always computed from the STANDARD settings (`packing.prev`).
- Results carry `gutterH/gutterV` (signed gap between BLEED boxes: trim gap − 2·bleed, negative
  = narrower than full bleed) and `relief`. `layoutSheet`, `calcInterGaps`, the export guard and
  the report read them, so they are never re-derived. Gaps are quoted trim to trim
  (`gap + 2·bleed`) wherever an operator reads them.
- `choiceFromOption` / `calcWithChoice` round trip is pinned by a test over the real fleet;
  any new option kind must pass it.
- Theme: `src/lib/theme.ts` (`imposinator-theme`, `.dark` + `data-theme` on <html>), tokens in
  `index.css` = ImpoZilla's two schemes mapped onto the shadcn variables. Use tokens
  (`text-success`, `text-warning`, `bg-primary/5`), not hard-coded colours, in new UI.
- Removed: `WhiteMarginOffer.tsx` (the list + shared scan hook replace it), block
  `SuggestionsList` and the singles panels. `calcSinglesOptions` /
  `calcOptimizationSuggestions` remain (cover tips, tests).

## Paper catalogue fingerprint (v2.0) — `src/lib/paperCatalog.ts`
`catalogFingerprint(defaultPapers)` is computed at runtime, so a Lovable edit to `defaultData.ts`
needs no manual version bump. Each profile stores the fingerprint it last reconciled with
(`papers-catalog::<profile>`). `PaperCatalogNotice` shows only when that differs AND
`diffCatalog(saved, shipped)` is non-empty (a list equal to the catalogue is stamped silently).
Nothing is overwritten unasked: the operator ticks papers, `applyCatalog` replaces them in place
and appends new ones. Consequence: a default paper the operator deleted comes back as "new"
until they choose Keep my list.

## Real shop data (`defaultData.ts`)
6 real machines: **Ricoh Pro C9500** (`d1`, color), **Ricoh Pro 8200S** (`d1b`, mono),
**Ricoh Pro 8300S** (`d1c`, mono), **HP Indigo 150K** (`d2`, per-mode margins),
**Canon varioPRINT 140** (`d4`, dynamic margin, `maxPrintableWidth: 314`),
**KBA Rapida 105 B1** (`d5`, the only `kind: 'offset'`).

79 real paper stocks with measured thicknesses, Serbian trade names (kunmat / kunsilk / kunsjaj /
samoa / offset / triplex / chromolux). Some are digital-only (no KBA).

⚠️ **Paper IDs are positional** — generated by a module-level counter (`let _id = 0`, `:3`).
Reordering `defaultPapers` silently renumbers every ID that users have persisted in localStorage.
**Append, never insert.**

⚠️ **Ghost device `d3`** (removed HP Indigo simplex) survives only as a runtime migration in
`Index.tsx:85`. There is a second non-trivial paper migration at `Index.tsx:71-106`.

## Profiles & i18n
`ProfileContext` gives multi-profile settings isolation, namespaced `` `${base}::${profile}` ``.
The **six** namespaced bases — `papers-v1`, `app_cover_settings`, `devices`, `paperSizes`,
`job-defaults`, `papers-catalog` — are declared in **two places** (`ProfileContext.tsx:8-14` and `Index.tsx:38-42`)
and must be kept in sync. Rename migrates all six; delete removes all six and refuses to delete
the last profile.

`translations.ts`: `en` and `sr`, **393 keys each, currently in sync**. `TranslationKey` is typed
off `keyof typeof translations.en`, so a missing `en` key is a compile error but a missing `sr`
key silently falls back to English. **Add both.** Serbian is real Serbian
(`imposition: 'Montaža'`, `colorWhisperer: 'Detektiv za boje'`).

jsPDF's Helvetica can't render Cyrillic — hence `transliterate()` in `pdfExport.ts:46`.

## Integrations
- **CoverLab** — the only outbound app link: `Index.tsx:675` opens
  `https://birograf-coverlab.lovable.app/?book&pages&w&h&t&bind` plus optional `flaps=1&flap=<mm>`
  (perfect binding with flaps only). Note `perfect-sawing` is sent as plain `perfect`.
- **APFill Ink Coverage Meter** — import-only (`apfillImport.ts`).
- **Fiery** — the analysis report emits a paste-ready insertion string (`afterBwPage/insertCount/, …`).
- "Color Whisperer" is **not** an external app; it's this app's second tab.

## PDF reports — font and geometry

**Text.** jsPDF's built-in Helvetica encodes **cp1252 only**. `š ž Š Ž` live there;
`č ć đ Č Ć Đ` do not — and jsPDF silently re-encodes any string containing them as
UTF-16, which the cp1252 font draws as letter-blank-letter with the diacritic
dropped (`R a z m a k  i z m e  u  r e d o v a`). Both reports therefore embed
**Liberation Sans** (OFL, ships inside `pdfjs-dist`, metric-compatible with
Helvetica so nothing reflows), subset to Latin-1 + Serbian Latin by
`scripts/build-report-font.py` into the generated `reportFont.ts`. That module is
~210 kB of base64, so `installReportFont()` **dynamic-imports** it — its own
chunk, downloaded only on export. If the chunk fails, the report still renders
with Helvetica and ASCII-folded text (`pdfSafe`). Cyrillic is not embedded:
`toLatin()` transliterates it first. Never call `doc.text()` directly — go
through the report's `drawText`, or the fold/transliteration is bypassed.

**Geometry.** `sheetGeometry.ts` owns every sheet drawing, on screen and in the
PDF. `calcImposition` reasons about the sheet as `min(w,h) × max(w,h)` with
columns along the SHORT side (`orientation` describes the PAGE, not the sheet),
so the sheet is always drawn short-side-horizontal. Drawing a 680×480 stock
680 wide while gridding a 480×680 sheet is what used to push productions off
the sheet and over the report text. Productions sit per the model
`calcInterGaps` reports — since v2.5 ImpoZilla's symmetric rule (its layout.ts
`distribute`): each production centred in its own band (leftover → 2N units, one
at each outer edge, two between neighbours); a chosen gutter (`result.gutterH/V`)
stays exact with the block centred; a lone production centred. The old model
(flush to the edges, all leftover between) put 2 × 2 singles in the corners. Mixed follows ImpoZilla's rule
(its `src/lib/mixed.ts`): shared-axis slack ÷ 4, each zone allocated
`content + 2g` and centred in it, so the assembly is centred with a 2g gap at
the guillotine instead of both blocks jammed against opposite margins.

Inside a zone the same rule applies across the PERPENDICULAR axis, generalised
to N productions (`bandDistribute`, dk's spec 2026-08-12): **N productions split
the slack into 2N units — one unit at each outer edge, two units between each
pair.** 2 productions of 285 mm down 750 mm → 45 / 90 / 45; 3 of 205 mm →
22.5 / 45 / 45 / 22.5. Along the cut axis productions butt, because that zone is
allocated exactly its content and its slack is already at the edges and in the
cut gap. The bands are measured over the PRINTABLE area, not the raw sheet, so
nothing can land in a device margin — an edge distance quoted from the sheet
edge is therefore `margin + unit`.

⚠️ The mixed renderers read their inter-production gaps from `layoutMixedSheet`,
**not** from `calcMixedInterGaps` — that function bounds each zone by
`splitPosition`, which the centred layout no longer matches, and it happily
reports a negative "gap" when the cut-mark allowance does not fit (a `-6.0 mm`
gap was on screen next to a drawing whose rows were touching). The layout
reports 0 there and raises `tight`, which the UI and the report show as a
warning. `calcMixedInterGaps` is still exported and unchanged; nothing renders
from it.

## Tests
`npm test` = 102 passing. `calculations.test.ts` is the real one (84, incl. a 12×5 signature
accounting matrix). It fuzzes degenerate inputs (0, negative, NaN, Infinity) and asserts
invariants: integer cols/rows ≥ 1, `total === cols*rows`, `0 ≤ waste ≤ 100`, offset dims are
powers of two, page conservation in signature splits, `defaultFlapWidth(148) === 75`.

**Untested** (tread carefully): `calcOptimizationSuggestions`, `suggestNextPow2`,
`calcInterGaps`, `calcMixedInterGaps`, `validateOffsetJob`, and all of `pdfExport` /
`pdfBoxParser` / `apfillImport` / `colorWhispererExport`. MuPDF is never exercised in tests —
ink-analysis changes need manual verification with a real PDF.

## Loose threads
- `tryFit` (`calculations.ts:109`) is dead code, superseded by `fitCount`.
- `calcMixedInterGaps` (`:320`) uses raw `device.longSideMargin` instead of `getLongAxisMargin()`,
  unlike every other call site. Harmless today (mixed is digital-only), but it's an asymmetry.
- `console.log` left in the PDF-parsing hot path (`pdfBoxParser.ts:54`, `PdfImport.tsx:63,75,87`).
- Step numbers in the Imposition tab are dynamic (`let step = 1; … step++`) — they shift as
  conditional sections appear. Don't hardcode them in translations.
- Bundle warns >500 kB (index ~973 kB, InkCoveragePage ~944 kB). Not yet split.

## Working style (dk)
- dk is terse — "go", "works", "still", "ok" mean success/continue.
- dk works in **cmd, not PowerShell** (PS blocks npm.ps1).
- **Transparency principle**: wherever a derived value is shown, show the calculation with real
  numbers plugged in ("rikna = obim/2 × debljina = 120/2 × 0.098 = 5.88 mm"). `pdfExport.ts`
  already does this — match it in new UI.
- Verify before claiming done: `npm test` + `npm run build`, and check the browser preview for
  anything visual.
- State which files changed and whether a rebuild is needed.

## Sibling projects
`D:\My-Claude-Apps\birograf\` (all apps moved off the Desktop 2026-10-29) —
`rk\prenos-2026-08-07\rk-bundle` (RK calc-engine clone, quoting),
`impozilla\imposer-app` (**ImpoZilla**, the real imposer), `coverlab`, `hp-sheetsense`.
`WO-app-dev` (Orderzilla, work orders) was not on the Desktop at the move; location unknown.
Intended chain: RK clone (quote) → WO app (work order) → ImpoZilla (impose for press).
Imposinator is the estimating-side calculator that feeds the decision.
