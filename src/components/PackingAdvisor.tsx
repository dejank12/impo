import { CheckCircle2, AlertTriangle, Loader2, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useLanguage } from '@/contexts/LanguageContext';
import { fillVars } from '@/lib/exportGuard';
import { verifyOption, type AdvisorResult, type AxisPlan, type PackingOption } from '@/lib/packingAdvisor';
import type { WhiteMarginScanState } from '@/hooks/useWhiteMarginScan';
import type { TranslationKey } from '@/lib/translations';

interface Props {
  advice: AdvisorResult | null;
  bleed: number;
  scanState: WhiteMarginScanState;
}

const mm = (x: number) => (Math.round(x * 10) / 10).toString();

/**
 * The one list of every way to pack the job, best first — see
 * src/lib/packingAdvisor.ts. Each option shows its arithmetic, what it asks of
 * the file, and whether the loaded PDF actually has it.
 */
const PackingAdvisor = ({ advice, bleed, scanState }: Props) => {
  const { t } = useLanguage();
  if (!advice || !advice.baseline) return null;
  const { baseline, better } = advice;
  const { scan, scanning, progress, run, canScan } = scanState;

  const axisLines = (o: PackingOption): string[] => {
    const lines: string[] = [];
    const describe = (a: AxisPlan, axis: 'x' | 'y') => {
      const name = t(axis === 'x' ? 'packAcross' : 'packDown');
      const tLen = (o.orientation === 'portrait') === (axis === 'x') ? o.prodW : o.prodH;
      const p = o.printable?.[axis];
      if (a.tier === 'narrow') lines.push(fillVars(t('packAxisNarrow'), { axis: name, gap: mm(a.gap), full: mm(2 * bleed), half: mm(a.gap / 2) }));
      if (a.tier === 'trim') lines.push(fillVars(t('packAxisTrim'), { axis: name, gap: mm(a.gap) }));
      if (a.relief > 0) {
        const left = bleed - a.relief;
        lines.push(fillVars(t('packAxisRelief'), { axis: name, r: mm(a.relief) }) + ' ' +
          (left > 0 ? fillVars(t('packReliefBleedLeft'), { mm: mm(left) }) : t('packReliefNoBleed')));
      }
      if ((a.tier !== 'full' || a.relief > 0) && p !== undefined) {
        const len = a.n * tLen + (a.n - 1) * a.gap + 2 * bleed;
        lines.push(fillVars(t('packSum'), {
          n: a.n, t: mm(tLen), g: a.n - 1, gap: mm(a.gap), b: mm(bleed), len: mm(len), p: mm(p + 2 * a.relief),
        }));
      }
    };
    describe(o.x, 'x');
    describe(o.y, 'y');
    return lines;
  };

  const needText = (o: PackingOption): string => {
    if (o.need.side <= 0 && o.need.headFoot <= 0) return t('packNeedNone');
    const single = o.productions > 0 && o.pages / o.productions === 1;
    const parts: string[] = [];
    if (o.need.side > 0) parts.push(fillVars(t(single ? 'packNeedSideBoth' : 'packNeedSide'), { mm: mm(o.need.side) }));
    if (o.need.headFoot > 0) parts.push(fillVars(t('packNeedHeadFoot'), { mm: mm(o.need.headFoot) }));
    return fillVars(t('packNeedWhite'), { what: parts.join(', ') });
  };

  const costs = (o: PackingOption): TranslationKey[] => {
    const c: TranslationKey[] = [];
    if (o.x.tier === 'trim' || o.y.tier === 'trim') c.push('packCostTrim');
    if (o.x.relief > 0 || o.y.relief > 0) c.push('packCostRelief');
    if (o.variant === 'singles') c.push('packCostSingles');
    if (o.mixed) c.push('packCostMixed');
    return c;
  };

  const classKey: Record<number, TranslationKey> = { 1: 'packClass1', 2: 'packClass2', 3: 'packClass3' };

  const verdict = (o: PackingOption) => {
    const v = verifyOption(o, scan);
    switch (v.status) {
      case 'none': return null;
      case 'confirmed':
        return <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400"><CheckCircle2 className="h-4 w-4" />{t('packConfirmed')}</div>;
      case 'fails':
        return (
          <div className="flex gap-1.5 text-amber-600 dark:text-amber-400">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{fillVars(t('packFails'), { count: v.offenders.length, pages: v.offenders.slice(0, 20).join(', ') + (v.offenders.length > 20 ? ' …' : '') })}</span>
          </div>
        );
      case 'unknownBasis':
        return <div className="text-amber-600 dark:text-amber-400">{t('packUnknownBasis')}</div>;
      case 'unverified':
        return canScan
          ? (
            <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
              {t('packNotScanned')}
              {!scanning && <Button size="sm" variant="secondary" onClick={run}>{t('packScan')}</Button>}
            </div>
          )
          : <div className="text-muted-foreground">{t('packNoPdf')}</div>;
    }
  };

  return (
    <div className="rounded-lg border border-primary/40 bg-primary/5 p-4 space-y-3 text-sm" data-testid="packing-advisor">
      <div className="flex items-center gap-2 font-semibold">
        <Sparkles className="h-4 w-4 text-primary" />
        {t('packTitle')}
      </div>
      <div className="text-muted-foreground">{t('packLead')}</div>
      <div className="font-mono text-xs rounded bg-muted/50 px-2 py-1.5">
        {fillVars(t('packNow'), { pages: baseline.pages, device: baseline.device.name, sheet: baseline.paper.name })}
      </div>

      {scanning && (
        <div className="space-y-1">
          <div className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />{t('whiteMarginScanning')} {progress.current} {t('of')} {progress.total}…</div>
          <Progress value={progress.total ? (progress.current / progress.total) * 100 : 0} />
        </div>
      )}

      {better.length === 0 && <div className="text-muted-foreground">{t('packNothing')}</div>}

      {better.map((o, i) => (
        <div key={i} className="rounded-md border bg-background p-3 space-y-1.5" data-testid="pack-option">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{fillVars(t('packGain'), { pages: o.pages, now: o.sheetBaseline })}</span>
            <span className="text-muted-foreground">{fillVars(t('packOn'), { device: [o.device.name, ...o.alsoOn].join(', '), sheet: o.paper.name })}</span>
            {o.cls > 0 && <Badge variant={o.cls === 3 ? 'destructive' : 'secondary'}>{t(classKey[o.cls])}</Badge>}
            {o.variant === 'singles' && <Badge variant="outline">{t('packSingles')}</Badge>}
            {o.mixed && <Badge variant="outline">{t('packMixed')}</Badge>}
          </div>
          <div className="font-mono text-xs text-muted-foreground">
            {o.mixed
              ? fillVars(t('packMixedLayout'), {
                  a: o.mixed.zoneA.cols * o.mixed.zoneA.rows, b: o.mixed.zoneB.cols * o.mixed.zoneB.rows,
                })
              : `${o.cols} × ${o.rows} (${o.orientation}) · ${o.waste}% ${t('waste')}`}
          </div>
          {axisLines(o).map((l, k) => <div key={k} className="font-mono text-xs">{l}</div>)}
          <div>{needText(o)}</div>
          {verdict(o)}
          {costs(o).map(k => <div key={k} className="text-xs text-muted-foreground">{t(k)}</div>)}
        </div>
      ))}
    </div>
  );
};

export default PackingAdvisor;
