import { useMemo } from 'react';
import { AlertTriangle, Layers, Lightbulb } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import NumberInput from '@/components/NumberInput';
import { calcSignatureSplit } from '@/lib/calculations';
import { SignatureSplit } from '@/lib/types';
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
}

function solveIntegerSplit(total: number, a: number, b: number): { setsA: number; setsB: number } | null {
  if (total % a === 0) return { setsA: total / a, setsB: 0 };
  if (a === b) return null;
  const maxB = Math.floor(total / b);
  for (let nb = 1; nb <= maxB; nb++) {
    const rem = total - nb * b;
    if (rem >= 0 && rem % a === 0) return { setsA: rem / a, setsB: nb };
  }
  return null;
}

function findAlternatives(total: number, currentA: number, currentB: number, paperThickness: number, maxThickness: number): Array<{ a: number; b: number; setsA: number; setsB: number }> {
  const sizes = [4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48];
  const alts: Array<{ a: number; b: number; setsA: number; setsB: number }> = [];
  for (const a of sizes) {
    for (const b of sizes) {
      if (a === currentA && b === currentB) continue;
      if (b < a) continue; // avoid duplicates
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
}: SignatureSectionProps) => {
  const { t } = useLanguage();
  const recommended = useMemo(
    () => calcSignatureSplit(pages, paperThickness, maxThickness),
    [pages, paperThickness, maxThickness]
  );

  const pagesA = overridePagesA ?? recommended.pagesA;
  const pagesB = overridePagesB ?? recommended.pagesB;

  const { current, impossible, alternatives } = useMemo(() => {
    if (overridePagesA === null && overridePagesB === null) {
      return { current: recommended, impossible: false, alternatives: [] };
    }

    const totalPages = recommended.totalPages;
    const solution = solveIntegerSplit(totalPages, pagesA, pagesB);

    if (!solution) {
      const alts = findAlternatives(totalPages, pagesA, pagesB, paperThickness, maxThickness);
      return { current: recommended, impossible: true, alternatives: alts };
    }

    const { setsA, setsB } = solution;
    const thicknessA = (pagesA / 4) * 2 * paperThickness;
    const thicknessB = (pagesB / 4) * 2 * paperThickness;
    const warnings: string[] = [];
    if (thicknessA > maxThickness) warnings.push(`${t('setOf')} ${pagesA} ${t('pages')} ${t('pagesExceeds')} (${thicknessA.toFixed(2)}mm)`);
    if (setsB > 0 && thicknessB > maxThickness) warnings.push(`${t('setOf')} ${pagesB} ${t('pages')} ${t('pagesExceeds')} (${thicknessB.toFixed(2)}mm)`);

    const split: SignatureSplit = {
      setsA,
      pagesA,
      setsB,
      pagesB,
      thicknessA,
      thicknessB,
      totalPages,
      warning: warnings.length > 0 ? warnings.join('; ') : null,
    };

    return { current: split, impossible: false, alternatives: [] };
  }, [recommended, pagesA, pagesB, overridePagesA, overridePagesB, paperThickness]);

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
                {t('cannotSplit')} {recommended.totalPages} {t('pages')} {t('pagesIntoSetsOf')} {pagesA} {t('and')} {pagesB}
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
                      onOverrideA(alt.a === recommended.pagesA ? null : alt.a);
                      onOverrideB(alt.b === recommended.pagesB ? null : alt.b);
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
            onChange={v => onOverrideA(v === recommended.pagesA ? null : v)}
            min={4}
            max={48}
            step={4}
            label={t('setAPages')}
            unit="pg"
          />
          <NumberInput
            value={pagesB}
            onChange={v => onOverrideB(v === recommended.pagesB ? null : v)}
            min={4}
            max={48}
            step={4}
            label={t('setBPages')}
            unit="pg"
          />
        </div>
      </div>
    </div>
  );
};

export default SignatureSection;
