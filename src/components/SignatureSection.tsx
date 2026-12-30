import { useMemo } from 'react';
import { AlertTriangle, Layers, Lightbulb, RotateCcw } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import NumberInput from '@/components/NumberInput';
import { calcSignatureSplit } from '@/lib/calculations';
import { SignatureSplit } from '@/lib/types';
import { expandSplit, MAX_SET_DIFF, parseSizes, planSignatures, setThickness, solveIntegerSplit, summarizeSizes } from '@/lib/signatureSpread';
import { useLanguage } from '@/contexts/LanguageContext';

interface SignatureSectionProps {
  pages: number;
  paperThickness: number;
  overridePagesA: number | null;
  overridePagesB: number | null;
  onOverrideA: (v: number | null) => void;
  onOverrideB: (v: number | null) => void;
  /** Max single-signature thickness in mm (device-driven; defaults to 2). */
  maxThickness?: number;
  /** The user's typed spread ("16, 16, 20"); empty = follow the auto plan. */
  sizesOverride: string;
  onSizesOverride: (v: string) => void;
}

function findAlternatives(total: number, currentA: number, currentB: number, paperThickness: number, maxThickness: number): Array<{ a: number; b: number; setsA: number; setsB: number }> {
  const sizes = [4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48];
  const alts: Array<{ a: number; b: number; setsA: number; setsB: number }> = [];
  for (const a of sizes) {
    for (const b of sizes) {
      if (a === currentA && b === currentB) continue;
      if (b < a || b - a > MAX_SET_DIFF) continue; // no duplicates, no uneven pairs
      const thicknessA = (a / 4) * 2 * paperThickness;
      const thicknessB = (b / 4) * 2 * paperThickness;
      if (thicknessA > maxThickness || thicknessB > maxThickness) continue;
      const sol = solveIntegerSplit(total, a, b);
      if (sol && sol.setsA + sol.setsB > 0) alts.push({ a, b, ...sol });
    }
  }
  return alts.sort((x, y) => (x.setsA + x.setsB) - (y.setsA + y.setsB)).slice(0, 3);
}

