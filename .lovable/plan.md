

## Plan: Add search filter and inline editing to paper types dialog

### What changes
In the "Manage paper types" dialog, add a search input at the top to filter papers by name/weight, and make each table row editable inline (click to edit, save on blur/enter).

### Changes — all in `src/components/PaperSelector.tsx`

**1. Add search filter**
- New `searchTerm` state
- Search input at top of dialog (before the table)
- Filter `papers` list by matching name or weight against the search term (case-insensitive)

**2. Add inline editing**
- New `editingId` state to track which row is being edited
- New `editDraft` state holding the draft values
- Clicking a row (or a pencil icon) enters edit mode — cells become `<Input>` fields
- On blur, Enter, or clicking a check icon: save changes via `onPapersChange` with updated values
- On Escape: cancel editing
- Add `Pencil` and `Check` icons from lucide-react

**3. Table row behavior**
- Non-editing rows: display text as before, with pencil + trash icons
- Editing row: show input fields for name, weight, thickness, with check + cancel buttons

