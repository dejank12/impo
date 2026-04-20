

## Plan: Add `manufacturer` column to paper types

### Data model

Add optional `manufacturer?: string` to `PaperType` in `src/lib/types.ts`. Optional keeps existing data and `localStorage`-persisted papers backward compatible (older entries simply render with an empty manufacturer).

### Default data

Update `src/lib/defaultData.ts` to tag built-in papers:
- "offset" papers → `manufacturer: 'Offset'` (or leave blank — see question below)
- "kun" papers → `manufacturer: 'Kun'`

(The "offset"/"kun" suffix is currently baked into the `name` field. With a dedicated column we can optionally drop the suffix from `name` for cleanliness, but that risks breaking user recognition — safer to leave names as-is.)

### UI: `src/components/PaperSelector.tsx`

1. **Manage dialog table** — add a "Manufacturer" column between "Name" and "Weight":
   - Display cell: plain text
   - Edit cell: `<Input>` bound to `editDraft.manufacturer`
   - Add row: a new `<Input placeholder="Manufacturer">` between name and weight
2. **Search** — extend `filteredPapers` to also match `manufacturer`.
3. **Select dropdown label** — change from `{name} — {weight}gsm ({thickness}mm)` to `{name} — {manufacturer ? manufacturer + ' · ' : ''}{weight}gsm ({thickness}mm)` so operators can disambiguate identical-spec papers from different mills.

### Translations

Add `manufacturer` key to `src/lib/translations.ts` (EN: "Manufacturer", SR: "Proizvođač").

### Other surfaces

Quick search for paper-name rendering elsewhere:
- `pdfExport.ts` — if it prints the selected paper, append manufacturer there too.
- `ResultsSection.tsx` / `SinglePaperCheck.tsx` — check whether they show paper labels and update format consistently.

### Files touched

- `src/lib/types.ts` — add `manufacturer?: string`
- `src/lib/defaultData.ts` — tag defaults
- `src/components/PaperSelector.tsx` — column, edit, add, search
- `src/lib/translations.ts` — 1 key × 2 languages
- `src/lib/pdfExport.ts`, `src/components/ResultsSection.tsx`, `src/components/SinglePaperCheck.tsx` — include manufacturer in paper labels where shown

### Out of scope

- A dedicated "Manufacturer" filter dropdown in the manage dialog (search box already covers it)
- Migrating existing `name` strings to strip the "offset"/"kun" suffix
- Grouping the Select dropdown by manufacturer

