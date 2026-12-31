import type React from 'react';
import { ImpositionResult, BindingType, PaperType, SignatureSplit, MixedImpositionResult, CoverSettings, PrintDevice } from '@/lib/types';
import { pagesPerProduction, OptimizationSuggestion, NextPow2Tip, SinglesAlternative, MarginRelief, PERFECT_SPINE_GAP_MM, isFlatWork, productionShape, coverShape } from '@/lib/calculations';
import { exportResultsPdf } from '@/lib/pdfExport';
import SheetVisualization, { MixedSheetVisualization } from './SheetVisualization';
import { Download, FileText, AlertTriangle, Layers, Lightbulb } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';
import SuggestionsList from './SuggestionsList';
import { useExportGuard } from './ExportGuardDialog';
import PackingAdvisor from './PackingAdvisor';
import type { WhiteMarginScanState } from '@/hooks/useWhiteMarginScan';
import type { AdvisorResult, PackingChoice } from '@/lib/packingAdvisor';
import type { PdfInfo } from '@/lib/types';
import { checkImpositionReport, type CalcSnapshot } from '@/lib/exportGuard';

interface ResultsSectionProps {
  blockResults: ImpositionResult[];
  coverResults: ImpositionResult[];
  wrBlock: number;
  hrBlock: number;
  wrCover?: number;
  hrCover?: number;
  wpdf: number;
  hpdf: number;
  blockSuggestions?: OptimizationSuggestion[];
  coverSuggestions?: OptimizationSuggestion[];
  pdfPages: number;
  bleed: number;
  binding: BindingType;
  paper: PaperType;
  cutMarks: number;
  coverEnabled: boolean;
  lamination: number;
  spineThickness?: number;
  signatureSplit?: SignatureSplit | null;
  /** The signature spread in book order, e.g. [16,16,16,16,20]. */
  signatureSizes?: number[];
  pdfFileName?: string;
  singleCheckBlock?: ImpositionResult | null;
  singleCheckCover?: ImpositionResult | null;
  singleCheckDeviceName?: string;
  singleCheckPaperName?: string;
  singleCheckBlockDims?: { wr: number; hr: number };
  singlesAlt?: SinglesAlternative | null;
  pdfData?: ArrayBuffer | null;
  marginRelief?: MarginRelief | null;
  onApplyRelief?: (relief: MarginRelief | null) => void;
  mixedBlockResult?: MixedImpositionResult | null;
  mixedCoverResult?: MixedImpositionResult | null;
  /** The mixed layout is the best by itself, not a picked option (v4.31); `mixedDims` is its
   *  production size, `wrBlock` / `hrBlock` stay those of the plain grid. */
  bestIsMixed?: boolean;
  mixedDims?: { wr: number; hr: number };
  coverSettings?: CoverSettings;
  // Offset (KBA) extras — null/empty when no offset device is active.
  offsetDevice?: PrintDevice | null;
  offsetHardErrors?: string[];
  offsetWarnings?: string[];
  runSize?: number;
  nextPow2Tip?: NextPow2Tip | null;
  onApplyNextPow2?: (tip: NextPow2Tip) => void;
  /** What Calculate ran with vs what the inputs say now — the export guard compares them. */
  calculatedWith?: CalcSnapshot | null;
  currentInputs?: CalcSnapshot;
  /** Every packing option, computed with the last Calculate. */
  advice?: AdvisorResult | null;
  /** Binding the block is LAID OUT as — 'free-bind' when an applied option
   *  imposes a perfect-bound book in singles. Drives the drawing only. */
  layoutBinding?: BindingType;
  pdfInfo?: PdfInfo;
  /** The applied "Use this" option, and its one-line description for the report. */
  packing?: PackingChoice | null;
  packingNote?: string | null;
  /** What the applied option asks of the file, for the report. */
  packingNeeds?: string | null;
  onUseOption?: (c: PackingChoice) => void;
  /** When the best block came out as single pages: what the best pairs gave. */
  pairsBestPages?: number;
  /** One scan of the book, shared with the paper-size check (owned by Index). */
  scanState: WhiteMarginScanState;
  /** The options list is folded behind the answer card (v3.0). */
  optionsOpen?: boolean;
  /** Imposinator Proof (v4.0): the caption above the big proof, the strip below it. */
  proofHeader?: React.ReactNode;
  proofStrip?: React.ReactNode;
  /** The options list lives in the details tabs instead. */
  hideAdvisor?: boolean;
  onOptionsOpenChange?: (open: boolean) => void;
}

