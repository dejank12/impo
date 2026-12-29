import { useState, useMemo, useEffect, useRef } from 'react';
import { PrintDevice, PaperSize, ImpositionResult, MixedImpositionResult, PdfInfo, BindingType, CoverSettings, DeviceMode } from '@/lib/types';
import { calcImposition, calcMixedImposition, calcOptimizationSuggestions, calcCoverDimensions, calcSpineThickness, applyDeviceMode, productionShape, coverShape, calcRealDimensions, getBestResults, isFlatWork, pagesPerProduction } from '@/lib/calculations';
import { adviseImposition, type PackingChoice } from '@/lib/packingAdvisor';
import type { WhiteMarginScanState } from '@/hooks/useWhiteMarginScan';
import PackingAdvisor from './PackingAdvisor';
import SheetVisualization, { MixedSheetVisualization } from './SheetVisualization';
import SuggestionsList from './SuggestionsList';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronDown, Search } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';

export interface SingleCheckResults {
  blockResult: ImpositionResult | null;
  coverResult: ImpositionResult | null;
  deviceName: string;
  paperName: string;
  /** Production size of blockResult — the singles size when singles won. */
  blockDims?: { wr: number; hr: number };
}

interface SinglePaperCheckProps {
  devices: PrintDevice[];
  paperSizes: PaperSize[];
  deviceMode?: DeviceMode;
  wrBlock: number;
  hrBlock: number;
  wrCover?: number;
  hrCover?: number;
  cutMarks: number;
  coverEnabled: boolean;
  wpdf: number;
  hpdf: number;
  onResultsChange?: (results: SingleCheckResults | null) => void;
  mixedOrientations?: boolean;
  pdfInfo?: PdfInfo;
  bleed?: number;
  binding?: BindingType;
  lamination?: number;
  coverSettings?: CoverSettings;
  pdfPages?: number;
  paperThickness?: number;
  /** For the options list on this sheet. */
  scanState?: WhiteMarginScanState;
  activeChoice?: PackingChoice | null;
  onUseOption?: (c: PackingChoice) => void;
  /** Opened from a compare-table row (v3.0): device + sheet, and a nonce so a
   *  second click on the same row still opens and scrolls. */
  selection?: { deviceId: string; paperId: string; nonce: number } | null;
}