const SignatureSection = ({
  pages,
  paperThickness,
  overridePagesA,
  overridePagesB,
  onOverrideA,
  onOverrideB,
  maxThickness = 2,
  sizesOverride,
  onSizesOverride,
}: SignatureSectionProps) => {
  const { t } = useLanguage();

  // One resolution, shared with whatever consumes the plan (the ink
  // composition, the report). The panel never solves the split on its own —
  // that is how the screen and the sheets used to disagree.
  const plan = useMemo(
    () => planSignatures({
      pages,
      paperThickness,
      maxThickness,
      overridePagesA,
      overridePagesB,
      sizesOverride,
      recommend: calcSignatureSplit,
    }),
    [pages, paperThickness, maxThickness, overridePagesA, overridePagesB, sizesOverride]
  );

  const recommended = plan.recommended;
  const { pagesA, pagesB } = plan;
  // One set is changed, the other follows (dk, 2026-12-30); a typed list would hide the change, so it goes.
  const pickPair = (a: number | null, b: number | null) => { onOverrideA(a); onOverrideB(b); onSizesOverride(''); };
  const impossible = plan.impossible;

  const alternatives = useMemo(
    () => (impossible
      ? findAlternatives(recommended.totalPages, pagesA, pagesB, paperThickness, maxThickness)
      : []),
    [impossible, recommended.totalPages, pagesA, pagesB, paperThickness, maxThickness]
  );

  // Thickness is a property of the sets in force, whoever chose them.
  const current: SignatureSplit = useMemo(() => {
    const warnings: string[] = [];
    const s = plan.split;
    if (s.thicknessA > maxThickness) warnings.push(`${t('setOf')} ${s.pagesA} ${t('pages')} ${t('pagesExceeds')} (${s.thicknessA.toFixed(2)}mm)`);
    if (s.setsB > 0 && s.thicknessB > maxThickness) warnings.push(`${t('setOf')} ${s.pagesB} ${t('pages')} ${t('pagesExceeds')} (${s.thicknessB.toFixed(2)}mm)`);
    return warnings.length > 0 ? { ...s, warning: warnings.join('; ') } : s;
  }, [plan.split, maxThickness, t]);

  // The ordered spread — what the bindery actually gets. The A/B numbers above
  // only propose it; this is where the user reorders or overrules it.
  const autoSizes = useMemo(() => expandSplit(plan.split), [plan.split]);
  const spread = plan.spread;
  const fieldValue = sizesOverride.trim() !== '' ? sizesOverride : autoSizes.join(', ');
  const typedSizes = parseSizes(fieldValue);
  const typedTotal = typedSizes.reduce((a, b) => a + b, 0);
  const distinctSizes = [...new Set(spread.sizes)].sort((a, b) => a - b);

  return (
    <div className="space-y-3">
      <div className="rounded-lg border bg-card p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Layers className="h-4 w-4 text-primary" />
          {t('recommendedSignatureSplit')}
        </div>

        {impossible ? (
          <>
            <Alert variant="destructive" className="py-2">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                {Math.abs(pagesA - pagesB) > MAX_SET_DIFF && <>{t('setSpreadTooDifferent')} </>}
                {t('cannotSplit')} {recommended.totalPages} {t('pagesIntoSetsOf')} {pagesA} {t('and')} {pagesB}
              </AlertDescription>
            </Alert>

            {alternatives.length > 0 && (
              <div className="rounded-md bg-muted/50 p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
                  <Lightbulb className="h-3.5 w-3.5" />
                  {t('tryTheseCombinations')}
                </div>
                {alternatives.map((alt, i) => (
                  <button
                    key={i}
                    className="block w-full text-left rounded-md px-3 py-2 text-sm font-mono bg-background border border-border/50 hover:border-primary/50 hover:bg-accent/50 transition-colors cursor-pointer"
                    onClick={() => {
                      pickPair(alt.a, alt.b);
                    }}
                  >
                    {alt.setsA} × {alt.a}
                    {alt.setsB > 0 && <span className="text-muted-foreground"> + {alt.setsB} × {alt.b}</span>}
                    <span className="text-muted-foreground"> = {recommended.totalPages} {t('pages')}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="rounded-md bg-muted/50 p-3 font-mono text-sm space-y-1">
              <div>
                <span className="font-semibold">{current.setsA} × {current.pagesA}</span>
                <span className="text-muted-foreground"> {t('pages')}</span>
                <span className="text-muted-foreground ml-2">({(current.pagesA / 4)} {t('sheets')}, {current.thicknessA.toFixed(2)}mm)</span>
              </div>
              {current.setsB > 0 && (
                <div>
                  <span className="font-semibold">{current.setsB} × {current.pagesB}</span>
                  <span className="text-muted-foreground"> {t('pages')}</span>
                  <span className="text-muted-foreground ml-2">({(current.pagesB / 4)} {t('sheets')}, {current.thicknessB.toFixed(2)}mm)</span>
                </div>
              )}
              <div className="text-muted-foreground pt-1 border-t border-border/50">
                {t('total')}: {current.setsA * current.pagesA + current.setsB * current.pagesB} {t('pages')}
                ({current.setsA + current.setsB} {t('sets')})
              </div>
            </div>

            {current.warning && (
              <Alert variant="destructive" className="py-2">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>{current.warning}</AlertDescription>
              </Alert>
            )}
          </>
        )}

        {/* Override controls */}
        <div className="flex flex-wrap gap-4 pt-1">
          <NumberInput
            value={pagesA}
            onChange={v => pickPair(v === recommended.pagesA ? null : v, null)}
            min={4}
            max={48}
            step={4}
            snap
            label={t('setAPages')}
            unit="pg"
          />
          <NumberInput
            value={pagesB}
            onChange={v => pickPair(null, v === recommended.pagesB ? null : v)}
            min={4}
            max={48}
            step={4}
            snap
            label={t('setBPages')}
            unit="pg"
          />
        </div>

        <p className="text-xs text-muted-foreground">{t('setPairRule')}</p>

        {/* The spread itself — editable, the way ImpoZilla states it. */}
        <div className="space-y-2 pt-3 border-t border-border/50">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="sig-spread" className="text-sm">{t('setSpreadLabel')}</Label>
            {sizesOverride.trim() !== '' && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 gap-1 px-2 text-xs"
                onClick={() => onSizesOverride('')}
                title={t('setSpreadResetHint')}
              >
                <RotateCcw className="h-3 w-3" />
                {t('setSpreadReset')}
              </Button>
            )}
          </div>
          <Input
            id="sig-spread"
            value={fieldValue}
            placeholder={t('setSpreadPlaceholder')}
            className="font-mono"
            onChange={e => onSizesOverride(e.target.value)}
          />

          {spread.problem ? (
            <Alert variant="destructive" className="py-2">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                {spread.problem === 'not-multiple-of-4'
                  ? t('setSpreadNotMultiple')
                  : spread.problem === 'too-different' ? t('setSpreadTooDifferent')
                  : t('setSpreadTooFew')
                      .replace('{total}', String(typedTotal))
                      .replace('{pages}', String(pages))}
                {' '}{t('setSpreadFallback')}
              </AlertDescription>
            </Alert>
          ) : (
            <div className="text-xs text-muted-foreground font-mono">
              <span className="font-semibold text-foreground">{summarizeSizes(spread.sizes)}</span>
              {' = '}{spread.sizes.reduce((a, b) => a + b, 0)} {t('pages')}
              {spread.blanks > 0 && ` (+${spread.blanks} ${t('setSpreadBlank')})`}
              {', '}{spread.sizes.length} {t('sets')}
              {', '}{spread.edited ? t('setSpreadEdited') : t('setSpreadAuto')}
            </div>
          )}

          {paperThickness > 0 && (
            <div className="text-xs text-muted-foreground">
              {t('setSpreadThickness')}{' '}
              {distinctSizes.map((size, i) => {
                const th = setThickness(size, paperThickness);
                const over = th > maxThickness + 1e-9;
                return (
                  <span key={size}>
                    {i > 0 && ', '}
                    <span className={over ? 'text-destructive font-medium' : ''}>
                      {size}pg {th.toFixed(2)} mm{over ? ' ⚠' : ''}
                    </span>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SignatureSection;
