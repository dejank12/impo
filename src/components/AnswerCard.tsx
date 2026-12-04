import { useLanguage } from '@/contexts/LanguageContext';
import { fillVars } from '@/lib/exportGuard';
import { prodWord } from '@/lib/translations';
import { pagesPerProduction, productionShape, resultPages, sheetsForRun } from '@/lib/calculations';
import type { BindingType, DeviceMode, ImpositionResult, MixedImpositionResult } from '@/lib/types';

interface Props {
  best: ImpositionResult | null;
  /** A chosen mixed-orientation layout is the answer instead of the grid. */
  mixed?: MixedImpositionResult | null;
  binding: BindingType;
  pdfPages: number;
  runSize: number;
  deviceMode: DeviceMode;
  /** True when the operator picked this sheet from the strip. */
  chosen?: boolean;
  /** What the chosen option asks of the file, if anything. */
  condition?: string | null;
  /** The best sheet at standard settings and the next one after it (v4.0):
   *  the caption says WHY the best wins, or how a pick compares with it. */
  reference?: ImpositionResult | null;
  runnerUp?: ImpositionResult | null;
}

/**
 * The caption under the proof (Imposinator Proof, v4.0): one sentence saying
 * where and how the job prints, then the three figures it is costed on, set
 * large in Barlow Condensed. The drawing above it is the answer; this reads it out.
 */
const AnswerCard = ({ best, mixed = null, binding, pdfPages, runSize, deviceMode, chosen = false, condition, reference = null, runnerUp = null }: Props) => {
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
  // the next one (120 pp at 16 per sheet = 7.5 → 8 sheets a copy).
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
    : fillVars(t(kind === 'pair' ? 'answerPairsFace' : 'answerSpreadsFace'), { n: productions, p: pagesFace, prod: prodWord(productions) });

  // Why this one — or how the pick compares with the best.
  // Same machine as the best: the sheet alone says it; otherwise machine / sheet.
  const name = (r: ImpositionResult) =>
    reference && r.device.id === reference.device.id && r !== reference ? r.paper.name : `${r.device.name} / ${r.paper.name}`;
  const n = (x: number) => x.toLocaleString();
  const run = n(runSize);
  let why = '';
  if (reference) {
    const refSheets = sheetsForRun(reference, pdfPages, runSize, sides);
    if (!chosen) {
      if (!runnerUp) why = fillVars(t('proofBestWhyOnly'), { run });
      else {
        const upSheets = sheetsForRun(runnerUp, pdfPages, runSize, sides);
        if (upSheets > refSheets) why = fillVars(t('proofBestWhyFewer'), { run, sheets: n(refSheets), other: name(runnerUp), otherSheets: n(upSheets) });
        else if (!reference.singles && runnerUp.singles) why = fillVars(t('proofBestWhyPairs'), { run, other: name(runnerUp) });
        else why = fillVars(t('proofBestWhyWaste'), { run, other: name(runnerUp), w: reference.waste, ow: runnerUp.waste });
      }
    } else {
      const d = sheets - refSheets;
      why = fillVars(t(d > 0 ? 'proofVsBestMore' : d < 0 ? 'proofVsBestFewer' : 'proofVsBestSame'), { n: n(Math.abs(d)), best: name(reference) });
    }
  }

  return (
    <div className="space-y-3" data-testid="answer-card">
      <p className="text-lg leading-snug max-w-[60ch]">
        {fillVars(t(chosen ? 'proofSentenceChosen' : 'proofSentence'), { machine: device.name, sheet: paper.name })}{' '}
        <span className="font-mono font-semibold">{layout}</span>, {perFace}
        {best?.singles && !mixed ? `, ${t('packSingles').toLowerCase()}` : ''}
        {mixed ? `, ${t('packMixed').toLowerCase()}` : ''}.
      </p>
      {why && <p className="text-sm text-muted-foreground max-w-[70ch]" data-testid="proof-why">{why}</p>}
      {condition && <p className="text-sm text-warning" data-testid="proof-condition">{condition}</p>}
      <dl className="flex flex-wrap gap-x-10 gap-y-2">
        <Stat label={fillVars(t('answerSheetsFor'), { run: runSize.toLocaleString() })} value={sheets.toLocaleString()} />
        <Stat label={device.kind === 'offset' ? t('answerImpressions') : t('cmpClicks')} value={(sheets * sides).toLocaleString()} />
        <Stat label={t('cmpWaste')} value={`${waste}%`} />
      </dl>
    </div>
  );
};

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div>
    <dd className="font-mono text-3xl font-semibold leading-none">{value}</dd>
    <dt className="mt-1 text-sm text-muted-foreground">{label}</dt>
  </div>
);

export default AnswerCard;