const SinglePaperCheck = ({
  devices, paperSizes, deviceMode = 'duplex', wrBlock, hrBlock, wrCover, hrCover, cutMarks, coverEnabled, wpdf, hpdf, onResultsChange, mixedOrientations,
  pdfInfo, bleed, binding, lamination = 0, coverSettings, pdfPages, paperThickness,
  scanState, activeChoice = null, onUseOption, selection = null,
}: SinglePaperCheckProps) => {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [selectedPaperId, setSelectedPaperId] = useState<string>('');
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!selection) return;
    setSelectedDeviceId(selection.deviceId);
    setSelectedPaperId(selection.paperId);
    setOpen(true);
    setTimeout(() => rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  }, [selection]);

  const filteredPapers = useMemo(
    () => paperSizes.filter(p => p.deviceId === selectedDeviceId),
    [paperSizes, selectedDeviceId]
  );

  const rawSelectedDevice = devices.find(d => d.id === selectedDeviceId);
  const selectedDevice = rawSelectedDevice ? applyDeviceMode(rawSelectedDevice, deviceMode) : undefined;
  const selectedPaper = filteredPapers.find(p => p.id === selectedPaperId);

  const handleDeviceChange = (id: string) => {
    setSelectedDeviceId(id);
    setSelectedPaperId('');
  };

  // Perfect binding: pairs AND single pages, ranked in pages (v2.4, same rule
  // as the main calculation). 210 × 240 on 705 × 520: 4 in pairs, 6 singly.
  const singlesDims = useMemo(
    () => (pdfInfo && bleed !== undefined && binding === 'perfect' ? calcRealDimensions(pdfInfo, bleed, 'free-bind') : null),
    [pdfInfo, bleed, binding],
  );
  const blockResults = useMemo(() => {
    if (!selectedDevice || !selectedPaper) return [];
    const ppp = binding ? pagesPerProduction(binding) : 1;
    const pairs = calcImposition(wrBlock, hrBlock, selectedDevice, selectedPaper, cutMarks, undefined, undefined, !!binding && isFlatWork(binding)).map(r => ({ ...r, pagesPerProduction: ppp }));
    const singles = singlesDims
      ? calcImposition(singlesDims.wr, singlesDims.hr, selectedDevice, selectedPaper, cutMarks).map(r => ({ ...r, pagesPerProduction: 1, singles: true }))
      : [];
    return getBestResults([...pairs, ...singles]);
  }, [selectedDevice, selectedPaper, wrBlock, hrBlock, cutMarks, singlesDims, binding]);
  const dimsOf = (r: ImpositionResult) => (r.singles && singlesDims ? singlesDims : { wr: wrBlock, hr: hrBlock });

  const coverResultsList = useMemo(() => {
    if (!selectedDevice || !selectedPaper || !coverEnabled || !wrCover || !hrCover) return [];
    return calcImposition(wrCover, hrCover, selectedDevice, selectedPaper, cutMarks, undefined, undefined, true);
  }, [selectedDevice, selectedPaper, coverEnabled, wrCover, hrCover, cutMarks]);

  const mixedBlock = useMemo(() => {
    if (!mixedOrientations || !selectedDevice || !selectedPaper) return null;
    return calcMixedImposition(wrBlock, hrBlock, selectedDevice, selectedPaper, cutMarks, !!binding && isFlatWork(binding));
  }, [mixedOrientations, selectedDevice, selectedPaper, wrBlock, hrBlock, cutMarks, binding]);

  const mixedCover = useMemo(() => {
    if (!mixedOrientations || !selectedDevice || !selectedPaper || !coverEnabled || !wrCover || !hrCover) return null;
    return calcMixedImposition(wrCover, hrCover, selectedDevice, selectedPaper, cutMarks, true);
  }, [mixedOrientations, selectedDevice, selectedPaper, coverEnabled, wrCover, hrCover, cutMarks]);

  // The block's alternatives on THIS sheet: the same options list as the
  // results (v2.3) — it replaced the old "reduce the bleed" tips, which cut
  // the bleed everywhere and repeated themselves.
  const sheetAdvice = useMemo(() => {
    if (!selectedDevice || !selectedPaper || !pdfInfo || bleed === undefined || !binding) return null;
    return adviseImposition({ pdf: pdfInfo, bleed, cutMarks, binding, devices: [selectedDevice], papers: [selectedPaper] }, 6);
  }, [selectedDevice, selectedPaper, pdfInfo, bleed, binding, cutMarks]);

  const coverSuggestions = useMemo(() => {
    if (!selectedDevice || !selectedPaper || !pdfInfo || bleed === undefined || !binding || !coverEnabled) return [];
    const best = coverResultsList[0] || null;
    if (!best || !pdfPages || !paperThickness) return [];
    const spine = calcSpineThickness(pdfPages, paperThickness);
    const calcDims = (b: number) => {
      const dims = calcCoverDimensions(pdfInfo, b, binding, spine, coverSettings);
      return { wr: dims.wr + 2 * lamination, hr: dims.hr + 2 * lamination };
    };
    return calcOptimizationSuggestions(
      pdfInfo, bleed, cutMarks, binding, [selectedDevice], [selectedPaper], best, calcDims, true
    );
  }, [selectedDevice, selectedPaper, pdfInfo, bleed, binding, cutMarks, coverEnabled, coverResultsList, pdfPages, paperThickness, lamination, coverSettings]);

  useEffect(() => {
    if (!selectedDevice || !selectedPaper) {
      onResultsChange?.(null);
      return;
    }
    const bestBlock = blockResults[0] || null;
    const bestCover = coverResultsList[0] || null;
    if (!bestBlock && !bestCover) {
      onResultsChange?.(null);
      return;
    }
    onResultsChange?.({
      blockResult: bestBlock,
      coverResult: bestCover,
      deviceName: selectedDevice.name,
      paperName: `${selectedPaper.name} (${selectedPaper.width}×${selectedPaper.height})`,
      blockDims: bestBlock ? dimsOf(bestBlock) : undefined,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blockResults, coverResultsList, selectedDevice, selectedPaper, onResultsChange, singlesDims, wrBlock, hrBlock]);

  return (
    <div ref={rootRef} className="rounded-lg border-2 border-primary/40 bg-primary/5 p-4 mt-2" data-testid="paper-check">
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger className="flex items-center gap-2 w-full text-left py-1 group">
          <Search className="h-5 w-5 text-primary" />
          <span className="font-bold text-base text-primary">{t('checkSpecificPaper')}</span>
          <ChevronDown className={`h-4 w-4 text-muted-foreground ml-auto transition-transform ${open ? 'rotate-180' : ''}`} />
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-4 pt-3">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-muted-foreground">{t('device')}</label>
            <Select value={selectedDeviceId} onValueChange={handleDeviceChange}>
              <SelectTrigger>
                <SelectValue placeholder={t('selectDevice')} />
              </SelectTrigger>
              <SelectContent>
                {devices.map(d => (
                  <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-muted-foreground">{t('paperSize')}</label>
            <Select value={selectedPaperId} onValueChange={setSelectedPaperId} disabled={!selectedDeviceId}>
              <SelectTrigger>
                <SelectValue placeholder={t('selectPaper')} />
              </SelectTrigger>
              <SelectContent>
                {filteredPapers.map(p => (
                  <SelectItem key={p.id} value={p.id}>{p.name} ({p.width}×{p.height})</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {selectedDevice && selectedPaper && blockResults.length === 0 && (
          <div className="text-sm text-muted-foreground text-center py-4">
            {t('pagesDontFit')}
          </div>
        )}

        {blockResults.length > 0 && (
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-foreground">{t('block')}</h4>
            <div className="grid gap-3 md:grid-cols-2">
              {blockResults.map((r, i) => (
                <SheetVisualization
                  key={`block-${i}`}
                  result={r}
                  wr={dimsOf(r).wr}
                  hr={dimsOf(r).hr}
                  wpdf={wpdf}
                  hpdf={hpdf}
                  label={`${r.orientation === 'portrait' ? t('portrait') : t('landscape')}${r.singles ? ` · ${t('packSingles')}` : ''}`}
                  cutMarks={cutMarks}
                  shape={r.singles ? { kind: 'single' } : binding ? productionShape(binding) : undefined}
                  bleed={bleed}
                />
              ))}
            </div>
            {mixedBlock && (
              <div className="mt-2">
                <MixedSheetVisualization result={mixedBlock} wr={wrBlock} hr={hrBlock} label={t('mixed')} cutMarks={cutMarks} />
              </div>
            )}
            {sheetAdvice && pdfInfo && scanState && binding && bleed !== undefined && (
              <PackingAdvisor
                advice={sheetAdvice}
                pdf={pdfInfo}
                bleed={bleed}
                binding={binding}
                cutMarks={cutMarks}
                scanState={scanState}
                active={activeChoice}
                onUse={onUseOption}
                title={t('packTitleSheet')}
                lead={t('packLeadSheet')}
              />
            )}
          </div>
        )}

        {coverResultsList.length > 0 && (
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-foreground">{t('cover')}</h4>
            <div className="grid gap-3 md:grid-cols-2">
              {coverResultsList.map((r, i) => (
                <SheetVisualization
                  key={`cover-${i}`}
                  result={r}
                  wr={wrCover || 0}
                  hr={hrCover || 0}
                  wpdf={wpdf}
                  hpdf={hpdf}
                  label={r.orientation === 'portrait' ? t('portrait') : t('landscape')}
                  cutMarks={cutMarks}
                  shape={pdfInfo && binding && bleed !== undefined && pdfPages && paperThickness
                    ? coverShape(pdfInfo, bleed, binding, calcSpineThickness(pdfPages, paperThickness), coverSettings, lamination)
                    : undefined}
                />
              ))}
            </div>
            {mixedCover && (
              <div className="mt-2">
                <MixedSheetVisualization result={mixedCover} wr={wrCover || 0} hr={hrCover || 0} label={t('mixed')} cutMarks={cutMarks} />
              </div>
            )}
            <SuggestionsList suggestions={coverSuggestions} />
          </div>
        )}
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
};

export default SinglePaperCheck;
