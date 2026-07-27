# CLAUDE.md — Imposinator

## What this is
An **imposition calculator** for Birograf Comp DOO (Serbian print shop, Zemun). Sole
developer/owner: **Dejan Kojić (dk)**. Answers "how many up fits on which sheet on which
machine, how much do I waste, how thick is the spine, how do I split signatures" — plus a
second tab that measures **ink coverage** from the actual PDF.

Tagline baked into the reports: *"Hasta la vista, waste."*

It is a **calculator, not an imposer.** It does not produce imposed print-ready PDFs — that is
**ImpoZilla**'s job (`C:\Users\dejan.kojic\Desktop\imposer-app`, the Kodak Preps replacement).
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
npm test         # vitest, 82 tests — MUST stay green
npm run lint
```

`.claude/launch.json` is configured for the browser preview pane (`imposinator`, port 8080).

Vite config carries load-bearing MuPDF-WASM settings — do not "clean up":
`optimizeDeps.exclude: ["mupdf"]`, `build.target: esnext`, `rollupOptions.external: ["fs","node:fs"]`.

Playwright is installed but is pure Lovable scaffolding — **no actual e2e specs exist.**

## Layout
```
src/
  pages/Index.tsx          # 869 lines — the whole Imposition tab + app shell
  components/
    InkCoveragePage.tsx    # the Color Whisperer tab (lazy-loaded)
    PdfImport.tsx  DeviceSelector.tsx  PaperSelector.tsx  CoverSection.tsx
    ResultsSection.tsx  SheetVisualization.tsx  SignatureSection.tsx
    SinglePaperCheck.tsx  SuggestionsList.tsx  BindingSelector.tsx
    ui/                    # stock shadcn — don't hand-edit
  lib/
    calculations.ts        # 709 lines — THE CALC CORE
    inkAnalysis.ts         # MuPDF CMYK pixel analysis
    pdfExport.ts           # jsPDF imposition report (localized)
    colorWhispererExport.ts# pdf-lib color/BW split + jsPDF analysis report
    pdfBoxParser.ts        # library-free raw-byte TrimBox/CropBox/MediaBox scan
    apfillImport.ts        # APFill .xls ink-coverage import (SheetJS)
    defaultData.ts         # REAL Birograf fleet + 79 real paper stocks
    types.ts  translations.ts (en/sr, 393 keys each)
  contexts/                # LanguageContext, ProfileContext (+ split hook files)
```
Routes are trivial: `/` → Index, `*` → NotFound. One page, two tabs.

## Domain essentials
**6 binding types** drive nearly every branch:
`perfect | perfect-sawing | hardcover | saddle-stitch | free-bind | spiral`

**n-up engine** — `calcImposition()` (`calculations.ts:334`). Tries portrait + landscape via
`fitCount()` (`:146`): `gutter === 0 ? floor(usable/page) : floor((usable+gutter)/(page+gutter))`
— gutters count only *between* productions, never at the edges.

**Waste** = `(sheetArea − usedArea) / sheetArea × 100`, measured against the **full physical
sheet**, and `usedArea` **ignores gutters** — so gutter space counts as waste. Know this before
"fixing" a waste number that looks high.

**Offset is special-cased** inside `calcImposition`: cols and rows are forced to
powers of two (`floorPow2`, folding validity), 1-up is rejected, oversize sheets short-circuit
to `[]`. **Mixed orientation is never offered for offset** — you can't fold it.

**Margins** — `getEffectiveShortMargin()` (`:123`) implements the Canon varioPRINT dynamic
margin: `max(minShortSideMargin, (shortSide − maxPrintableWidth)/2)`.
`getLongAxisMargin()` (`:132`) is **asymmetric for offset**: `gripperMargin + colorBarMargin`,
vs `2 × longSideMargin` for digital.

**Spine** = `(pages / 2) × paperThickness` (`calcSpineThickness`, `:39`).
**`defaultFlapWidth(w)`** (`:60`) = 50 % of block width snapped to nearest 5 mm.

**Signatures** — `calcSignatureSplit()` (`:633`): rounds pages up to ×4, picks set size 16/24/32
by page count, solves `setsA·S + setsB·(S+4) = totalPages`, shrinking `S` while a set exceeds
`maxThickness` (2 mm default).

**Calculation is explicit, not reactive** — `calculate()` (`Index.tsx:268`) runs on button press.
A staleness banner (`:754`) compares `lastCalcParams` to current inputs.

## Ink analysis (Color Whisperer tab)
- Renders with **MuPDF WASM** (`import('mupdf')`, lazy) at **150 DPI**, straight to a
  `DeviceCMYK` pixmap. Not pdf.js.
- **Ghostscript `inkcov` was tried and rejected** — black generation/UCR inflated K ~4× on
  RGB-source pages. Current K comes from the same CMYK pixmap and matches APFill within ~1 %.
  Do not reintroduce the gs path.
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
The **five** namespaced bases — `papers-v1`, `app_cover_settings`, `devices`, `paperSizes`,
`job-defaults` — are declared in **two places** (`ProfileContext.tsx:8-14` and `Index.tsx:38-42`)
and must be kept in sync. Rename migrates all five; delete removes all five and refuses to delete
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

## Tests
`npm test` = 82 passing. `calculations.test.ts` is the real one (78, incl. a 12×5 signature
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
`C:\Users\dejan.kojic\Desktop\` — `rk-bundle` (RK calc-engine clone, quoting),
`WO-app-dev` (Orderzilla, work orders), `imposer-app` (**ImpoZilla**, the real imposer).
Intended chain: RK clone (quote) → WO app (work order) → ImpoZilla (impose for press).
Imposinator is the estimating-side calculator that feeds the decision.
