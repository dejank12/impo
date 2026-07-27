# Imposinator

Imposition calculator for **Birograf Comp DOO**. *Hasta la vista, waste.*

Works out how many pages fit up on which sheet on which machine, how much stock you waste,
how thick the spine is, and how to split signatures — then measures the actual ink coverage
of the PDF so you can route colour and mono pages to the right press.

It is a **calculator, not an imposer** — it does not output print-ready imposed PDFs.

## Two tabs

**Imposition** — load a book PDF (trim size is read from TrimBox/CropBox/MediaBox), pick bleed,
binding, stock, devices and cut marks, then calculate. You get pages-per-sheet and waste for
every device × sheet-size combination, plus cover geometry, signature splits, mixed-orientation
layouts, and suggestions for shaving bleed or cut marks to unlock the next step up in n-up.
Exports a full A4 report showing every formula with the real numbers plugged in.

**Color Whisperer** — renders each page to a CMYK bitmap and measures ink. Reports per-channel
density *and* inked area (an 8 % flat tint is 8 % density but 100 % area — different questions,
both answered). Splits the PDF into `_COLOR.pdf` / `_BW.pdf`, and emits a paste-ready Fiery
insertion string. Can take an APFill `.xls` as a cross-check.

## Supported bindings
Perfect · Perfect (sawing) · Hardcover · Saddle stitch · Free bind · Spiral

## Machines
Ricoh Pro C9500 · Ricoh Pro 8200S · Ricoh Pro 8300S · HP Indigo 150K ·
Canon varioPRINT 140 · KBA Rapida 105 (B1 offset)

Ships with 79 real paper stocks and their measured thicknesses. Devices, stocks and sheet sizes
are all editable in the app and saved per **profile** — so different operators (or a test setup)
keep separate fleets.

## Running it

```bash
npm install
npm run dev      # http://localhost:8080
```

```bash
npm test         # 82 tests
npm run build
```

No backend, no database. Everything runs in the browser; settings live in localStorage.

Stack: React 18 · TypeScript · Vite · Tailwind · shadcn/ui · MuPDF (WASM) · pdf-lib · jsPDF.
English and Serbian.

## Related

Synced with Lovable — see `CLAUDE.md` before making changes. Links out to **CoverLab** for
cover templates. Siblings: **ImpoZilla** (the actual imposer), **Orderzilla** (work orders),
**RK clone** (quoting).
