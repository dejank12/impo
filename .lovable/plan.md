# APFill: trust as authoritative, flag low-CMY as borderline

Replace the current `> 0.05 %` cutoff (which silently demotes trace-color pages to K-only) with APFill-trusting rules.

## Classification rules (APFill only)

`InkCoveragePage.tsx` — `apfillRundown` memo + `handleAnalyze` APFill branch:

```
maxCMY = max(C, M, Y)
- maxCMY === 0          → K-only
- 0 < maxCMY ≤ 0.5 %    → Color  + Borderline (flag for manual check)
- maxCMY > 0.5 %        → Color
```

New constant at top of file:
`const APFILL_BORDERLINE_MAX_CMY_PERCENT = 0.5;`

Used in both the instant rundown classification and `handleAnalyze`'s APFill-authoritative branch (for the `isColor` decision and the reason string).

## Translation tweak

`src/lib/translations.ts` — update `apfillBorderlineHint` (en + sr) to:
- en: "APFill reports a trace of CMY (< 0.5 %) on these pages — worth a human glance before sending them to the color tray."
- sr: "APFill prijavljuje tragove CMY (< 0.5 %) na ovim stranicama — vredi proveriti pre slanja u kolor tabak."

## Out of scope

`analyzePdfColors` (non-APFill render path) keeps its existing logic.
