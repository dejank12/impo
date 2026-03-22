

## Plan: Move Paper Type Picker Before Signature Sets

### What and Why
The signature split calculation needs paper thickness, but the paper picker is currently buried inside the Cover section. Move it to its own step (after Binding) so users always select their book block paper — regardless of whether they enable cover calculation. The cover section then just has the enable checkbox (it reuses the already-selected paper for spine thickness).

### Changes

**1. New component `src/components/PaperSelector.tsx`**
Extract the paper type picker (dropdown + manage dialog) from `CoverSection` into its own component. Props: `papers`, `onPapersChange`, `selectedPaperId`, `onSelectedPaperChange`.

**2. Update `src/components/CoverSection.tsx`**
Remove the paper picker UI. Keep only the checkbox to enable/disable cover calculation. Remove `papers`, `onPapersChange`, `selectedPaperId`, `onSelectedPaperChange` props.

**3. Update `src/pages/Index.tsx`**
- Add a new step "Book block paper" (step 4, always shown after Binding) using `PaperSelector`.
- Renumber subsequent steps accordingly.
- CoverSection now only receives `enabled` and `onEnabledChange`.
- The `selectedPaper` is already in Index state and passed to SignatureSection and cover calculations — no logic changes needed.

