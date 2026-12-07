import { CheckCircle2, AlertTriangle, Loader2, Sparkles, ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useLanguage } from '@/contexts/LanguageContext';
import { fillVars } from '@/lib/exportGuard';
import { calcRealDimensions, productionShape } from '@/lib/calculations';
import {
  verifyOption, choiceFromOption, calcWithChoice,
  type AdvisorResult, type AxisPlan, type PackingOption, type PackingChoice,
} from '@/lib/packingAdvisor';
import type { BindingType, PdfInfo } from '@/lib/types';
import type { WhiteMarginScanState } from '@/hooks/useWhiteMarginScan';
import type { TranslationKey } from '@/lib/translations';
import SheetVisualization, { MixedSheetVisualization } from './SheetVisualization';
import InfoTip from './InfoTip';

interface Props {
  advice: AdvisorResult | null;
  pdf: PdfInfo;
  bleed: number;
  binding: BindingType;
  /** The job's cut marks as set — an option may ask for fewer. */
  cutMarks: number;
  scanState: WhiteMarginScanState;
  /** The option in force, if one was applied. */
  active?: PackingChoice | null;
  onUse?: (choice: PackingChoice) => void;
  /** Scoped use (one machine × sheet): its own heading and lead. */
  title?: string;
  lead?: string;
  /** Folded to its heading line (v3.0); onToggle opens / closes it. */
  collapsed?: boolean;
  onToggle?: () => void;
}

const mm = (x: number) => (Math.round(x * 10) / 10).toString();

const sameChoice = (a: PackingChoice, b: PackingChoice) =>
  a.deviceId === b.deviceId && a.paperId === b.paperId && a.expectPages === b.expectPages &&
  a.singles === b.singles && a.mixed === b.mixed && a.cutMarks === b.cutMarks &&
  a.trimGap.short === b.trimGap.short && a.trimGap.long === b.trimGap.long;

/**
 * The one list of every way to pack the job, best first — see
 * src/lib/packingAdvisor.ts. Each option shows its sheet, what it asks of the
 * file, whether the loaded PDF has it, and "Use this", which writes the option
 * into the settings (ImpoZilla's 💡 Suggestion → Apply).
 */
