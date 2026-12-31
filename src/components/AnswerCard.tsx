import { Droplets } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';
import { fillVars } from '@/lib/exportGuard';
import { prodWord } from '@/lib/translations';
import { bigSheets, clicksForRun, countsInRounds, INK_SEPARATIONS, pagesPerProduction, productionShape, resultPages, runSheets, sheetsForRun, wasteOfBigSheet, type InkMode } from '@/lib/calculations';
import type { BindingType, DeviceMode, ImpositionResult, MixedImpositionResult } from '@/lib/types';

interface Props {
  best: ImpositionResult | null;
  /** A chosen mixed-orientation layout is the answer instead of the grid. */
  mixed?: MixedImpositionResult | null;
  /** The mixed layout holds single pages, not pairs (perfect binding). */
  mixedSingles?: boolean;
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
  /** The best is mixed by itself: the best layout without turned pages, for comparison (v4.31). */
  plainBest?: ImpositionResult | null;
  /** A little more paper, far fewer clicks: shown beside the best (`fewerClicks`). */
  fewer?: { result: ImpositionResult; moreBig: number; fewerPress: number } | null;
  onPickSheet?: (r: ImpositionResult) => void;
  /** Colour mode the clicks are counted in (CMYK 4, EPM 3, K 1 per side). */
  inkMode?: InkMode;
  onInkModeChange?: (m: InkMode) => void;
  /** Sends this layout and its PDF to the colour check. */
  onCheckColours?: () => void;
  checkColoursLabel?: string;
  /** False when the PDF itself is not loaded (typed size, saved job). */
  canCheckColours?: boolean;
}

/**
 * The caption under the proof (Imposinator Proof, v4.0): one sentence saying
 * where and how the job prints, then the three figures it is costed on, set
 * large in Barlow Condensed. The drawing above it is the answer; this reads it out.
 */
