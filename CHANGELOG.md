# Imposinator — Changelog

Version lives in `src/version.ts` (`APP_VERSION`). Bump it on every meaningful
change and add an entry here. Each portable build writes a versioned copy to the
Desktop (`Imposinator_app/Imposinator_versions/Imposinator_v<version>.html`)
plus the stable `Imposinator_latest.html`.

The header badge shows the version; hovering it shows the build date and commit,
which is what tells a stale portable file from a fresh one.

## v1.01 — 2026-09-17

- **The singles alternative now sees the margin relief.** Applying a relief and
  then asking whether singles beat pairs compared the two on different margins,
  so the alternative lost a comparison it wins. 170 × 240 on a 750 × 530 Indigo
  sheet is exactly that job: 8 pages paired either way, 9 as 3 × 3 singles, but
  only once the machine margin is given back.

## v1.0 — 2026-09-17

First numbered release. Everything before this shipped unnumbered, straight from
Lovable; this is the point the app started saying what it is.

- **Version badge** in the header, with the build date and commit on hover.
- **Perfect binding imposes in pairs** — two pages, the second turned 180°,
  spine to spine with a fixed 4 mm gap (ImpoZilla's rule). It used to lay out
  one page at a time, like open binding.
- **Singles alternative.** A pair is rigid, so a strip too narrow for a second
  pair is wasted; where the same pages fit better laid out singly, the app says
  so and shows the layout. Offered on the same sheet, compared in pages, never
  chosen automatically.
- **Preview shows the sheet, not a diagram.** Every slot carries its production
  number, with the pages drawn inside it at trim size — a perfect pair shows its
  two pages and the spine between them, a folding spread shows its two halves,
  a single shows one page. Outer crop ticks sit in the margins.
- **Pack into the machine margin.** Measures the white margin on every page from
  a render (so an invisible white artefact cannot fake ink) and offers to hang
  the outer productions over the press's non-printable margin when the pages
  allow it. A few offending pages are named rather than allowed to veto the
  gain. Costs the outer crop marks on those edges.
- **Drop zones** on both tabs, with a working state that names the file and its
  size while a big PDF is read.
- **Color Whisperer no longer freezes** during analysis: the page loop yields,
  so the progress bar moves and shows elapsed and remaining time. Its exports
  show a spinner instead of looking dead.
- **Reports read properly in Serbian** — an embedded Liberation Sans subset
  replaced jsPDF's Helvetica, which could not encode č/ć/đ.
- **Portable single-file build** (`npm run build:local`): one self-contained
  ~18 MB HTML that runs from a double-click, like ImpoZilla_latest.html.
