

## Plan: "Safe K-only candidate" suggestions in Color Whisperer

Add a heuristic that flags pages currently classified as **color** but where **C+M+Y total coverage is very low** (e.g. < 5%). These are likely candidates the operator could safely print as K-only — saving a color click on the press without visible quality loss.

### Where it appears
At the **top** of the per-page results table in `src/components/InkCoveragePage.tsx`, render a small advisory panel only when at least one such page exists:

```text
┌─────────────────────────────────────────────────────────────┐
│  💡 Safe K-only candidates                                  │
│  3 pages were detected as color but have very faint CMY     │
│  (< 5% combined). Consider printing these as K-only:        │
│  Pages: 13, 14, 15                                          │
│  Estimated savings: 3 color clicks                          │
└─────────────────────────────────────────────────────────────┘
```

The panel is dismissible (local state only, not persisted). Pages listed are also subtly highlighted in the detailed table (e.g. a small "K?" badge in the verdict column) so the user can locate them.

### Detection rule
For each page in `pageResults`:
- `isColor === true` AND
- `(cyan + magenta + yellow) < 5%` (threshold constant, easy to tune)
- → mark as `kOnlyCandidate: true`

Pure data derivation in the component — no changes to `inkAnalysis.ts` or `types.ts` needed. We compute the candidate list with a `useMemo` over `pageResults`.

### Threshold choice
- **5%** combined CMY is conservative — visibly faint, often just a logo tint or a thin colored rule.
- Constant lives at the top of `InkCoveragePage.tsx` so it's trivial to adjust later. (We can promote it to a user-configurable slider in a follow-up if you want.)

### Translations
Add 4 new keys to `src/lib/translations.ts` (EN + SR):
- `kOnlyCandidatesTitle` — "Safe K-only candidates"
- `kOnlyCandidatesDescription` — "{count} pages were detected as color but have very faint CMY coverage (< 5%). Consider printing these as K-only."
- `kOnlyCandidatesPagesLabel` — "Pages:"
- `kOnlyCandidatesBadge` — "K?" (table badge tooltip: "Faint color — K-only candidate")

### Files touched
- `src/components/InkCoveragePage.tsx` — advisory panel + per-row badge + memoized candidate list
- `src/lib/translations.ts` — 4 new keys × 2 languages

### Out of scope (can follow up)
- Auto-applying the override to sheet composition / PDF splitting
- User-configurable threshold slider
- Bulk "treat all candidates as K-only" toggle that re-runs `composeSheets()`

If you want any of those bundled in, say so and I'll add them before implementation.