const AnswerCard = ({ best, mixed = null, binding, pdfPages, runSize, deviceMode, chosen = false, mixedSingles = false, condition, reference = null, runnerUp = null, inkMode = 'cmyk', onInkModeChange, onCheckColours, checkColoursLabel, canCheckColours = false, plainBest = null, fewer = null, onPickSheet }: Props) => {
  const { t } = useLanguage();
  if (!best && !mixed) return null;

  const sides = deviceMode === 'duplex' ? 2 : 1;
  // A mixed layout of single pages (perfect binding laid out singly) carries 1.
  const ppp = mixed
    ? (mixedSingles ? 1 : pagesPerProduction(binding))
    : (best!.pagesPerProduction ?? (best!.singles ? 1 : pagesPerProduction(binding)));
  const productions = mixed ? mixed.totalPagesPerSheet : best!.totalPagesPerSheet;
  const pagesFace = mixed ? productions * ppp : resultPages({ ...best!, pagesPerProduction: ppp });
  const perSheet = pagesFace * sides;
  const device = (mixed ?? best)!.device;
  // Whole sheets per copy: a copy cannot borrow the half-empty last sheet of
  // the next one (120 pp at 16 per sheet = 7.5 → 8 sheets a copy). Single pages
  // Cut-and-stack bindings run in rounds of the set instead (v4.17, `runSheets`).
  const plan = runSheets(productions, ppp, pdfPages, runSize, sides, countsInRounds(binding, device.kind === 'offset'));
  const sheets = perSheet > 0 ? plan.sheets : 0;
  const paper = (mixed ?? best)!.paper;
  const waste = wasteOfBigSheet((mixed ?? best)!);
  // A piece of a typed size (v4.30): the run is bought in big sheets.
  const cut = paper.cut;
  const big = bigSheets(paper, sheets);
  const layout = mixed
    ? `${mixed.zoneA.cols}×${mixed.zoneA.rows} + ${mixed.zoneB.cols}×${mixed.zoneB.rows}`
    : `${best!.cols} × ${best!.rows}`;
  const kind = best?.singles ? 'single' : productionShape(binding).kind;
  const perFace = ppp === 1 || kind === 'single'
    ? fillVars(t('answerPagesFace'), { p: pagesFace })
    : fillVars(t(kind === 'pair' ? 'answerPairsFace' : 'answerSpreadsFace'), { n: productions, p: pagesFace, prod: prodWord(productions) });

  // Why this one — or how the pick compares with the best.
  // Same machine as the best: the sheet alone says it; otherwise machine / sheet.
  const sheetName = (r: ImpositionResult) => r.mixed ? `${r.paper.name}, ${t('packMixed').toLowerCase()}` : r.paper.name;
  const name = (r: ImpositionResult) =>
    reference && r.device.id === reference.device.id && r !== reference ? sheetName(r) : `${r.device.name} / ${sheetName(r)}`;
  const n = (x: number) => x.toLocaleString();
  const run = n(runSize);
  let why = '';
  const inBig = !!(cut || reference?.paper.cut || runnerUp?.paper.cut);
  if (reference && inBig) {
    const press = (r: ImpositionResult) => sheetsForRun(r, pdfPages, runSize, sides, binding);
    const ref = bigSheets(reference.paper, press(reference));
    if (chosen) {
      const d = big - ref;
      why = fillVars(t(d > 0 ? 'cutVsMore' : d < 0 ? 'cutVsFewer' : 'cutVsSame'), { n: n(Math.abs(d)), best: name(reference) });
    } else if (runnerUp) {
      const up = bigSheets(runnerUp.paper, press(runnerUp));
      why = up > ref ? fillVars(t('cutWhyFewer'), { run, sheets: n(ref), other: name(runnerUp), otherSheets: n(up) })
        : press(runnerUp) > press(reference) ? fillVars(t('cutWhyPress'), { run, other: name(runnerUp), sheets: n(press(reference)), otherSheets: n(press(runnerUp)) })
        : fillVars(t('cutWhySame'), { run, other: name(runnerUp) });
    } else why = t('proofBestWhyOnly');
  } else if (reference) {
    const refSheets = sheetsForRun(reference, pdfPages, runSize, sides, binding);
    if (!chosen) {
      if (!runnerUp) why = fillVars(t('proofBestWhyOnly'), { run });
      else {
        const upSheets = sheetsForRun(runnerUp, pdfPages, runSize, sides, binding);
        if (upSheets > refSheets) why = fillVars(t('proofBestWhyFewer'), { run, sheets: n(refSheets), other: name(runnerUp), otherSheets: n(upSheets) });
        else if (!reference.singles && runnerUp.singles) why = fillVars(t('proofBestWhyPairs'), { run, other: name(runnerUp) });
        else why = fillVars(t('proofBestWhyWaste'), { run, other: name(runnerUp), w: reference.waste, ow: runnerUp.waste });
      }
    } else {
      const d = sheets - refSheets;
      why = fillVars(t(d > 0 ? 'proofVsBestMore' : d < 0 ? 'proofVsBestFewer' : 'proofVsBestSame'), { n: n(Math.abs(d)), best: name(reference) });
    }
  }

  const offset = device.kind === 'offset';
  const clicks = clicksForRun(sheets, sides, inkMode, offset);
  const modes: InkMode[] = ['cmyk', 'epm', 'k'];

  return (
    <div className="space-y-3" data-testid="answer-card">
      <p className="text-lg leading-snug max-w-[60ch]">
        {fillVars(t(chosen ? 'proofSentenceChosen' : 'proofSentence'), { machine: device.name, sheet: cut ? `${paper.width} x ${paper.height}` : paper.name })}{' '}
        <span className="font-mono font-semibold">{layout}</span>, {perFace}
        {(mixed ? mixedSingles : best?.singles) ? `, ${t('packSingles').toLowerCase()}` : ''}
        {mixed ? `, ${t('packMixed').toLowerCase()}` : ''}.
      </p>
      {cut && (
        <p className="text-base font-medium" data-testid="cut-line">
          {fillVars(t(cut.pieces === 1 ? 'cutLineOne' : 'cutLine'), { w: cut.width, h: cut.height, n: cut.pieces, pw: paper.width, ph: paper.height })}
        </p>
      )}
      {why && <p className="text-sm text-muted-foreground max-w-[70ch]" data-testid="proof-why">{why}</p>}
      {mixed && (
        <p className="text-sm text-warning max-w-[70ch]" data-testid="mixed-note">
          {plainBest && (() => {
            const press = sheetsForRun(plainBest, pdfPages, runSize, sides, binding);
            const b = bigSheets(plainBest.paper, press);
            const where = plainBest.device.id === device.id && plainBest.paper.id === paper.id ? t('mixedSameSheet') : `${plainBest.device.name} / ${plainBest.paper.name}`;
            return cut || plainBest.paper.cut
              ? fillVars(t('mixedVsPlainBig'), { where, big: n(b), sheets: n(press), nowBig: n(big), now: n(sheets) })
              : fillVars(t('mixedVsPlain'), { where, sheets: n(press), now: n(sheets) });
          })()}{' '}
          {t('mixedCare')}
        </p>
      )}
      {condition && <p className="text-sm text-warning" data-testid="proof-condition">{condition}</p>}
      {!offset && onInkModeChange && (
        <div className="flex flex-wrap items-center gap-2 text-sm" role="radiogroup" aria-label={t('inkModeLabel')} data-testid="ink-mode">
          <span className="text-muted-foreground">{t('inkModeLabel')}</span>
          {modes.map(m => (
            <button key={m} type="button" role="radio" aria-checked={inkMode === m} onClick={() => onInkModeChange(m)}
              className={`rounded-md border px-2.5 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                inkMode === m ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:border-foreground/40'}`}>
              {t(m === 'cmyk' ? 'inkCmyk' : m === 'epm' ? 'inkEpm' : 'inkK')}
            </button>
          ))}
        </div>
      )}
      <dl className="flex flex-wrap gap-x-10 gap-y-2">
        {cut && (
          <Stat label={fillVars(t('cutBigFor'), { w: cut.width, h: cut.height, run })} value={n(big)}
            how={cut.pieces === 1 ? undefined : `⌈${n(sheets)} ÷ ${cut.pieces}⌉`} />
        )}
        <Stat
          label={cut ? fillVars(t('cutPressSheets'), { w: paper.width, h: paper.height }) : fillVars(t('answerSheetsFor'), { run: runSize.toLocaleString() })}
          value={sheets.toLocaleString()}
          how={plan.method === 'rounds'
            ? `${ppp * sides === 1 ? pdfPages : `⌈${pdfPages} ÷ ${ppp === 1 || sides === 1 ? ppp * sides : `(${ppp} × ${sides})`}⌉`} × ⌈${runSize.toLocaleString()} ÷ ${productions}⌉`
            : sides === 2
            ? `⌈${pdfPages} ÷ (${pagesFace} × 2)⌉ × ${runSize.toLocaleString()}`
            : `⌈${pdfPages} ÷ ${pagesFace}⌉ × ${runSize.toLocaleString()}`}
          note={plan.method === 'rounds'
            ? fillVars(t('answerRounds'), { n: productions, set: plan.setSheets, repeats: plan.repeats, total: (plan.repeats * productions).toLocaleString() })
            : undefined}
        />
        <Stat
          label={offset ? t('answerImpressions') : t('cmpClicks')}
          value={clicks.toLocaleString()}
          how={offset
            ? `${sheets.toLocaleString()} × ${sides} ${t(sides === 2 ? 'clickSides' : 'clickSide')}`
            : `${sheets.toLocaleString()} × ${sides} ${t(sides === 2 ? 'clickSides' : 'clickSide')} × ${INK_SEPARATIONS[inkMode]} ${t(INK_SEPARATIONS[inkMode] === 1 ? 'clickSep' : 'clickSeps')}`}
        />
        <Stat label={t('cmpWaste')} value={`${waste}%`} note={cut ? fillVars(t('cutWasteNote'), { w: cut.width, h: cut.height }) : undefined} />
      </dl>
      {fewer && onPickSheet && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-4" data-testid="fewer-clicks">
          <div className="max-w-[60ch] space-y-1 text-sm">
            <p className="font-semibold">{t('fewerTitle')}: {fewer.result.device.name}, {sheetName(fewer.result)}</p>
            <p className="text-muted-foreground">
              {fillVars(t('fewerBody'), { big: n(fewer.moreBig), press: n(fewer.fewerPress), clicks: n(clicksForRun(fewer.fewerPress, sides, inkMode, false)) })}
            </p>
          </div>
          <Button variant="outline" className="h-11" onClick={() => onPickSheet(fewer.result)}>{t('fewerShow')}</Button>
        </div>
      )}
      {onCheckColours && (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" className="h-11 gap-2" onClick={onCheckColours} disabled={!canCheckColours} data-testid="check-colours">
            <Droplets className="h-4 w-4" />{checkColoursLabel}
          </Button>
          {!canCheckColours && <p className="text-sm text-muted-foreground">{t('checkColoursNoPdf')}</p>}
        </div>
      )}
    </div>
  );
};

const Stat = ({ label, value, how, note }: { label: string; value: string; how?: string; note?: string }) => (
  <div>
    <dd className="font-mono text-3xl font-semibold leading-none">{value}</dd>
    <dt className="mt-1 text-sm text-muted-foreground">{label}</dt>
    {how && <div className="font-mono text-xs text-muted-foreground" data-testid="stat-how">= {how}</div>}
    {note && <div className="text-xs text-muted-foreground max-w-[34ch]" data-testid="stat-note">{note}</div>}
  </div>
);

export default AnswerCard;
