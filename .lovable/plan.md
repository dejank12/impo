
## Goal

On first load the app looks incomplete — only the PDF import step shows. Change it so the entire workflow (Bleed → Binding → Paper → Signature → Cover → Device → Results) is visible from the start, but greyed out and non-interactive until the user either imports a PDF or fills in the manual dimensions/pages form (both paths already set `pdfInfo`).

## Changes

**`src/pages/Index.tsx`** — Imposition tab body only:

1. Remove the `{pdfInfo && (<>...</>)}` gate that currently hides everything after the PDF Import step.
2. Wrap all downstream sections (Bleed, Binding, Book block paper, Signature sets, Cover, Print device, Calculate button, Results, Single paper check) in a single wrapper `<div>` that, when `!pdfInfo`, applies:
   - `opacity-50`
   - `pointer-events-none` (blocks clicks/inputs)
   - `select-none`
   - `aria-disabled="true"` and `inert` for a11y
3. Above that wrapper (only when `!pdfInfo`), show a small muted hint line: *"Import a PDF or enter dimensions above to unlock the rest of the app."* (localized via existing translation system — add one new key `unlockHint` in `src/lib/translations.ts`).
4. Keep the Calculate button's existing `disabled={!canCalculate}` logic — no change to calculation behavior.
5. Ink Coverage tab is untouched.

## Technical notes

- `pdfInfo` is already set by both the drag-and-drop path and the manual-entry path inside `PdfImport`, so the single `!pdfInfo` condition covers both unlock triggers the user described.
- `inert` on the wrapper cleanly blocks focus/interaction for all nested inputs, selects, and buttons without touching each component individually.
- Step numbers (`step++`) will keep counting correctly since sections are always rendered.
- No changes to calculation logic, state, or component APIs.