const ResultsSection = ({
  blockResults, coverResults, wrBlock, hrBlock, wrCover, hrCover, wpdf, hpdf,
  blockSuggestions = [], coverSuggestions = [],
  pdfPages, bleed, binding, paper, cutMarks, coverEnabled, lamination, spineThickness, signatureSplit, signatureSizes, pdfFileName,
  singleCheckBlock, singleCheckCover, singleCheckDeviceName, singleCheckPaperName, singleCheckBlockDims,
  singlesAlt = null, pdfData = null, marginRelief = null, onApplyRelief,
  mixedBlockResult, mixedCoverResult, bestIsMixed = false, mixedDims, coverSettings,
  offsetDevice = null, offsetHardErrors = [], offsetWarnings = [], runSize, nextPow2Tip = null, onApplyNextPow2,
  calculatedWith = null, currentInputs, advice = null,
  layoutBinding, pdfInfo, packing = null, packingNote = null, packingNeeds = null, onUseOption, scanState, pairsBestPages, optionsOpen = true, onOptionsOpenChange, proofHeader, proofStrip, hideAdvisor = false,
}: ResultsSectionProps) => {
  const { t, lang } = useLanguage();
  const { guard, dialog: guardDialog } = useExportGuard();
  // The options list is computed from the standard settings; while one is in
  // use its cut marks are the option's, so compare against what they were.
  const cutMarksStandard = (packing as (PackingChoice & { prev?: { cutMarks: number } }) | null)?.prev?.cutMarks ?? cutMarks;
  const bestBlock = blockResults[0] || null;
  const bestCover = coverResults[0] || null;

  // Guard rails (v2.0): the report must not mix an older Calculate with
  // today's inputs, and its numbers must re-derive. See src/lib/exportGuard.ts.
  const reportIssues = () => currentInputs ? checkImpositionReport({
    calculatedWith, current: currentInputs,
    bestBlock, bestCover,
    wrBlock, hrBlock, wrCover, hrCover,
    spineThickness, paperThickness: paper.thickness,
    signatureSizes,
  }) : [];

  const exportCSV = () => void guard(reportIssues(), writeCSV, t('guardOkReport'));
  const writeCSV = () => {
    const mixedRow = mixedChosen && mixedBlockResult
      ? [[bestIsMixed ? 'Block (best, mixed)' : 'Block (your choice, mixed)', mixedBlockResult.device.name, `${mixedBlockResult.paper.name} (${mixedBlockResult.paper.width}×${mixedBlockResult.paper.height})`,
          `A ${mixedBlockResult.zoneA.cols}×${mixedBlockResult.zoneA.rows} + B ${mixedBlockResult.zoneB.cols}×${mixedBlockResult.zoneB.rows}`, String(mixedBlockResult.totalPagesPerSheet), 'mixed', String(mixedBlockResult.waste)]]
      : [];
    const rows = [
      ['Type', 'Device', 'Paper', 'Layout', 'Pages/Sheet', 'Orientation', 'Waste %'],
      ...mixedRow,
      ...(bestBlock ? [[bestIsMixed ? 'Block (without mixing)' : 'Block', bestBlock.device.name, `${bestBlock.paper.name} (${bestBlock.paper.width}×${bestBlock.paper.height})`,
        `${bestBlock.cols}×${bestBlock.rows}`, String(bestBlock.totalPagesPerSheet), bestBlock.orientation, String(bestBlock.waste)]] : []),
      ...(bestCover ? [['Cover', bestCover.device.name, `${bestCover.paper.name} (${bestCover.paper.width}×${bestCover.paper.height})`,
        `${bestCover.cols}×${bestCover.rows}`, String(bestCover.totalPagesPerSheet), bestCover.orientation, String(bestCover.waste)]] : []),
    ];
    const csv = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'imposition-results.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = () => void guard(reportIssues(), writePdf, t('guardOkReport'));
  const writePdf = () => {
    // async only because the embedded report font is loaded on demand
    return exportResultsPdf({
      pdfWidth: wpdf,
      pdfHeight: hpdf,
      pdfPages,
      bleed,
      binding,
      paper,
      cutMarks,
      wrBlock,
      hrBlock,
      wrCover,
      hrCover,
      spineThickness,
      coverEnabled,
      lamination,
      signatureSplit,
      signatureSizes,
      pdfFileName,
      bestBlock,
      bestCover,
      blockSuggestions,
      coverSuggestions,
      singleCheckBlock,
      singleCheckCover,
      singleCheckDeviceName,
      singleCheckPaperName,
      singleCheckBlockDims,
      mixedBlockResult,
      mixedCoverResult,
      lang,
      coverSettings,
      packingNote,
      packingNeeds,
      packingMixed: !!packing?.mixed || bestIsMixed,
      mixedDims,
      layoutBinding,
    });
  };

  // A mixed-orientation choice is the result, so it is shown first; the plain
  // grid on the same sheet follows for comparison (v2.8).
  const mixedChosen = (!!packing?.mixed || bestIsMixed) && !!mixedBlockResult;
  const mixedSize = mixedDims ?? { wr: wrBlock, hr: hrBlock };
  const mixedBlockSection = (title: string) => mixedBlockResult && (
    <div className="space-y-3">
      <h4 className="text-sm font-semibold text-foreground">{title}</h4>
      <div className="max-w-md">
        <MixedSheetVisualization
          result={mixedBlockResult}
          wr={mixedSize.wr}
          hr={mixedSize.hr}
          label={t('mixed')}
          cutMarks={cutMarks}
        />
      </div>
    </div>
  );

  if (!bestBlock && !bestCover) {
    return (
      <div className="text-center text-muted-foreground py-12">
        {t('noResults')}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {guardDialog}
      <div className="flex items-center justify-between">
        {proofHeader ? <span /> : <h3 className="font-semibold text-lg">{t('bestResult')}</h3>}
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={exportPdf} className="gap-1.5">
            <FileText className="h-3.5 w-3.5" />
            {t('exportPdf')}
          </Button>
          <Button variant="outline" size="sm" onClick={exportCSV} className="gap-1.5">
            <Download className="h-3.5 w-3.5" />
            {t('exportCsv')}
          </Button>
        </div>
      </div>

      {/* Proof view: the chosen mixed sheet is THE drawing under the sentence (v4.16);
          the plain grid drawn there read as a preview that had not updated. */}
      {mixedChosen && !proofHeader && mixedBlockSection(t('chosenImposition'))}

      {bestBlock && (
        <div className="space-y-4">
          {proofHeader ?? (
            <h4 className="text-sm font-semibold text-foreground">
              {mixedChosen ? t('gridSameSheet') : packing ? t('chosenImposition') : t('bookBlockImposition')}
            </h4>
          )}
          <div className={proofHeader ? 'rounded-md border bg-secondary/40 p-4 sm:p-6' : 'max-w-md'} data-testid={proofHeader ? 'proof' : undefined}>
            {proofHeader && mixedChosen && mixedBlockResult ? (
              <MixedSheetVisualization
                result={mixedBlockResult}
                wr={mixedSize.wr}
                hr={mixedSize.hr}
                cutMarks={cutMarks}
                size={520}
                plain
              />
            ) : (
              <SheetVisualization
                result={bestBlock}
                wr={wrBlock}
                hr={hrBlock}
                wpdf={wpdf}
                hpdf={hpdf}
                label={proofHeader ? undefined : t('best')}
                cutMarks={cutMarks}
                shape={productionShape(layoutBinding ?? binding)}
                bleed={bleed}
                size={proofHeader ? 520 : 260}
                rulers={!!proofHeader}
              />
            )}
          </div>
          {proofStrip}
          {!mixedChosen && bestBlock.singles && pairsBestPages !== undefined && (
            <div className="rounded-md border border-primary/40 bg-primary/5 px-3 py-2 text-sm" data-testid="singles-won">
              {t('singlesWon')
                .replace('{singles}', String(bestBlock.totalPagesPerSheet))
                .replace('{pairs}', String(pairsBestPages))
                .replace('{sheet}', bestBlock.paper.name)}
            </div>
          )}
        </div>
      )}

      {/* Offset (KBA) info block */}
      {offsetDevice && (
        <div className="space-y-2">
          {offsetHardErrors.length > 0 && (
            <Alert variant="destructive" className="py-2">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                <div className="font-semibold">{t('offsetHardError')}</div>
                <ul className="list-disc pl-5 text-sm">
                  {offsetHardErrors.map((m, i) => <li key={i}>{m}</li>)}
                </ul>
              </AlertDescription>
            </Alert>
          )}
          {offsetWarnings.length > 0 && (
            <Alert className="py-2">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                <div className="font-semibold">{t('offsetWarnings')}</div>
                <ul className="list-disc pl-5 text-sm">
                  {offsetWarnings.map((m, i) => <li key={i}>{m}</li>)}
                </ul>
              </AlertDescription>
            </Alert>
          )}
          {(offsetDevice.makeReadyWaste != null || (runSize != null && offsetDevice.minEconomicalRun != null && runSize < offsetDevice.minEconomicalRun)) && (
            <div className="rounded-md bg-muted/50 p-3 text-sm space-y-1">
              {offsetDevice.makeReadyWaste != null && (
                <div><span className="text-muted-foreground">{t('makeReadyLine')}:</span> <span className="font-mono">+{offsetDevice.makeReadyWaste} {t('sheetsNeeded')}</span></div>
              )}
              {runSize != null && offsetDevice.minEconomicalRun != null && runSize < offsetDevice.minEconomicalRun && (
                <div className="text-destructive">⚠ {t('minRunWarning')} ({runSize} &lt; {offsetDevice.minEconomicalRun})</div>
              )}
            </div>
          )}
          {nextPow2Tip && (
            <div className="rounded-md border border-primary/40 bg-primary/5 p-3 text-sm flex items-center gap-3">
              <Lightbulb className="h-4 w-4 text-primary shrink-0" />
              <div className="flex-1">
                {t('nextPow2Tip')}: <span className="font-mono font-semibold">{nextPow2Tip.from}→{nextPow2Tip.to}</span>
                {nextPow2Tip.deltaBleed !== 0 && <> — {t('reduceBleedBy')} {Math.abs(nextPow2Tip.deltaBleed)} mm</>}
                {nextPow2Tip.deltaCutMarks !== 0 && <> — {t('reduceCutMarksBy')} {Math.abs(nextPow2Tip.deltaCutMarks)} mm</>}
              </div>
              {onApplyNextPow2 && (
                <Button size="sm" variant="secondary" onClick={() => onApplyNextPow2(nextPow2Tip)}>{t('nextPow2Apply')}</Button>
              )}
            </div>
          )}
          {bestBlock && !mixedChosen && bestBlock.device.kind === 'offset' && !isFlatWork(binding) && (() => {
            // Pages per signature = productions × pages each carries × 2 sides.
            // It counted a pair as ONE page (from before perfect binding imposed
            // in pairs), which doubled the sheets: 7,500 instead of 3,750.
            const ppp = bestBlock.pagesPerProduction ?? (bestBlock.singles ? 1 : pagesPerProduction(layoutBinding ?? binding));
            const ppSig = bestBlock.totalPagesPerSheet * ppp * 2;
            const sigs = Math.ceil(pdfPages / ppSig);
            const sheets = sigs * (runSize ?? 1);
            return (
              <div className="rounded-md bg-muted/50 p-3 text-sm space-y-1">
                <div className="flex items-center gap-1.5 font-medium"><Layers className="h-3.5 w-3.5 text-primary" />{t('signaturePlan')}</div>
                <div className="font-mono">
                  {bestBlock.cols}×{bestBlock.rows} = {bestBlock.totalPagesPerSheet}-up{ppp > 1 ? ` × ${ppp}` : ''} × 2 → {ppSig} {t('pagesPerSignature')}
                </div>
                <div className="font-mono text-muted-foreground">
                  {pdfPages}pp ÷ {ppSig} = {sigs} {t('signaturesNeeded')}
                  {runSize != null && <> · {sigs} × {runSize} = {sheets} {t('sheetsNeeded')}</>}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {pdfInfo && !hideAdvisor && (
        <PackingAdvisor
          advice={advice}
          pdf={pdfInfo}
          bleed={bleed}
          binding={binding}
          cutMarks={cutMarksStandard}
          scanState={scanState}
          active={packing}
          onUse={onUseOption}
          collapsed={!optionsOpen}
          onToggle={onOptionsOpenChange ? () => onOptionsOpenChange(!optionsOpen) : undefined}
        />
      )}



      {!mixedChosen && mixedBlockSection(t('bookBlockMixed'))}

      {bestCover && (
        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-foreground">{t('coverImposition')}</h4>
          <div className="max-w-md">
            <SheetVisualization
              result={bestCover}
              wr={wrCover || 0}
              hr={hrCover || 0}
              wpdf={wpdf}
              hpdf={hpdf}
              label={t('best')}
              cutMarks={cutMarks}
              shape={pdfInfo && spineThickness !== undefined
                ? coverShape(pdfInfo, bleed, binding, spineThickness, coverSettings, lamination)
                : undefined}
            />
          </div>
          <SuggestionsList suggestions={coverSuggestions} />
        </div>
      )}

      {mixedCoverResult && (
        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-foreground">{t('coverMixed')}</h4>
          <div className="max-w-md">
            <MixedSheetVisualization
              result={mixedCoverResult}
              wr={wrCover || 0}
              hr={hrCover || 0}
              label={t('mixed')}
              cutMarks={cutMarks}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default ResultsSection;
