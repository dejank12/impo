## Snap mm + make Page size line pronounced

### 1. Snap near-integer mm (`src/components/InkCoveragePage.tsx`)
Add helper near the top of the component:
```ts
const snapMm = (mm: number) => {
  const r = Math.round(mm);
  return Math.abs(mm - r) <= 0.2 ? r : Math.round(mm * 10) / 10;
};
```
Use it at both aggregation sites (lines ~83–84 and ~177–178):
```ts
const wMm = snapMm((d.wPx / d.dpi) * 25.4);
const hMm = snapMm((d.hPx / d.dpi) * 25.4);
```
Result for the user's file: 460.1 × 640.1 → **460 × 640 mm**.

### 2. Make Page size more pronounced (lines ~1361–1369)
Replace the small muted line with a card-style emphasised row:
```tsx
{rundown.pageSize && (
  <div className="rounded-md border border-border bg-muted/40 px-3 py-2 flex items-center gap-2 text-sm">
    <span className="font-semibold text-foreground">
      {rundown.pageSize.mixed ? t('apfillPageSizeMixed') : t('apfillPageSize')}:
    </span>
    <span className="font-mono text-base font-bold text-foreground">
      {formatMm(rundown.pageSize.wMm)} × {formatMm(rundown.pageSize.hMm)} mm
    </span>
    <span className="text-xs text-muted-foreground ml-auto font-mono">
      {rundown.pageSize.dpi} {t('apfillDpi')}
    </span>
  </div>
)}
```
Where `formatMm` drops the trailing `.0` for whole millimetres:
```ts
const formatMm = (n: number) => (Number.isInteger(n) ? n.toString() : n.toFixed(1));
```

### Out of scope
Pixel display, dpi value, and APFill parser remain untouched. No translation key changes.