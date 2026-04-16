

## Plan: Add EN/SR language toggle to Imposinator

Mirror the exact pattern from BiroGraf Book Cover Template — `LanguageContext` + `translations.ts` + a Globe-icon EN/SR pill in the header.

### 1. New files

**`src/lib/translations.ts`** — same shape as the cover-template version. Contains `Lang = 'en' | 'sr'`, an English dictionary, and a Serbian dictionary using the requested terms:

| English | Serbian |
|---|---|
| Spine | Rikna |
| Sawing | Šivenje |
| Perfect binding | Meki povez |
| Perfect binding + sawing | Meki povez + šivenje |
| Hardcover | Tvrdi povez |
| Saddle stitch | Klamovanje |
| Open binding | Slobodan povez |
| Bleed | Prepust |
| Book block / Book PDF | Knjižni blok |
| Cover | Korica |
| Cover calculation | Izračun korice |
| Cut marks | Cajtne |
| Outside cut marks | Spoljne cajtne |
| Lamination | Plastifikacija |
| Book block paper | Papir za knjižni blok |
| Signature sets | Tabaci (sveske) |
| Printing devices | Uređaji za štampu |
| Calculate imposition | Izračunaj montažu |
| Imposition | Montaža |
| Color Whisperer | Color Whisperer (kept as-is, brand) |
| Real block / Real cover | Stvarni blok / Stvarna korica |
| With lamination | Sa plastifikacijom |
| Try mixed orientations… | Pokušaj mešane orijentacije (kompatibilno sa giljotinom) |
| Values changed — recalculate! | Vrednosti promenjene — preračunaj! |
| Results for: | Rezultati za: |
| Hasta la vista, waste. | Hasta la vista, waste. (kept) |
| gsm | gsm (kept, as you noted) |

Strings in result tables, dialogs, suggestions, and PDF/CSV export buttons get keys too.

**`src/contexts/LanguageContext.tsx`** — identical to the cover template (provider, `localStorage` key `app_lang`, `useLanguage()` hook).

### 2. Wire the provider

**`src/App.tsx`** — wrap routes with `<LanguageProvider>` (same as cover template).

### 3. Header toggle

**`src/pages/Index.tsx`** header:
- Import `Globe` from `lucide-react` and `useLanguage`.
- Add EN/SR pill (Globe icon + two small Buttons, `default` for active, `ghost` for inactive) on the right side, next to the BiroGraf logo.
- Replace hard-coded strings (subtitle, tab labels, step titles, summary line, calculate button, info chips, mixed-orientation checkbox) with `t('…')` calls.

### 4. Translate child components

Each component receives no new props — it imports `useLanguage` directly. Components updated:
- `BindingSelector.tsx` — labels/descriptions for the 5 binding cards
- `CoverSection.tsx` — "Add cover", "Lamination", etc.
- `SignatureSection.tsx` — "Signature A/B", page count labels
- `PaperSelector.tsx` — "Add paper", "Thickness", column headers (gsm stays)
- `DeviceSelector.tsx` — "Add device", "Margins", "Paper sizes"
- `PdfImport.tsx` — "Drop PDF here", "Pages", file info
- `NumberInput.tsx` — only the externally-passed `label` prop (already translatable from caller)
- `ResultsSection.tsx` — section titles, table headers, "Best result", suggestion text
- `SheetVisualization.tsx` — legend ("Block", "Cover", "Waste"), spine ("Rikna" in SR)
- `SinglePaperCheck.tsx` — "Single paper check", labels
- `InkCoveragePage.tsx` — kept mostly English (it's the "Color Whisperer" tool); translate only the visible UI labels (upload, buttons, summaries). Generated PDF reports stay English (international Fiery workflow).

### 5. Out of scope (intentionally kept English)

- Exported PDF/CSV file contents (`pdfExport.ts`, `colorWhispererExport.ts`) — printing-house outputs and Fiery insertion strings stay English/technical.
- Brand text: "BiroGraf Imposinator", "Color Whisperer", "Hasta la vista, waste.", "gsm".

### Files touched

- **New:** `src/lib/translations.ts`, `src/contexts/LanguageContext.tsx`
- **Modified:** `src/App.tsx`, `src/pages/Index.tsx`, all 11 components in `src/components/` (excluding `ui/` and `NavLink.tsx`)

