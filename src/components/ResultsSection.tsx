import { ImpositionResult, BindingType, PaperType, SignatureSplit, MixedImpositionResult, CoverSettings } from '@/lib/types';
import { OptimizationSuggestion } from '@/lib/calculations';
import { exportResultsPdf } from '@/lib/pdfExport';
import SheetVisualization, { MixedSheetVisualization } from './SheetVisualization';
import { Download, FileText, Lightbulb } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';
import { TranslationKey } from '@/lib/translations';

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
  pdfFileName?: string;
  singleCheckBlock?: ImpositionResult | null;
  singleCheckCover?: ImpositionResult | null;
  singleCheckDeviceName?: string;
  singleCheckPaperName?: string;
  mixedBlockResult?: MixedImpositionResult | null;
  mixedCoverResult?: MixedImpositionResult | null;
  coverSettings?: CoverSettings;
}

const ResultsSection = ({
  blockResults, coverResults, wrBlock, hrBlock, wrCover, hrCover, wpdf, hpdf,
  blockSuggestions = [], coverSuggestions = [],
  pdfPages, bleed, binding, paper, cutMarks, coverEnabled, lamination, spineThickness, signatureSplit, pdfFileName,
  singleCheckBlock, singleCheckCover, singleCheckDeviceName, singleCheckPaperName,
  mixedBlockResult, mixedCoverResult, coverSettings
}: ResultsSectionProps) => {
  const { t, lang } = useLanguage();
  const bestBlock = blockResults[0] || null;
  const bestCover = coverResults[0] || null;

  const exportCSV = () => {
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

  const exportPdf = () => {
    exportResultsPdf({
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
            />
          </div>
          <SuggestionsList suggestions={blockSuggestions} />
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

const SuggestionsList = ({ suggestions }: { suggestions: OptimizationSuggestion[] }) => {
  const { t } = useLanguage();
  if (suggestions.length === 0) return null;
  const formatSug = (s: OptimizationSuggestion) => {
    const totalDelta = Math.max(Math.abs(s.bleedDelta), Math.abs(s.cutMarksDelta));
    const prefixKey: TranslationKey =
      s.kind === 'both' ? 'sugReducingBoth' :
      s.kind === 'bleed' ? 'sugReducingBleed' : 'sugReducingCutMarks';
    return `${t(prefixKey)} ${totalDelta} ${t('sugMm')} ${t('sugOn')} ${s.deviceName} / ${s.paperName}`;
  };
  return (
    <div className="rounded-lg border border-dashed border-primary/30 bg-primary/5 p-3 space-y-1.5">
      <div className="flex items-center gap-1.5 text-sm font-medium text-primary">
        <Lightbulb className="h-4 w-4" />
        {t('optimizationTips')}
      </div>
      {suggestions.map((s, i) => (
        <p key={i} className="text-sm text-muted-foreground">
          {formatSug(s)} → <span className="font-semibold text-foreground">{s.pagesPerSheet} {t('perSheet')}</span> ({s.waste}% {t('waste')})
        </p>
      ))}
    </div>
  );
};

export default ResultsSection;
