import { ImpositionResult, BindingType, PaperType, SignatureSplit, MixedImpositionResult, CoverSettings, PrintDevice } from '@/lib/types';
import { OptimizationSuggestion, NextPow2Tip, SinglesAlternative, MarginRelief, PERFECT_SPINE_GAP_MM, productionShape } from '@/lib/calculations';
import WhiteMarginOffer from './WhiteMarginOffer';
import { exportResultsPdf } from '@/lib/pdfExport';
import SheetVisualization, { MixedSheetVisualization } from './SheetVisualization';
import { Download, FileText, AlertTriangle, Layers, Lightbulb } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';
import SuggestionsList from './SuggestionsList';
import { useExportGuard } from './ExportGuardDialog';
import PackingAdvisor from './PackingAdvisor';
import { useWhiteMarginScan } from '@/hooks/useWhiteMarginScan';
import type { AdvisorResult } from '@/lib/packingAdvisor';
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
  singlesAlt?: SinglesAlternative | null;
  pdfData?: ArrayBuffer | null;
  marginRelief?: MarginRelief | null;
  onApplyRelief?: (relief: MarginRelief | null) => void;
  mixedBlockResult?: MixedImpositionResult | null;
  mixedCoverResult?: MixedImpositionResult | null;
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
}

const ResultsSection = ({
  blockResults, coverResults, wrBlock, hrBlock, wrCover, hrCover, wpdf, hpdf,
  blockSuggestions = [], coverSuggestions = [],
  pdfPages, bleed, binding, paper, cutMarks, coverEnabled, lamination, spineThickness, signatureSplit, signatureSizes, pdfFileName,
  singleCheckBlock, singleCheckCover, singleCheckDeviceName, singleCheckPaperName,
  singlesAlt = null, pdfData = null, marginRelief = null, onApplyRelief,
  mixedBlockResult, mixedCoverResult, coverSettings,
  offsetDevice = null, offsetHardErrors = [], offsetWarnings = [], runSize, nextPow2Tip = null, onApplyNextPow2,
  calculatedWith = null, currentInputs, advice = null,
}: ResultsSectionProps) => {
  const { t, lang } = useLanguage();
  const { guard, dialog: guardDialog } = useExportGuard();
  // One scan of the book, shared by the margin offer and the packing advisor.
  const scanState = useWhiteMarginScan(pdfData, wpdf, hpdf, bleed);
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
    const rows = [
      ['Type', 'Device', 'Paper', 'Layout', 'Pages/Sheet', 'Orientation', 'Waste %'],
      ...(bestBlock ? [['Block', bestBlock.device.name, `${bestBlock.paper.name} (${bestBlock.paper.width}×${bestBlock.paper.height})`,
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
      mixedBlockResult,
      mixedCoverResult,
      lang,
      coverSettings,
    });
  };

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
          {bestBlock && bestBlock.device.kind === 'offset' && (() => {
            const ppSig = bestBlock.totalPagesPerSheet * 2;
            const sigs = Math.ceil(pdfPages / ppSig);
            const sheets = sigs * (runSize ?? 1);
            return (
              <div className="rounded-md bg-muted/50 p-3 text-sm space-y-1">
                <div className="flex items-center gap-1.5 font-medium"><Layers className="h-3.5 w-3.5 text-primary" />{t('signaturePlan')}</div>
                <div className="font-mono">
                  {bestBlock.cols}×{bestBlock.rows} = {bestBlock.totalPagesPerSheet}-up → {ppSig} {t('pagesPerSignature')}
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

      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-lg">{t('bestResult')}</h3>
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

      {bestBlock && (
        <div className="space-y-3">
          <h4 className="text-sm font-medium text-muted-foreground uppercase tracking-wider">{t('bookBlockImposition')}</h4>
          <div className="max-w-md">
            <SheetVisualization
              result={bestBlock}
              wr={wrBlock}
              hr={hrBlock}
              wpdf={wpdf}
              hpdf={hpdf}
              label={t('best')}
              cutMarks={cutMarks}
              shape={productionShape(binding)}
            />
          </div>
          {marginRelief && (
            <div className="rounded-md bg-muted/50 px-3 py-2 text-xs font-mono text-muted-foreground">
              {t('whiteMarginActive')
                .replace('{short}', marginRelief.short.toFixed(1))
                .replace('{long}', marginRelief.long.toFixed(1))}
            </div>
          )}
          {onApplyRelief && bestBlock.device.kind !== 'offset' && (
            <WhiteMarginOffer
              pdfData={pdfData}
              trimW={wpdf}
              trimH={hpdf}
              bleed={bleed}
              cutMarks={cutMarks}
              wr={wrBlock}
              hr={hrBlock}
              best={bestBlock}
              relief={marginRelief}
              onApply={onApplyRelief}
              scanState={scanState}
            />
          )}
          <SuggestionsList suggestions={blockSuggestions} />
        </div>
      )}

      <PackingAdvisor advice={advice} bleed={bleed} scanState={scanState} />

      {singlesAlt && !singlesAlt.better && (
        <div className="rounded-md bg-muted/50 p-3 text-sm space-y-1">
          <div className="flex items-center gap-1.5 font-medium">
            <Layers className="h-3.5 w-3.5 text-muted-foreground" />
            {t('singlesCheckedTitle')}
          </div>
          <div className="text-muted-foreground">
            {t('singlesCheckedSame')
              .replace('{singles}', String(singlesAlt.pagesSingles))
              .replace('{paired}', String(singlesAlt.pagesPaired))
              .replace('{sheet}', singlesAlt.result.paper.name)}
          </div>
        </div>
      )}

      {singlesAlt?.better && (
        <div className="space-y-3">
          <h4 className="text-sm font-medium text-muted-foreground uppercase tracking-wider">{t('singlesAltTitle')}</h4>
          <div className="rounded-md border border-primary/40 bg-primary/5 p-3 text-sm space-y-1">
            <div className="font-medium">
              {t('singlesAltLead')
                .replace('{singles}', String(singlesAlt.pagesSingles))
                .replace('{paired}', String(singlesAlt.pagesPaired))
                .replace('{gain}', String(singlesAlt.pagesSingles - singlesAlt.pagesPaired))
                .replace('{sheet}', singlesAlt.result.paper.name)}
            </div>
            <div className="text-muted-foreground">
              {t('singlesAltWhy').replace('{gap}', String(PERFECT_SPINE_GAP_MM))}
            </div>
            {(singlesAlt.cutMarksNeeded != null || singlesAlt.bleedNeeded != null) && (
              <div className="font-medium">
                {t('singlesNeedsSettings').replace('{settings}', [
                  singlesAlt.cutMarksNeeded != null
                    ? t('singlesSettingCut').replace('{v}', String(singlesAlt.cutMarksNeeded)).replace('{now}', String(cutMarks))
                    : null,
                  singlesAlt.bleedNeeded != null
                    ? t('singlesSettingBleed').replace('{v}', String(singlesAlt.bleedNeeded)).replace('{now}', String(bleed))
                    : null,
                ].filter(Boolean).join(' · '))}
              </div>
            )}
            {singlesAlt.needsMargin && (
              <div className="flex gap-2 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  {t(pdfData ? 'singlesNeedsMargin' : 'singlesNeedsMarginNoPdf')
                    .replace('{relief}', String(Math.max(singlesAlt.reliefNeeded?.short ?? 0, singlesAlt.reliefNeeded?.long ?? 0).toFixed(1)))
                    .replace('{white}', String(singlesAlt.whiteNeeded ?? 0))}
                </span>
              </div>
            )}
          </div>
          <div className="max-w-md">
            <SheetVisualization
              result={singlesAlt.result}
              wr={singlesAlt.wr}
              hr={singlesAlt.hr}
              wpdf={wpdf}
              hpdf={hpdf}
              label={t('singlesAltTitle')}
              cutMarks={cutMarks}
              shape={{ kind: 'single' }}
            />
          </div>
        </div>
      )}

      {mixedBlockResult && (
        <div className="space-y-3">
          <h4 className="text-sm font-medium text-muted-foreground uppercase tracking-wider">{t('bookBlockMixed')}</h4>
          <div className="max-w-md">
            <MixedSheetVisualization
              result={mixedBlockResult}
              wr={wrBlock}
              hr={hrBlock}
              label={t('mixed')}
              cutMarks={cutMarks}
            />
          </div>
        </div>
      )}

      {bestCover && (
        <div className="space-y-3">
          <h4 className="text-sm font-medium text-muted-foreground uppercase tracking-wider">{t('coverImposition')}</h4>
          <div className="max-w-md">
            <SheetVisualization
              result={bestCover}
              wr={wrCover || 0}
              hr={hrCover || 0}
              wpdf={wpdf}
              hpdf={hpdf}
              label={t('best')}
              cutMarks={cutMarks}
            />
          </div>
          <SuggestionsList suggestions={coverSuggestions} />
        </div>
      )}

      {mixedCoverResult && (
        <div className="space-y-3">
          <h4 className="text-sm font-medium text-muted-foreground uppercase tracking-wider">{t('coverMixed')}</h4>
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
