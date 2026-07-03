Pass the perfect-bind cover flap settings to CoverLab via the "Open in CoverLab" link so the flap is applied automatically in the target app.

## Change

In `src/pages/Index.tsx`, inside `handleOpen` (the CoverLab launcher next to the spine calculation), append the flap params to the URL when `binding === 'perfect'` and `coverSettings.perfect?.flapsEnabled` is true:

- Add `flaps=1`
- Add `flap=<mm>` using the current width — either `coverSettings.perfect.flapWidth` if the user set one, or `defaultFlapWidth(pdfInfo.width)` as the fallback (matching what the inline UI already shows).

No other bindings send a flap. All existing params (`book`, `pages`, `w`, `h`, `t`, `bind`) stay unchanged.

## Technical notes

- Import `defaultFlapWidth` from `@/lib/calculations` in `Index.tsx` (already exported and used by `CoverSection`).
- Build the URL with `URLSearchParams` as today; only append the two flap keys inside an `if` guard so unrelated bindings stay clean.
- No changes to translations, types, or CoverSection.
