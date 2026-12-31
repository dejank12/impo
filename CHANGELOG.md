# Imposinator — Changelog

Version lives in `src/version.ts` (`APP_VERSION`). Bump it on every meaningful
change and add an entry here. Each portable build writes a versioned copy to the
Desktop (`Imposinator_app/Imposinator_versions/Imposinator_v<version>.html`)
plus the stable `Imposinator_latest.html`.

The header badge shows the version; hovering it shows the build date and commit,
which is what tells a stale portable file from a fresh one.

## v4.31 — 2026-12-31

- Mixed orientation counts for the best layout on digital machines (dk): when turning some productions needs
  fewer sheets for the run, it is the answer, marked as mixed, with the best plain layout named beside it and
  in the strip. On a tie the plain grid wins. Also in the sheet table, the reports and the colour check
  (`mixedCandidate`, `ImpositionResult.mixed`). Offset is unchanged.
- "Manje klikova": when up to 10 % more big sheets saves at least a quarter of the sheets through the machine,
  that layout is offered beside the best (`fewerClicks`).

## v4.30 — 2026-12-30

- "Probaj drugi format tabaka" above the result: type a sheet size and the whole Imposition tab is calculated
  on it for the selected machines, without adding it to them (dk). `lib/trySize.ts`, `TrySheetSize.tsx`.
  A machine that cannot take the size gets it cut (dk: 1000 x 700 for a Ricoh is 3 x 700 x 330, 4 x 500 x 330…):
  every even cut down to about A4 is calculated and the one that needs the fewest BIG sheets for the run wins,
  within 2 % the one with fewer sheets through the machine
  (`cutsFor`, `bigSheets`, `wasteOfBigSheet`; `rankForRun` is unchanged for ordinary sizes). The size goes along to the colour check. It ends with "Vrati formate mašina", a new file, a
  saved job or "Novi posao", and is never stored.

## v4.29 — 2026-12-30

- Digital machines: šivenje, tvrdi povez and klamovanje now carry the same pages on every place of the sheet,
  like the other bindings (dk: a 628-page book, 4 spreads a side, is 157 sheets × 125 for 500 copies, not
  40 × 500). This changes the sheet and click counts of the Imposition tab and the starting choice of "Šta je
  na tabaku" in the colour check. Different pages are still used when they need fewer sheets (very short runs);
  on a tie the same pages win. Offset is unchanged.

## v4.28 — 2026-12-30

