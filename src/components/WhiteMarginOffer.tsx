import { useMemo, useState } from 'react';
import { Loader2, Ruler, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useLanguage } from '@/contexts/LanguageContext';
import { ImpositionResult } from '@/lib/types';
import { calcImposition, MarginRelief } from '@/lib/calculations';
import { scanWhiteMargins, planMarginRelief, WhiteMarginScan, ReliefPlan } from '@/lib/whiteMargins';

interface Props {
  pdfData: ArrayBuffer | null;
  trimW: number;
  trimH: number;
  bleed: number;
  cutMarks: number;
  wr: number;
  hr: number;
  /** The layout to beat — the offer is measured on this same sheet. */
  best: ImpositionResult | null;
  relief: MarginRelief | null;
  onApply: (relief: MarginRelief | null) => void;
}

/** Millimetres kept in hand against a measurement that is only as good as the render. */
const SAFETY_MM = 1;

/**
 * Offers to pack the outer productions into the press's non-printable margin
 * when every page is white there. Measured, never assumed — and the pages that
 * break the rule are named rather than allowed to veto the whole gain, because
 * a single artefact page otherwise costs the job a column.
 */
const WhiteMarginOffer = ({ pdfData, trimW, trimH, bleed, cutMarks, wr, hr, best, relief, onApply }: Props) => {
  const { t } = useLanguage();
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [scan, setScan] = useState<WhiteMarginScan | null>(null);
  const [error, setError] = useState('');

  // Derived, never stored: the measurement belongs to the PDF, but the offer
  // belongs to whichever sheet is currently winning. Caching the plan left it
  // advertising a gain for a sheet the user had already changed away from.
  const plan: ReliefPlan | null = useMemo(() => {
    if (!scan || !best) return null;
    const pagesAt = (short: number, long: number) => {
      const res = calcImposition(wr, hr, best.device, best.paper, cutMarks, { short, long });
      return res.length ? Math.max(...res.map(r => r.totalPagesPerSheet)) : 0;
    };
    // Compare against the layout WITHOUT relief, even when one is applied.
    const baseline = relief
      ? pagesAt(0, 0)
      : best.totalPagesPerSheet;
    return planMarginRelief(scan, bleed, SAFETY_MM, baseline, pagesAt);
  }, [scan, best, wr, hr, cutMarks, bleed, relief]);

  if (!best || !pdfData) return null;

  const pagesAt = (short: number, long: number) => {
    const res = calcImposition(wr, hr, best.device, best.paper, cutMarks, { short, long });
    return res.length ? Math.max(...res.map(r => r.totalPagesPerSheet)) : 0;
  };

  const run = async () => {
    setScanning(true);
    setError('');
    try {
      const result = await scanWhiteMargins(
        pdfData.slice(0), trimW, trimH, bleed,
        (current, total) => setProgress({ current, total })
      );
      setScan(result);
    } catch (e) {
      console.error('White margin scan failed:', e);
      setError(String((e as Error).message ?? e));
    } finally {
      setScanning(false);
    }
  };

  const gained = plan ? pagesAt(plan.shortRelief, plan.longRelief) : 0;
  // What the sheet does WITHOUT relief. Once a relief is applied the best
  // result already includes it, so quoting it here read "2 instead of 2".
  const baselinePages = relief ? pagesAt(0, 0) : best.totalPagesPerSheet;
  const worst = scan
    ? Math.min(...scan.pages.map(p => Math.min(p.left, p.right, p.top, p.bottom)))
    : 0;

  return (
    <div className="rounded-md border border-primary/40 bg-primary/5 p-3 text-sm space-y-2">
      <div className="flex items-center gap-2 font-medium">
        <Ruler className="h-4 w-4 text-primary" />
        {t('whiteMarginTitle')}
      </div>

      {!scan && !scanning && (
        <>
          <div className="text-muted-foreground">{t('whiteMarginLead')}</div>
          <Button size="sm" variant="secondary" onClick={run}>{t('whiteMarginScan')}</Button>
        </>
      )}

      {scanning && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t('whiteMarginScanning')} {progress.current} {t('of')} {progress.total}…
          </div>
          <Progress value={progress.total ? (progress.current / progress.total) * 100 : 0} />
        </div>
      )}

      {error && <div className="text-destructive">{error}</div>}

      {scan && !scanning && (
        <div className="space-y-2">
          <div className="font-mono text-xs text-muted-foreground">
            {t('whiteMarginMeasured')
              .replace('{pages}', String(scan.pages.length))
              .replace('{worst}', worst.toFixed(1))}
          </div>

          {scan.basis === 'unknown' && (
            <div className="flex gap-2 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {t('whiteMarginUnknownBasis')
                  .replace('{pw}', String(scan.pageW))
                  .replace('{ph}', String(scan.pageH))
                  .replace('{tw}', String(trimW))
                  .replace('{th}', String(trimH))}
              </span>
            </div>
          )}

          {plan ? (
            <>
              <div>
                {t('whiteMarginOffer')
                  .replace('{gained}', String(gained))
                  .replace('{now}', String(baselinePages))
                  .replace('{short}', plan.shortRelief.toFixed(1))
                  .replace('{long}', plan.longRelief.toFixed(1))}
              </div>
              <div className="text-muted-foreground">{t('whiteMarginMarksWarning')}</div>
              {plan.offenders.length > 0 && (
                <div className="flex gap-2 text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    {t('whiteMarginOffenders')
                      .replace('{count}', String(plan.offenders.length))
                      .replace('{pages}', plan.offenders.join(', '))
                      .replace('{white}', Math.min(plan.shortWhite, plan.longWhite).toFixed(1))}
                  </span>
                </div>
              )}
              <div className="flex gap-2">
                <Button size="sm" onClick={() => onApply({ short: plan.shortRelief, long: plan.longRelief })}>
                  {t('whiteMarginApply')}
                </Button>
                {relief && (
                  <Button size="sm" variant="outline" onClick={() => onApply(null)}>
                    {t('whiteMarginUndo')}
                  </Button>
                )}
              </div>
            </>
          ) : (
            scan.basis !== 'unknown' && <div className="text-muted-foreground">{t('whiteMarginNoGain')}</div>
          )}
        </div>
      )}
    </div>
  );
};

export default WhiteMarginOffer;
