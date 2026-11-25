import { ArrowRight, Sparkles, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';
import { fillVars } from '@/lib/exportGuard';
import { pagesPerProduction, productionShape, resultPages } from '@/lib/calculations';
import type { BindingType, DeviceMode, ImpositionResult, MixedImpositionResult } from '@/lib/types';

interface Props {
  best: ImpositionResult | null;
  /** A chosen mixed-orientation layout is the answer instead of the grid. */
  mixed?: MixedImpositionResult | null;
  binding: BindingType;
  pdfPages: number;
  runSize: number;
  deviceMode: DeviceMode;
  /** How many options in the list beat their own sheet. */
  betterCount: number;
  onShowOptions: () => void;
  /** One line describing an applied option, if any. */
  choice?: string | null;
}

/**
 * The one answer, first (Imposinator Easy, v3.0): which machine and sheet,
 * how many pages per sheet, and what the run costs in sheets and clicks.
 * Everything else on the page is detail behind it.
 */
const AnswerCard = ({ best, mixed = null, binding, pdfPages, runSize, deviceMode, betterCount, onShowOptions, choice }: Props) => {
  const { t } = useLanguage();
  if (!best && !mixed) return null;

  const sides = deviceMode === 'duplex' ? 2 : 1;
  const ppp = mixed
    ? pagesPerProduction(binding)
    : (best!.pagesPerProduction ?? (best!.singles ? 1 : pagesPerProduction(binding)));
  const productions = mixed ? mixed.totalPagesPerSheet : best!.totalPagesPerSheet;
  const pagesFace = mixed ? productions * ppp : resultPages({ ...best!, pagesPerProduction: ppp });
  const perSheet = pagesFace * sides;
  // Whole sheets per copy: a copy cannot borrow the half-empty last sheet of
  // the next one (120 pp at 16 per sheet = 7.5 → 8 sheets a copy). Same count
  // as the signature plan.
  const sheets = perSheet > 0 ? Math.ceil(pdfPages / perSheet) * runSize : 0;
  const device = (mixed ?? best)!.device;
  const paper = (mixed ?? best)!.paper;
  const waste = (mixed ?? best)!.waste;
  const layout = mixed
    ? `${mixed.zoneA.cols}×${mixed.zoneA.rows} + ${mixed.zoneB.cols}×${mixed.zoneB.rows}`
    : `${best!.cols} × ${best!.rows}`;
  const kind = best?.singles ? 'single' : productionShape(binding).kind;
  const perFace = ppp === 1 || kind === 'single'
    ? fillVars(t('answerPagesFace'), { p: pagesFace })
    : fillVars(t(kind === 'pair' ? 'answerPairsFace' : 'answerSpreadsFace'), { n: productions, p: pagesFace });

  return (
    <div className="rounded-xl border-2 border-primary/50 bg-primary/5 p-5 space-y-3" data-testid="answer-card">
      <div className="flex items-center gap-2 text-sm font-semibold text-primary">
        <Trophy className="h-4 w-4" />
        {choice ? t('answerTitleChosen') : t('answerTitle')}
      </div>
      <div className="text-2xl font-bold leading-tight">
        {device.name} <span className="text-muted-foreground font-normal">·</span> {paper.name}
      </div>
      <div className="text-lg">
        <span className="font-mono font-semibold">{layout}</span>
        <span className="text-muted-foreground"> · </span>
        {perFace}
        {best?.singles && !mixed && <span className="text-muted-foreground"> · {t('packSingles')}</span>}
        {mixed && <span className="text-muted-foreground"> · {t('packMixed')}</span>}
      </div>
      <div className="grid grid-cols-3 gap-3 pt-1">
        <Stat label={fillVars(t('answerSheetsFor'), { run: runSize.toLocaleString() })} value={sheets.toLocaleString()} />
        <Stat label={device.kind === 'offset' ? t('answerImpressions') : t('cmpClicks')} value={(sheets * sides).toLocaleString()} />
        <Stat label={t('cmpWaste')} value={`${waste}%`} />
      </div>
      {choice && <div className="text-xs text-muted-foreground">{choice}</div>}
      {betterCount > 0 && (
        <Button variant="secondary" size="sm" className="gap-1.5" onClick={onShowOptions} data-testid="show-options">
          <Sparkles className="h-3.5 w-3.5" />
          {fillVars(t(betterCount === 1 ? 'answerBetterOne' : 'answerBetterMany'), { n: betterCount })}
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      )}
    </div>
  );
};

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-lg bg-background/70 px-3 py-2">
    <div className="text-xl font-bold font-mono">{value}</div>
    <div className="text-xs text-muted-foreground">{label}</div>
  </div>
);

export default AnswerCard;