- Sewn and hardcover: two sets can differ by at most 4 pages (dk's rule). Changing one set moves the other
  (A from 20 to 16 makes B 20) to the neighbour that divides the book (`partnerSet`). A typed list or a saved
  pair that breaks the rule is refused with the reason, and the suggested pairs keep to it. Changing a set
  size now also clears a typed list, which used to hide the change.

## v4.27 — 2026-12-30

- The chosen layout goes to the colour check with one button under the proof (dk): the PDF, binding, run,
  machine, sheet and sets come along. In the app it opens the colour tab; in Tools-Shtek it opens Colorzilla
  (`lib/colourHandoff.ts`, `tsToColour` in Tools-Shtek's `ui/shelf.js`). The same file keeps its analysis.

## v4.26 — 2026-12-30

- Fix: on a plain http address (Mars) a sheet size, a machine or a paper could not be added, and the Copy
  buttons said "copied" without copying: the browser offers `crypto.randomUUID` and the clipboard only on
  https / localhost. `lib/plainHttp.ts` works on both; use it instead of the originals.
- The name of a new sheet size is optional ("660 x 480" is filled in from the size).

## v4.25 — 2026-12-30

- Press sheets by colours: the operator can pick the machine (dk). "Best" stays the default; a picked machine
  uses its own best sheet for the job, on screen and in the exported report.

## v4.24 — 2026-12-30

**Detektiv za boje: press sheets by colours** (dk: "app imagines imposition, and based on the colour of
each page and its position in the imposed sheets gives the number of each type of sheet"). A new section
and a new table in the exported report: how many imposed sheets are 4/4, 4/3, 4/2, 4/1, 1/1 …, which inks,
which sheets, and the count for the run. `lib/pressSheets.ts` puts every page on its sheet and side; the
number of sheets is the Imposition tab's own (`runSheets`, pinned by a test). What is on the sheet can be
changed: the same pages on every place, cut and stack, or page order.

**Sewn and hardcover: the set sizes must be picked or confirmed** before the press sheets are counted and
before the report is exported. The COLOR / BW split warns while they are not.

The older 4/4 · 4/1 · 1/1 section counts sheets of the BOOK, so it is now called "Listovi knjige".

## v4.23 — 2026-12-29

- Clearer descriptions for two bindings that count the same but are different products (dk: "i dont get it").
  Slobodan povez: "Slobodni listovi u korici, bez lepljenja". Samo sečenje: "Flajeri, memorandumi,
  plakati: samo se seku". English changed to match. No change in the calculation.

## v4.22 — 2026-12-29

- The field "Razmak krstića" is now "Prostor za krstiće" (EN: "Space for cut marks"), in the app and in the PDF report.
- "Tiraž" no longer shows "mm" beside the number.

## v4.21 — 2026-12-29

**New binding "Cut flat" (Samo sečenje), and no folding rule for work that is not folded** (dk:
210 × 297 on 700 × 1000, no bleed, gave 8 on the KBA instead of 9). On offset the columns and
rows were always cut down to powers of two so the sheet can fold, so 3 × 3 became 2 × 2 and the
turned 2 × 4 = 8 won. Cut flat, slobodan povez, spirala and every cover are cut, not folded:
they now take any grid that fits (`isFlatWork`), 1 up included. Meki povez, šivenje, tvrdi and
klamovanje keep the rule. Cut flat is loose sheets with no cover, so the cover section, the
spine and the signature plan are hidden for it.

A one-leaf job on the press is also counted in rounds now: 2 pp, 9 up, 500 copies = 56 sheets.
Counted per copy it was 500, with eight places empty. Longer offset jobs keep the per-copy
count, because rounds would need a plate set for every leaf.

## v4.20 — 2026-12-28

- **File names: Cyrillic and Mac accents too.** Same rule as ImpoZilla 3.0:
  Cyrillic letters become plain Latin, a letter stored with a separate caron
  is handled, and an all-caps word keeps DJ (ĐAK → DJAK).

## v4.19 — 2026-12-28

- **Plain letters in saved file names.** Every file the app saves (split
  COLOR/BW, analysis PDF) is named with s, c, z, dj instead of š, č, ć, ž, đ.
  The name hints on the page show the same.

## v4.18 — 2026-12-24

**The compare table and the strip quote the same sheets** (found on Mars right after 4.17). For
13 pp A4, meki povez, two-sided, 500 copies the strip said Indigo 640 × 460 = 875 sheets and the
table said 1,000. The table chose one layout per sheet by pages, pairs winning a tie; counted in
rounds, 7 singles need fewer sheets than 4 pairs (7 × 125 = 875 against 4 × 250 = 1,000). The
table now picks with `bestPerSheet`, which is `rankForRun`'s order: fewest sheets, then pairs,
then waste.

## v4.17 — 2026-12-24

**Sheets and clicks for single pages are counted in rounds of the set** (dk's calendar: 13 pp
one-sided, 10 up, 500 copies). The count was ⌈13 ÷ 10⌉ × 500 = 1000 sheets, as if every copy were
printed on its own two sheets with seven places empty. The shop prints one page on all 10 places
and cuts and stacks: 13 sheets give 10 complete sets (130 pieces), 50 rounds give 500 sets, so
13 × ⌈500 ÷ 10⌉ = 650 sheets. `runSheets` in `calculations.ts` takes whichever of the two needs
fewer sheets. The binding decides whether rounds are allowed (`countsInRounds`, dk): meki povez
(pairs too), spirala and slobodan povez are cut and stacked, so yes; šivenje, tvrdi povez and
klamovanje are folded signatures and keep the per-copy count, as does offset. A 100-page meki
povez at 4 pairs a face, two-sided, 500 copies: 25 × 125 = 3125 sheets, was 3500. The answer card, the compare table, the strip and the "best for this
run" ranking all read it; clicks follow the sheets. The card shows the calculation and a line
that says what a round is.

## v4.16 — 2026-12-24

**One preview for a mixed-orientation choice** (dk). Picking a mixed option in the strip drew
the mixed sheet above and, under the "You chose … mixed orientation" sentence, the plain grid
on the same sheet, which read as a preview that had not updated. The proof box now draws the
chosen mixed sheet (`MixedSheetVisualization plain`, 520 px); the comparison grid is gone from
the proof view.

## v4.15 — 2026-12-14

**Sheet sizes per machine come from real work orders** (dk). The list is taken from
`Tabaci-po-masinama-2026-12-14.xlsx`: the print sheet of 609 RNL orders in Pro.4.
Kept are the sizes printed at least twice:
- Ricoh Pro C9500: 438×318, 488×330, 700×330, 420×297, 640×290, 345×245, 940×330, 488×230
- Ricoh Pro 8200S / 8300S: 348×248, 428×303, 438×318, 428×297, 488×330
- HP Indigo 150K: 700×500, 750×530, 640×460, 705×520, 640×440, 640×480, 710×505, 610×430, 670×530, 720×510
- KBA Rapida 105: 1000×700, 880×640, 610×430, 700×500, 860×610, 640×440

Left out: one-off sizes, typos (488×30, 530×75), and the B&W 498×348 / 500×350 / 488×348, which are wider
than the Ricoh's 330 mm. The Canon is not in the export and keeps its list. A saved list is moved over once:
the old built-in sizes go and the new ones come in. Sizes you added yourself stay.

## v4.14 — 2026-12-13

**Machines and their papers are edited from the header.** A "Mašine i papiri" button next to
the theme switch opens the machine list (digital / offset, margins, modes) and, from each row,
that machine's paper sizes. The sidebar keeps only what the job needs: Select all, Simplex /
Duplex, and the machine checklist, now one machine per row (name, B&W / Duplex badge, margins
right-aligned) instead of two-column cards that wrapped every name in the narrow panel.

## v4.13 — 2026-12-13

- Colorzilla press: Tools-Shtek now asks where to save (Save As dialog in the original's folder). Closing that dialog is quiet, no error toast.

## v4.12 — 2026-12-13

**Colour tab: RGB grays and near-black text go to K only** (Tools-Shtek 2.14 does the work). The press box text and the
saved-file message now say so: "Crni tekst kao 100 % K (n). RGB sive samo u K (n)." Before, only pure RGB black was
kept as 100 K; RGB gray text, gray boxes and Word-style near-black text (35 31 32) became four-colour mixes, which
also turned black-only pages into colour pages on the RIP / EPM.

## v4.11 — 2026-12-13

**Colour tab reworked** (dk: "go for all improvements").
- **Answer first.** Results open with one card: colour / black-only / total sheets, the 4/4 · 4/1 · 1/1 counts, colour
  and black-only pages, and whether every black page can go to the black press. When a black page shares a sewn or
  stitched sheet with colour it says so ("8 of the 10 black-only pages are on black sheets; pages 29-30 share a sheet
  with colour pages (sheets: 7)").
- **Pages to save in gray, as a list you can change** (inside Tools-Shtek). Filled with the black-only pages; add a
  page the RIP or EPM would turn into CMY over one stray object, or drop one. Checks what you type (not a page,
  past the last page) and warns when a listed page has colour. *Sačuvaj sa ovim stranama u sivoj* saves those
  pages as K only, black text kept 100 % K, every other page exactly as it was; with RGB in the file the other RGB
  pages go to CMYK in the same file. *Vrati listu Colorzille* restores the suggestion.
- The press box sits right under that card instead of at the bottom.
- With a file loaded, the big drop area becomes one file row with **Promeni fajl** (and you can drop on it).
- Binding is one row of buttons; the description is the tooltip.
- APFill import is a small link.
- Serbian: "u sivoj", not "u grayu".

## v4.10 — 2026-12-13

**Colour tab: the colour-space badge no longer says "Unknown"** (dk). The badge next to the file name came from a
scan of the raw file bytes, which sees nothing when the PDF keeps its objects in compressed object streams (many
exported files do). It now reads those with MuPDF, including the colour operators in the page content, so such a
file shows CMYK or RGB. Any RGB wins over CMYK, since that is what needs attention. Inside Tools-Shtek the badge
also follows the Tools-Shtek RGB check, and the old RGB note is hidden while the "convert first" card is shown.

## v4.9 — 2026-12-13

**Colour tab: an RGB file is converted before it is counted** (dk). Inside Tools-Shtek (Colorzilla) the count no
longer starts on its own when the PDF has RGB pages: RGB pages would all count as colour, and RGB gray or black is
not pure K. A card names the RGB pages and offers **Pretvori u CMYK i proveri**: the RGB pages are converted with
the chosen press profile, saved next to the original as `_cmyk.pdf`, and that file is loaded and counted at once.
**Broji ovako kako jeste** counts the original anyway. Standalone Tabakomath (no converter) is unchanged.

## v4.8 — 2026-12-13

**Fix: the colour tab crashed on start** ("Cannot access … before initialization") when a PDF arrived
while the app was still loading, e.g. Colorzilla in Tools-Shtek opened after Tabakomath already had a PDF.
The colour page was loaded with `lazy()`; in the one-file build that module could be asked for before it
was defined. It is now a plain import.

**Ask before anything that can't be undone** (dk). *Poslovi* now has **Obriši** next to *Sačuvani* and next to
*Skorašnji*, to clear that section; it asks first and says how many jobs go. Removing one job asks too, and its
bin icon is always visible (it used to appear only under the mouse). *Novi posao* on both tabs asks before the PDF
and results go. One shared `ConfirmDialog` (Keep it / the action).

## v4.7 — 2026-12-13

**Renamed Tabakomath** (dk) — header, page title, reports and help title. Folder, build file
names (`Tabakomat_latest.html`) and storage keys stay as they were, so Tools-Shtek still finds it.

**For press: colour conversion (only inside Tools-Shtek).** Under the colour/black split, Detektiv za
boje shows which pages carry RGB and which are black only, with a press profile picker
(Birograf's PSO Coated v3 / PSO Uncoated v3 first, then the profiles installed in Windows), and three
buttons: *Save with RGB in CMYK*, *Save with black pages in gray*, *Both in one file*. The work is
done by Tools-Shtek's Python (`color_core.py`, ported from Birografinattor) with Ghostscript through
`window.parent.tsColor`; standalone Tabakomath has no bridge and does not show the card. Only the
listed pages are converted, the rest stay byte-for-byte; pure RGB black is kept as 100 % K (PitStop
showed such text as C84 M67 Y51 K96); black pages whose gray is built from CMY get a warning. Files
are saved next to the original as `<name>_cmyk.pdf`, `_kgray.pdf`, `_print.pdf` and put on the Shelf;
the toast offers *Check it* (loads the result back into Colorzilla). This is colour CONVERSION in
Tools-Shtek, not the rejected Ghostscript inkcov path: ink analysis is unchanged.

## v4.6 — 2026-12-10

**One button saves the colour and black PDFs into a folder.** Under the sheet map in
Detektiv za boje a card shows how many sheets go to colour and how many to K only (with the
pages), and "Sačuvaj oba PDF-a u folder…" asks for a folder and writes `<name>_COLOR.pdf`
and `<name>_BW.pdf` there. By sheet: a sheet is black only when both its sides are K only;
one colour page makes the whole sheet colour. Both files go through the export guard. Where
the browser cannot pick a folder (Firefox) the two files are downloaded. The two separate
Kolor PDF / CB PDF buttons are gone (dk: just one button); "Export analysis PDF" is now an
outline button so the save is the one primary action.

## v4.5 — 2026-12-07

**Both tabs keep their work, and each has "Novi posao".** Detektiv za boje used to lose its
PDF and analysis on every switch to Detektiv za montažu; it now stays mounted once opened.
"Novi posao" (New job) clears the PDF and the results — in montaža next to the job title, in
boje above the upload — while the settings (machines, paper, bleed, run) stay.

## v4.4 — 2026-12-07

**Detektiv za boje works out the best imposition itself.** Coverage on the sheet no longer
needs Detektiv za montažu to have been run first: with no imposition there for the same page,
the colour tab ranks every selected machine × sheet by the same rule (fewest sheets for the
run, pairs over singles, then waste) with the job's bleed, crop marks, run and simplex/duplex,
and the binding chosen in the colour tab. A result from Detektiv za montažu still wins when it
is the same page (it may be pinned or mixed).

## v4.3 — 2026-12-07

**Coverage on the sheet follows the best imposition.** Three rows by default: the PDF
page, the best imposition from Detektiv za montažu (machine, sheet and pages per side),
and HP max 750 × 530. The HP row uses the pages the Indigo itself gets on 750 × 530 (from
the same calculation, else a plain grid), not the imposition's count, so an offset
imposition no longer pushes 8 pages onto a sheet that holds 4. The imposition is used only
when both tabs have the same page size; any sheet can still be picked by hand.

## v4.2 — 2026-12-07

**Coverage on the sheet, in CMYK and EPM** (Detektiv za boje). Right after the analysis a
card shows the PDF page's coverage, the coverage on your sheet with the number of pages you
put on it, and the same ink against HP Indigo's largest sheet, 750 × 530 mm, the figure
HP reports. The imposition type does not matter: sheet = page × n × page area ÷ sheet area,
written out with the real numbers. The sheet defaults to the largest HP Indigo sheet and
the page count to what fits in a plain grid; both can be changed. A row whose pages do not
fit is marked.
- **EPM** (CMY only, black built from C + M + Y) is measured per pixel during the analysis:
  EPM = min(100, C+K) + min(100, M+K) + min(100, Y+K), the GAMA workbook's formula. The cap
  applies per pixel, so it is summed from the pixmap, not derived from page averages. A
  black-only page has EPM = 3 × K. With APFill figures only page averages exist, so the cap
  is applied to those.
- The analysis report gets an EPM column and the same three-row sheet table.
- Replaces the old "scale to sheet" panel that sat behind detailed mode.

## v4.1 — 2026-12-07

Version bump for everything since v4.0: paper thicknesses from the HP Indigo export
(+5 papers, 120g samoa 105 µm), the empty panel that no longer looks like a drop zone,
mixed orientation with less bleed (down to 1 mm) in the proof strip, and now:
- **Meki povez: mixed of single pages is in the strip too.** 205 × 295 perfect binding on
  Indigo 640 × 530: 5 single pages per sheet (mixed, bleed 2 mm, crop marks 0 mm) instead
  of 4. The answer card counts 1 page per production for it, not a pair.

## Mixed orientation with less bleed (2026-12-07, v4.0)
- The packing advisor now also tries mixed orientation with less bleed, in whole millimetres down to 1 mm (MIN_CUT_BLEED_MM), alongside smaller crop marks. Example: 205 × 295 on Indigo 640 × 530 gives 5 per sheet (1×2 + 1×3) at 2 mm bleed and no crop marks, against 4 in a grid.
- On ties it keeps more bleed before bigger crop marks.
- Mixed options are now tiles in the proof strip ("mixed orientation, bleed 2 mm, crop marks 0 mm"); picking one draws it, and the answer card says "Impose with 2 mm bleed per side instead of 3 mm."
- Empty results panel no longer looks like a drop zone; it points to the PDF box.

## Paper thickness refresh (2026-12-06, v4.0)
- Thicknesses updated from the HP Indigo 120K job export (Dec 2025 – Dec 2026): 14 papers changed (e.g. 300g kunmat 310→280 µm, 170g offset 180→145, 140g offset 140→125, 80g offset 85→90).
- 5 papers added (appended, IDs stable): 90g kunsilk, 300g GC1, 120g Munken Kristall, 120g Artelibris Bianco, 120g Classy Covers Bianco.
- Saved profiles see the catalogue banner and can take the changes over. Full table: `D:\My-Claude-Apps\birograf\paper-thickness.md`.

## v4.0 — 2026-12-02 — Imposinator Proof (fork 3)

A third app, cloned from Imposinator Easy v3.2: the proof on the light table.

- **The proof is the answer.** The best sheet is drawn large with dimension lines
  (sheet width and height, margin to the first production on every side), and one
  sentence under it says where and how it prints, with sheets for the run,
  clicks/impressions and waste set large.
- **Other ways to print it**: a strip of small proofs, one per machine first, then
  the next cheapest sheets, plus up to three tighter-packing options with their
  condition in magenta ("2 mm between pages, needs 7.5 mm white"). One click puts
  it on the proof; the numbers, report and CSV follow. No confirm dialog —
  "Back to best" undoes it.
- The sheet table and the packing list moved into two tabs under the proof (All
  sheets / Tighter packing); a table row also puts its sheet on the proof.
  The dropdown paper check (SinglePaperCheck) and the options fold are gone.
- **Said once**: the job bar is the job's title (file name large, one sentence of
  what it is); the drop zone becomes a file chip with Replace once a file is in;
  repeated headings removed.
- **Palette and type**: paper #F7F7F5, sheet white, ink #1C1E21, process cyan
  #0091D3 for actions and selection, process magenta #C2185B only for conditions
  and warnings, green/red for ok/error; dark scheme to match. Barlow for the
  interface, Barlow Condensed with tabular figures for numbers (embedded via
  @fontsource, no Google Fonts request). No ALL-CAPS labels, no "·"-joined meta.
- Serbian: spreads on the sheet are called **produkcije** (was "raširenja"), declined by count —
  1/5+ produkcija, 2–4 produkcije (`prodWord`) — on screen and in the PDF report.
- **APFill is an alternative source, not a check.** The drop zone takes the PDF (own
  engine, runs by itself); under it one line offers "Import APFill .xls" for a job
  already measured there, and its numbers are then used instead. The "matches APFill
  within ~1%" claims are gone; one plain line says where the numbers come from.
- **The best is named and explained**: the cheapest sheet carries a Best tag in the strip, the
  others show their difference (+1,500 sheets), and a line under the proof says why it wins
  (fewest sheets / pairs / less waste) or how a pick compares with it.
- **Clicks per colour**: digital clicks = sheets x sides x separations, with CMYK (4),
  EPM CMY (3) and K only (1) to choose (remembered, `proof-ink-mode`); offset stays
  impressions = sheets x sides. The answer and the table use it, and each figure shows its
  calculation with the job's numbers (`clicksForRun`).
- **Renamed to Tabakomat** (2026-12-04): tabs Detektiv za montažu / Detektiv za boje
  (EN Imposition Detective / Color Detective), header, page title, report footers.
  Portable build is now `Tabakomat_latest.html`. Folder and storage keys unchanged, so
  saved jobs and settings carry over.
- **Color Whisperer sheet map**: every sheet as a small leaf, front and back
  halves coloured four-colour / black / blank, above the 4/4, 4/1, 1/1 groups.

## v3.2 — 2026-11-25

- **One "best", and the same one everywhere.** dk: "why multiple best". An 18-page book
  fits whole on seven Indigo sizes, all 500 sheets, and every tied row said "best".
  "Best" now means the cheapest for this run, in one rule (`rankForRun`): fewest sheets,
  then pairs over singles, then least waste, then the smaller sheet. The answer card, the
  compare table and the report all use it. Tied rows sort by waste.
- **Fixed: the answer card ranked by pages per sheet**, which always crowns B1. That 18-page
  book went to the KBA at 24.5 % waste; it now goes to Indigo 680 × 490 (the same 500 sheets,
  10.2 % waste).
- **Fixed: the compare table picked each sheet's layout by counting productions,** so
  8 singles beat 4 pairs at the same 8 pages. It counts pages now, pairs winning a tie.

## v3.1 — 2026-11-25

- **Covers are drawn as covers.** A cover slot showed one book page floating in the middle
  of empty blue bands (dk: "explain image"). It is now drawn part by part:
  flap? | back | **spine** (tinted) | front | flap?, at their real widths (`coverShape`,
  the same arithmetic as `calcCoverDimensions`; a test pins that the parts add up to the
  cover for perfect, sawing, hardcover, flaps and lamination). The cover number sits on
  the front, and the figure reads "4 covers", not "4 spreads = 8 pages". Covers for
  saddle, free and spiral binding stay a single page.

## v3.0 — 2026-11-25 · Imposinator Easy (fork)

A separate app, forked from Imposinator v2.8 (`D:\My-Claude-Apps\birograf\imposinator`)
so the shop keeps the original while this one is tried out. dk: "make it simpler, easier,
more natural" — all eight ideas:

1. **No Calculate button.** Results follow every change, a beat after the last one.
2. **Drop the PDF and done.** Bleed is read from the PDF (TrimBox inside a bigger
   MediaBox) and said so. Rarely changed settings (bleed, cut marks, run size, mixed,
   machines) are folded into "Settings", with a one-line summary. A profile that never
   chose machines starts with all of them.
3. **One answer first.** An answer card: machine · sheet, layout, pages per sheet,
   sheets and clicks (impressions on offset) for the run, waste, and "N better
   options →". The options list is folded until asked for.
4. **Click a compare-table row** to open that machine × sheet (drawings + its options)
   instead of picking it from two dropdowns.
5. **Job on the left, answer on the right** on wide screens. Narrow screens stack them,
   with the answer first once a job is loaded.
6. **Saved and recent jobs.** Every job is remembered (last 8). "Save" keeps one by name.
   One click reopens binding, paper, bleed, cut marks, machines and run size (not the PDF
   bytes — drop it again for the white-margin check).
7. **Color Whisperer in one step.** The analysis starts as soon as the PDF is read.
8. **Shop terms + hover tips.** Cut marks are krstići everywhere (were "cajtne" in older
   strings), press sheets are tabaci, prepust (not napust), klamovanje; long explanations
   are ⓘ hover tips.

Fixed on the way (also present in the original):
- **Offset signature plan** counted a pair as one page: 15 signatures / 7,500 sheets where
  the job needs 8 / 4,000.
- **Sheets for the run** now count whole sheets per copy (120 pp at 16 per sheet = 8 sheets
  a copy). The answer card, the compare table and the signature plan agree.

## v2.8 — 2026-10-29

**Fixed: the report did not show the imposition the user picked.** A user picked
another option and the app said so, but the PDF did not follow. Checked by
exporting each kind of choice and reading the PDF back:
- **Mixed choice:** the report's headline was still the plain grid (2 × 2 = 4,
  52 % waste); the chosen mixed layout (6 per sheet) only appeared on page 2.
  The chosen layout now LEADS, as "Block imposition — your choice", and the
  grid follows as "For comparison". The same order applies on screen and in the CSV.
- **Every choice:** the section is titled "your choice" (not "Best"), and lists
  the chosen settings and the white the file must have.
- **Singles choice:** the block-size line printed the pair formula
  (`2 x 176 + 4 + 2 x 3 = 182`). It now reads `176 + 2 x 3 = 182`, laid out as
  single pages.
- **Pairs:** "2 x 2 = 4 pages per sheet" was 4 pairs; it now reads
  "4 pairs = 8 pages".
- **Fit calculation:** it now shows the formula the count used, with the gap:
  `floor((508 − 4) / (256 − 4))` for a chosen narrower gap. The offset gutter is
  handled the same way.
- **Mixed split:** the split position is taken from the drawn layout (it read
  182 mm next to a 223 mm drawing).
- **Paper-size check in the report:** the sheet is drawn with its own production
  size (singles were drawn as pairs).

## v2.7 — 2026-10-16

- **Ink coverage in the Color Whisperer report.**
  - A coverage section: average C, M, Y, K and total as tiles with meters, the
    same averages split into all / colour / black-only pages, and the heaviest page.
  - An appendix with every page's C, M, Y, K, total and inked area; the header
    repeats on each page and zeros are greyed.
- **One source for the averages:** `src/lib/coverageSummary.ts` (tested) feeds both
  the screen's "Average ink coverage" and the report, so they cannot disagree.

## v2.6 — 2026-10-16

- **Color Whisperer: sheet sides as 4/4 · 4/1 · 1/1** (asked for by users).
  Each sheet is read front / back: a perfect-bound leaf is odd page front, even
  page back; a saddle or sewn sheet carries its outer pair on the front and its
  inner pair on the back. A last leaf with nothing behind it reads 4/0 or 1/0.
  Every group shows its sheets, which side carries the colour for 4/1, and the
  pages with a PitStop Copy button. 4/4 + 4/1 + 4/0 is exactly the COLOR split
  (`src/lib/sheetSides.ts`, tested against the split on every binding).
- **The analysis report, redesigned.**
  - Header: Imposinator logo, title, file, pages, binding, date; Birograf logo top
    right.
  - Number tiles: sheets, colour, black only, 4/4, 4/1, 1/1.
  - A 4/4 · 4/1 · 1/1 table.
  - Colour-coded COLOR and BW blocks.
  - The Fiery guide as a real table kept on one page.
  - "Page n / N" footer. In the app's language (was English only).
- **Fixed: the Birograf logo was squashed.** Its 747 × 330 artwork was forced into a
  25 × 8 mm box, and the 903 × 742 robot into a square. Both are now placed by their
  real proportions.
- **Report size: 3.7 MB → 0.28 MB.** Each logo is embedded once, not once per page.

## v2.5 — 2026-10-02

- **Sheets are laid out symmetrically, the ImpoZilla way** (dk: "we always try
  to impose symmetrically, look at ImpoZilla"). Productions used to sit flush
  against the edges with all the leftover between them: 2 × 2 singles on 705 × 520
  stood in the four corners with 72 / 213 mm between them. Now every production
  is centred in its own equal band, ImpoZilla's `distribute` "auto": N productions
  split the leftover into 2N units, one at each outer edge and two between
  neighbours. A chosen narrower gap (options list) stays exact, and the whole
  block is centred. The drawing, the gap figures on screen and in the report, and
  the export checks all follow the same rule (pinned by tests).

## v2.4 — 2026-10-02

- **Perfect binding always weighs single pages** (dk: "it should always consider
  singles when meki povez is chosen"). The main calculation, the compare table and
  "Check specific paper size" try pairs AND singles on every sheet and rank them
  in **pages**; a tie goes to pairs (shared spine gutter, cleaner cut). Singles used
  to be only a side suggestion, never the result. 210 × 240, 3 mm bleed, HP Indigo
  705 × 520: 4 pages in pairs, **6 singly**, now the top answer for that sheet
  and labelled *· singles*. When singles win overall, the result says so: *Laid out
  as single pages: 6 per sheet …, against 4 at best in pairs*.
- Results carry `pagesPerProduction` / `singles`; `getBestResults` ranks by pages
  (`resultPages`). The drawing, the export guard and the report use the singles
  production size when singles won; the KBA power-of-two tip stays quiet then.
- Same job, Indigo only: the best is 750 × 520 in pairs, 3 pairs = 6 pages, an exact
  fit (3 × 246 = 738 mm of 738 printable) that the v2.2 rounding fix keeps.

## v2.3 — 2026-10-01

"Check specific paper size" made readable. dk: "I don't understand this", for
176 × 250 perfect binding on the HP Indigo 750 × 530.

- **Pairs are drawn as pairs.** The panel never told the drawing the binding, so
  each 362 mm pair slot showed one narrow page between two grey bands.
- **Pages, not just productions:** *Per sheet: 2 pairs = 4 pages* (also in the main
  result and the option cards) instead of *Per sheet: 2*.
- **Leftover space is called that.** More than 20 mm between productions reads
  *Free space between rows: 222 mm*, not *Gap between rows*, which looked like a
  measure to cut to.
- **The old tips are replaced by the options list for this sheet** ("Options on
  this sheet"), with drawings and **Use this**. On that job: *8 pages instead of 4,
  narrower gap (1 mm of bleed at each cut), cut marks 0 mm — needs nothing from the
  file*. The old tips cut the bleed everywhere and repeated themselves. The cover
  keeps its tips; the list covers the book block only.
- The white-margin scan is owned by the page now and shared by both lists.
- Mixed-orientation drawings in option cards are drawing-only, without their
  measurements.

## v2.2 — 2026-10-01

GUI rework (dk's items 1, 2, 3, 5, 6, 7 + theme). The state before it is tagged
`v2.1-before-gui` on GitHub, with `Imposinator_v2.1_before-gui.html` beside the
other portable versions.

- **One list of alternatives.** The singles check, the machine-margin offer and
  the block optimisation tips are gone as separate panels. The "every option" list
  covers all of them and now also tries **smaller cut marks** (down to 0, only as
  far as needed: 150 × 210 on SRA3 gives up 2 mm of marks, not 3).
- **A drawing on every option:** its own sheet, laid out by the same geometry as
  the main result.
- **"Use this", the ImpoZilla way.** Like its "💡 Suggestion → Apply", the option is
  never a separate result. A dialog first shows what will change
  (`Cut marks 3 mm → 2 mm`, `Gap between pages, across 6 mm → 2 mm`, machine /
  sheet, margin, singles, mixed, and the white the file must have). Apply then
  writes it into the settings and the ordinary calculation runs again: pinned to
  that machine × sheet, with those gaps. Drawing, report, CSV and export checks are
  therefore the ordinary result. A banner and the job bar say an option is in use;
  **Back to standard** restores the settings. A new file, bleed, binding or print
  mode drops the option, because its gaps are measured from the bleed.
- **Compare machines and sheets:** best layout per machine × sheet with pages per
  sheet, **sheets and clicks for the run** (⌈pages × copies ÷ pages per sheet⌉,
  × sides) and waste. Sortable, fewest sheets marked. The run size field now shows
  for every job, not only offset.
- **Job bar** fixed at the top: file, trim, pages, binding, paper, spine, bleed,
  cut marks, the option in use, and whether the results are current or stale, with
  Calculate right there.
- **Sums behind "Show calculation"** on each option; headline and conditions stay
  visible.
- **Light / dark theme, the same pair as ImpoZilla:** light = Fluent 2 (brand blue
  #0f6cbd, Segoe UI, 4 px corners), dark = shadcn/Tailwind zinc (Inter, 8 px).
  ☀/🌙 in the header, remembered per browser; light is the default.
- **Engine:** a result now carries its own gaps and machine-margin numbers, so
  every renderer lays it out as it was counted. Fixed on the way: a layout packed
  into the machine margin was drawn red as an overflow.
- **Fixed: an exact fit could lose a row.** `fitCount` floored 5.9999999 to 5, so
  an exact fit computed in floating point lost a whole row. Found by the new round-
  trip test (HP Indigo 750 × 520: 12 promised, 10 counted). It affected the main
  calculation too.
- **Round-trip test (ImpoZilla's "the engine is the oracle"):** every option on the
  real fleet, applied as settings and recalculated, must give at least what it
  promised, and exactly that for every option the list shows.

## v2.1 — 2026-09-25

- **Best imposition, every option: one list.** After Calculate, every selected
  device × sheet is tried: as bound, singles (perfect binding), mixed orientation
  (always now, no checkbox needed), a **narrower gap between pages**, the machine
  margin, and **trim to trim** as the last resort. Each option is only as tight as
  it has to be (dk's rule). Full bleed is kept wherever it fits, and the gap closes
  only when that buys another column or row, and only as far as needed:
  1. **Narrower gap:** at least 1 mm of bleed stays at every cut, so the file
     needs nothing. A5 on SRA3 at 3 mm bleed: 2 up → **4 up** with a 2 mm gap.
  2. **Machine margin:** as before, with the white it needs stated.
  3. **Trim to trim:** pages butt, one cut serves both. Needs ≥ 3 mm white on
     the butting edges; the cut must be exact.
- **Each gain is judged on its own sheet** ("8 instead of 4 on 640 × 460"), not
  against the biggest sheet in the fleet: B1 always carries more than SRA3, and a
  global comparison hid every real gain on the digital presses.
- **Shows its sums:** `2 × 148 + 1 × 2 + 2 × 3 = 304 mm of 304 mm printable`,
  plus how much bleed still prints when productions hang into the margin.
- **Conditions in millimetres of white, per page edge:** the fore-edge for a pair
  or spread, both sides for a single, head and foot. With no PDF they are for the
  operator to check by eye. With a PDF, **Check the PDF** scans it once (the scan is
  now shared with the machine-margin offer) and each option reads *"The PDF has
  it"* or names the pages that do not.
- Noise removed: a sheet no more than 10 % bigger that reaches the same pages
  with no harder conditions wins. The same layout on several presses (the three
  Ricohs) is listed once.
- Book block only; covers are not offered trim to trim. Nothing is applied:
  these change the cutting.

## v2.0 — 2026-09-24

- **Guard rails in front of every download.** Errors used to be found "the hard
  way, by noticing discrepancies". Now each export is checked first, and a file
  that would not match the screen stops at a dialog listing what is wrong
  (Cancel / Export anyway). A clean export goes straight through and a toast says
  what was checked. The checks live in `src/lib/exportGuard.ts` and re-derive
  every number another way instead of asking the code that produced it.
  - **Color Whisperer, COLOR / BW split:** every page of the file lands in
    exactly one split. Nothing is missing, nothing is in both, nothing appears
    twice, nothing sits past the end. No page is on two sheets, and the analysis
    covers the whole document. Then the file pdf-lib wrote is **re-opened** and
    checked: page count, and every page's size against its source page.
  - **Color Whisperer, analysis PDF:** the page lists printed in the report
    expand back to exactly the pages the split exports.
  - **Imposition, report PDF + CSV:** results from an older Calculate are
    refused, naming what changed since (bleed, paper, pages, devices…). Each best
    layout must re-derive: `used = cols × production edge` with the production
    size the report prints. Also checked: `up = cols × rows`, waste within 0–100,
    spine = pages/2 × thickness, every signature ×4 and covering the book.
    Verified live: change the bleed 3 → 5 without recalculating and the report
    is stopped: *"the layout uses 512.0 × 724.0 mm, but the production size in
    the report gives 2 × 260.00 = 520.0, 2 × 366.00 = 732.0 mm"*.
- **Paper catalogue changes now reach saved lists.** The paper list is saved per
  profile, so papers added or re-measured in `defaultData.ts` never reached anyone
  who already had a list. The shipped catalogue is now fingerprinted at runtime
  (nothing to bump by hand in Lovable). When it changes and your list differs, a
  banner says *"Paper catalogue: N new, M different from yours"*. **Review** shows
  each difference (`thickness: yours 0.2 → shop 0.085`) with a tick box. Nothing
  is overwritten without asking: a thickness you measured yourself stays until
  you tick it. Taken papers replace in place; new ones are appended. New per-profile
  key `papers-catalog`.
- **Checked: the portable file keeps its settings.** In Edge from `file://`, a
  value written by `Imposinator_latest.html` survived a full browser shutdown and
  relaunch, and so did every app key (profiles, papers, devices, job defaults).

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
