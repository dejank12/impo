# Imposinator — Changelog

Version lives in `src/version.ts` (`APP_VERSION`). Bump it on every meaningful
change and add an entry here. Each portable build writes a versioned copy to the
Desktop (`Imposinator_app/Imposinator_versions/Imposinator_v<version>.html`)
plus the stable `Imposinator_latest.html`.

The header badge shows the version; hovering it shows the build date and commit,
which is what tells a stale portable file from a fresh one.

## v1.06 — 2026-09-24

- **Sewing shows the set spread, and lets you edit it** — on both tabs. Under
  the recommended split there is now an editable field holding the spread the
  way ImpoZilla states it: `16, 16, 16, 16, 20`. Reorder it, or type your own.
  Two rules are enforced on every keystroke: every set is a multiple of 4 (a
  sewn signature is folded sheets of 4 pages) and the sets must cover the whole
  book. A spread that breaks either one never becomes the plan — it falls back
  to the suggestion AND says which rule it broke. Surplus pages are reported as
  blanks.
- **The order now reaches the sheets.** Color Whisperer composes from the
  ordered list, so putting the 20-set first genuinely moves pages onto
  different press sheets — on the test book it took the colour sheets from 10
  down to 9. The split, the panel and the composition are resolved in one place
  (`src/lib/signatureSpread.ts`); each used to solve it separately.
- **Fixed: the exported report ignored every signature override.** It
  re-derived the bare recommendation, so it printed a split the user had
  already overruled on screen — including the device's thickness limit. It now
  quotes the plan in force and prints the ordered spread.

## v1.05 — 2026-09-19

- **Color Whisperer lists the pages, not just the sheets.** Next to each sheet
  list sits the page list that goes with it, in PitStop's own syntax
  (`3-4,7-8`), with a Copy button — the sheet numbers alone are useless at the
  prepress workstation. The pages come from the SHEETS, not from the per-page
  ink flags: one colour page turns its whole sheet colour and its partners ride
  along, so this is exactly what lands in the COLOR / BW split. The same two
  lists are now in the exported analysis PDF.
- **Fixed: saddle stitch could ask for pages that do not exist.** A 94-page book
  pads to 96 on the imposition, and the split export handed pdf-lib pages 95 and
  96. Page numbers past the end of the file are now clamped away everywhere.

## v1.04 — 2026-09-18

- **Choosing perfect binding always reports the singles check**, win or not.
  It had been checking all along but only spoke when singles came out ahead, so
  on a job where they tie the screen stayed empty and the check looked missing.
  When pairs hold, it now says so: *"Laid out singly the same pages give 4 per
  sheet against 4 in pairs, on 640 × 460. Pairs stay — they share the spine
  gutter and cut cleaner."*

## v1.03 — 2026-09-17

- **The alternative says what it would take.** It now also tries cut marks down
  to 0 and one millimetre off the bleed, so a layout that is out of reach at the
  current settings is offered with its conditions attached instead of staying
  invisible. 170 × 240 at the app's own defaults (3 mm bleed, 3 mm marks) now
  reads: *9 pages per sheet instead of 8 on 749 × 530 — needs cut marks 1 mm
  (now 3), and every page needs at least 9 mm of white at its edges.* Cut marks
  are asked for only as far as they must go — 1 mm survives rather than 0.
- The lead line names the sheet, which is not always the one the paired layout
  won on, and the quoted relief can no longer exceed the margin the press has.

## v1.02 — 2026-09-17

- **Perfect binding always weighs singles, across every sheet.** It used to ask
  only about the sheet the paired layout had already won on, and only on the
  margins in force. Both limits hid real work: 170 × 240 picks 750 × 520 for
  pairs (8 pages), while the 3 × 3 that beats it — 9 pages — lives on a 530 mm
  sheet and needs the machine margin. The app now searches all sheets, tries the
  margin the press could give back, and says what it found.
- **The condition is a number you can check.** When a layout needs the margin,
  the card quotes the least margin it actually needs and the white each page
  must carry (6.2 mm for that job at 2 mm bleed) — stated whether or not a PDF
  is loaded, so a job typed in by hand still gets the answer.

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