const PackingAdvisor = ({ advice, pdf, bleed, binding, cutMarks, scanState, active = null, onUse, title, lead, collapsed = false, onToggle }: Props) => {
  const { t } = useLanguage();
  if (!advice || !advice.baseline) return null;
  const { baseline, better } = advice;
  const { scan, scanning, progress, run, canScan } = scanState;

  const axisLines = (o: PackingOption): { what: string[]; sums: string[] } => {
    const what: string[] = [];
    const sums: string[] = [];
    const describe = (a: AxisPlan, axis: 'x' | 'y') => {
      const name = t(axis === 'x' ? 'packAcross' : 'packDown');
      const tLen = (o.orientation === 'portrait') === (axis === 'x') ? o.prodW : o.prodH;
      const p = o.printable?.[axis];
      if (a.tier === 'narrow') what.push(fillVars(t('packAxisNarrow'), { axis: name, gap: mm(a.gap), full: mm(2 * bleed), half: mm(a.gap / 2) }));
      if (a.tier === 'trim') what.push(fillVars(t('packAxisTrim'), { axis: name, gap: mm(a.gap) }));
      if (a.relief > 0) {
        const left = bleed - a.relief;
        what.push(fillVars(t('packAxisRelief'), { axis: name, r: mm(a.relief) }) + ' ' +
          (left > 0 ? fillVars(t('packReliefBleedLeft'), { mm: mm(left) }) : t('packReliefNoBleed')));
      }
      if ((a.tier !== 'full' || a.relief > 0) && p !== undefined) {
        const len = a.n * tLen + (a.n - 1) * a.gap + 2 * bleed;
        sums.push(fillVars(t('packSum'), {
          n: a.n, t: mm(tLen), g: a.n - 1, gap: mm(a.gap), b: mm(bleed), len: mm(len), p: mm(p + 2 * a.relief),
        }));
      }
    };
    describe(o.x, 'x');
    describe(o.y, 'y');
    if (o.cutMarks < cutMarks) what.push(fillVars(t('singlesSettingCut'), { v: mm(o.cutMarks), now: mm(cutMarks) }));
    return { what, sums };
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
    if (o.singles) c.push('packCostSingles');
    if (o.mixed) c.push('packCostMixed');
    return c;
  };

  const classKey: Record<number, TranslationKey> = { 1: 'packClass1', 2: 'packClass2', 3: 'packClass3' };

  const verdict = (o: PackingOption) => {
    const v = verifyOption(o, scan);
    switch (v.status) {
      case 'none': return null;
      case 'confirmed':
        return <div className="flex items-center gap-1.5 text-success"><CheckCircle2 className="h-4 w-4" />{t('packConfirmed')}</div>;
      case 'fails':
        return (
          <div className="flex gap-1.5 text-warning">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{fillVars(t('packFails'), { count: v.offenders.length, pages: v.offenders.slice(0, 20).join(', ') + (v.offenders.length > 20 ? ' …' : '') })}</span>
          </div>
        );
      case 'unknownBasis':
        return <div className="text-warning">{t('packUnknownBasis')}</div>;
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

  /** The option's own sheet, drawn by the same layout the main result uses. */
  const drawing = (o: PackingOption) => {
    const b = o.singles ? 'free-bind' : binding;
    const dims = calcRealDimensions(pdf, o.mixedBleed ?? bleed, b);
    if (o.mixed) {
      return <MixedSheetVisualization result={o.mixed} wr={dims.wr} hr={dims.hr} cutMarks={o.cutMarks} size={150} compact />;
    }
    const res = calcWithChoice(pdf, bleed, binding, choiceFromOption(o, bleed), o.device, o.paper)
      .filter(r => r.orientation === o.orientation)
      .sort((a, z) => z.totalPagesPerSheet - a.totalPagesPerSheet)[0];
    if (!res) return null;
    return (
      <SheetVisualization result={res} wr={dims.wr} hr={dims.hr} wpdf={pdf.width} hpdf={pdf.height}
        cutMarks={o.cutMarks} shape={productionShape(b)} size={150} compact bleed={bleed} />
    );
  };

  return (
    <div className="rounded-lg border border-primary/40 bg-primary/5 p-4 space-y-3 text-sm" data-testid="packing-advisor">
      <div className="flex items-center gap-2 font-semibold">
        <Sparkles className="h-4 w-4 text-primary" />
        {title ?? t('packTitle')}
        <InfoTip text={lead ?? t('packLead')} />
        {better.length > 0 && <Badge variant="secondary">{better.length}</Badge>}
        {onToggle && (
          <Button size="sm" variant="ghost" className="ml-auto h-7" onClick={onToggle} data-testid="options-toggle">
            {collapsed ? t('optionsShow') : t('optionsHide')}
          </Button>
        )}
      </div>
      {collapsed ? null : <>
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

      {better.map((o, i) => {
        const choice = choiceFromOption(o, bleed);
        const inUse = !!active && sameChoice(active, choice);
        const { what, sums } = axisLines(o);
        return (
          <div key={i} className={`rounded-md border bg-background p-3 flex gap-3 ${inUse ? 'ring-2 ring-primary' : ''}`} data-testid="pack-option">
            <div className="shrink-0">{drawing(o)}</div>
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{fillVars(t('packGain'), { pages: o.pages, now: o.sheetBaseline })}</span>
                {o.cls > 0 && <Badge variant={o.cls === 3 ? 'destructive' : 'secondary'}>{t(classKey[o.cls])}</Badge>}
                {o.singles && <Badge variant="outline">{t('packSingles')}</Badge>}
                {o.mixed && <Badge variant="outline">{t('packMixed')}</Badge>}
              </div>
              <div className="text-muted-foreground">
                {fillVars(t('packOn'), { device: [o.device.name, ...o.alsoOn].join(', '), sheet: o.paper.name })}
              </div>
              <div className="font-mono text-xs text-muted-foreground">
                {o.mixed
                  ? fillVars(t('packMixedLayout'), {
                      a: o.mixed.zoneA.cols * o.mixed.zoneA.rows, b: o.mixed.zoneB.cols * o.mixed.zoneB.rows,
                    })
                  : `${o.cols} × ${o.rows} (${o.orientation === 'portrait' ? t('portrait') : t('landscape')}) · ${o.waste}% ${t('waste')}`}
              </div>
              {what.map((l, k) => <div key={k} className="text-xs">{l}</div>)}
              {sums.length > 0 && (
                <details className="text-xs group">
                  <summary className="cursor-pointer text-primary select-none list-none inline-flex items-center gap-1">
                    <ChevronRight className="h-3 w-3 transition-transform group-open:rotate-90" />
                    {t('showCalc')}
                  </summary>
                  <div className="mt-1 space-y-0.5 font-mono">{sums.map((l, k) => <div key={k}>{l}</div>)}</div>
                </details>
              )}
              <div>{needText(o)}</div>
              {verdict(o)}
              {costs(o).map(k => <div key={k} className="text-xs text-muted-foreground">{t(k)}</div>)}
              {onUse && (
                <div className="pt-1">
                  {inUse
                    ? <Badge>{t('inUse')}</Badge>
                    : <Button size="sm" onClick={() => onUse(choice)} data-testid="use-option">{t('useThis')}</Button>}
                </div>
              )}
            </div>
          </div>
        );
      })}
      </>}
    </div>
  );
};

export default PackingAdvisor;
