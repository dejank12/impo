# Hide misleading press-K banner when APFill is in use

The "K coverage is measured from a 150-DPI CMYK render…" banner is unconditional, but when APFill `.xls` is loaded the values come straight from APFill — no internal estimation runs.

## Changes

`src/components/InkCoveragePage.tsx`
- Wrap the existing `pressKBanner` Alert in `{!apfillOverride && (...)}` so it only appears when there is no APFill override.
- When `apfillOverride` is set, render an emerald confirmation banner in its place: text from `t('apfillAuthoritativeBanner')`.

`src/lib/translations.ts` — add to en + sr:
- `apfillAuthoritativeBanner`:
  - en: "Values are read directly from the APFill .xls — no internal estimation is being used."
  - sr: "Vrednosti se čitaju direktno iz APFill .xls fajla — interna procena se ne koristi."

No other logic changes.
