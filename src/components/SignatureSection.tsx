import { useMemo } from 'react';
import { AlertTriangle, Layers } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import NumberInput from '@/components/NumberInput';
import { calcSignatureSplit } from '@/lib/calculations';
import { SignatureSplit } from '@/lib/types';

interface SignatureSectionProps {
  pages: number;
  paperThickness: number;
  overridePagesA: number | null;
  overridePagesB: number | null;
  onOverrideA: (v: number | null) => void;
  onOverrideB: (v: number | null) => void;
}

const SignatureSection = ({
  pages,
  paperThickness,
  overridePagesA,
  overridePagesB,
  onOverrideA,
  onOverrideB,
}: SignatureSectionProps) => {
  const recommended = useMemo(
    () => calcSignatureSplit(pages, paperThickness),
    [pages, paperThickness]
  );

  const pagesA = overridePagesA ?? recommended.pagesA;
  const pagesB = overridePagesB ?? recommended.pagesB;

  // Recalculate split with user overrides
  const current: SignatureSplit = useMemo(() => {
    if (overridePagesA === null && overridePagesB === null) return recommended;

    const totalPages = recommended.totalPages;
    const remainder = totalPages % pagesA;
    let setsA: number;
    let setsB: number;

    if (remainder === 0) {
      setsA = totalPages / pagesA;
      setsB = 0;
    } else {
      const extraSets = remainder / 4;
      setsA = Math.floor(totalPages / pagesA) - extraSets;
      setsB = extraSets;
      // Verify: setsA * pagesA + setsB * pagesB === totalPages
      if (setsA < 0 || setsA * pagesA + setsB * pagesB !== totalPages) {
        // Fallback
        setsA = Math.floor(totalPages / pagesA);
        setsB = 0;
      }
    }

    const thicknessA = (pagesA / 4) * 2 * paperThickness;
    const thicknessB = (pagesB / 4) * 2 * paperThickness;
    const warnings: string[] = [];
    if (thicknessA > 2) warnings.push(`Set of ${pagesA} pages exceeds 2mm (${thicknessA.toFixed(2)}mm)`);
    if (setsB > 0 && thicknessB > 2) warnings.push(`Set of ${pagesB} pages exceeds 2mm (${thicknessB.toFixed(2)}mm)`);

    return {
      setsA,
      pagesA,
      setsB,
      pagesB,
      thicknessA,
      thicknessB,
      totalPages,
      warning: warnings.length > 0 ? warnings.join('; ') : null,
    };
  }, [recommended, pagesA, pagesB, overridePagesA, overridePagesB, paperThickness]);

  return (
    <div className="space-y-3">
      {/* Recommended split display */}
      <div className="rounded-lg border bg-card p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Layers className="h-4 w-4 text-primary" />
          Recommended signature split
        </div>

        <div className="rounded-md bg-muted/50 p-3 font-mono text-sm space-y-1">
          <div>
            <span className="font-semibold">{current.setsA} × {current.pagesA}</span>
            <span className="text-muted-foreground"> pages</span>
            <span className="text-muted-foreground ml-2">({(current.pagesA / 4)} sheets, {current.thicknessA.toFixed(2)}mm)</span>
          </div>
          {current.setsB > 0 && (
            <div>
              <span className="font-semibold">{current.setsB} × {current.pagesB}</span>
              <span className="text-muted-foreground"> pages</span>
              <span className="text-muted-foreground ml-2">({(current.pagesB / 4)} sheets, {current.thicknessB.toFixed(2)}mm)</span>
            </div>
          )}
          <div className="text-muted-foreground pt-1 border-t border-border/50">
            Total: {current.setsA * current.pagesA + current.setsB * current.pagesB} pages
            ({current.setsA + current.setsB} sets)
          </div>
        </div>

        {current.warning && (
          <Alert variant="destructive" className="py-2">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>{current.warning}</AlertDescription>
          </Alert>
        )}

        {recommended.warning && !current.warning && (
          <Alert className="py-2">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>{recommended.warning}</AlertDescription>
          </Alert>
        )}

        {/* Override controls */}
        <div className="flex flex-wrap gap-4 pt-1">
          <NumberInput
            value={pagesA}
            onChange={v => onOverrideA(v === recommended.pagesA ? null : v)}
            min={4}
            max={48}
            step={4}
            label="Set A pages"
            unit="pg"
          />
          <NumberInput
            value={pagesB}
            onChange={v => onOverrideB(v === recommended.pagesB ? null : v)}
            min={4}
            max={48}
            step={4}
            label="Set B pages"
            unit="pg"
          />
        </div>
      </div>
    </div>
  );
};

export default SignatureSection;
