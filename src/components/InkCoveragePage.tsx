import { useState, useRef, useMemo, useCallback, useEffect, type ReactNode, type CSSProperties } from 'react';
import { FileText, AlertTriangle, CheckCircle, Info, Droplets, Loader2, ChevronRight, Download, FileDown, Lightbulb, X, Copy, Check, FilePlus2, FolderDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import BindingSelector from '@/components/BindingSelector';
import NumberInput from '@/components/NumberInput';
import SignatureSection from '@/components/SignatureSection';
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from '@/components/ui/collapsible';
import PaperSelector from '@/components/PaperSelector';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BindingType, PaperType, PaperSize, PrintDevice, PageColorResult, SheetColorResult, DetectedColorSpace } from '@/lib/types';
import { detectColorSpace, detectColorSpaceDeep, detectRgbBlendingGroup, analyzePdfColors, composeSheets, composeSides, yieldToBrowser, type CmykOverride } from '@/lib/inkAnalysis';
import { pagesOfSheets, pitstopRanges, parsePageList } from '@/lib/pageLists';
import { classifySheetSides, groupBySides, type SidesLabel, type SheetSides } from '@/lib/sheetSides';
import { summariseCoverage } from '@/lib/coverageSummary';
import { sheetCoverage, pagesThatFit, samePage, HP_MAX_SHEET, type CoverageImposition } from '@/lib/sheetCoverage';
import SheetCoverageCard from './SheetCoverageCard';
import { bestImpositionFor, type BestImpositionJob } from '@/lib/bestImposition';
import { planSignatures } from '@/lib/signatureSpread';
import { fillsFor, planPressSheets, type PressJob, type SheetFill } from '@/lib/pressSheets';
import PressSheetsCard, { FILL_KEY } from './PressSheetsCard';
import SetsConfirm from './SetsConfirm';
import { copyText } from '@/lib/plainHttp';
import type { ColourHandoff } from '@/lib/colourHandoff';
import { parseApfillXls } from '@/lib/apfillImport';
import type { ApfillPageDims } from '@/lib/apfillImport';
import { extractPageBox } from '@/lib/pdfBoxParser';
import { calcSignatureSplit } from '@/lib/calculations';
import { defaultPapers } from '@/lib/defaultData';
import { splitPdfByColor, exportAnalysisPdf, downloadBlob, plainName } from '@/lib/colorWhispererExport';
import { checkColorSplit, verifySplitOutput, fillVars, type GuardIssue } from '@/lib/exportGuard';
import { toast } from 'sonner';
import { useExportGuard } from './ExportGuardDialog';
import { useLanguage } from '@/contexts/LanguageContext';
import type { TranslationKey } from '@/lib/translations';
import FileDropZone from './FileDropZone';
import InfoTip from './InfoTip';
import { configurePdfjsWorker } from '@/lib/pdfWorker';

type PressMode = 'cmyk' | 'kgray' | 'both';
/** window.tsColor, set by Tools-Shtek (ui/shelf.js) when Colorzilla runs inside it. */
interface PressBridge {
  profiles: () => Promise<{ ok: boolean; gs: boolean; default: string; profiles: { id: string; name: string; own: boolean; gray: boolean }[] }>;
  inspect: (name: string, bytes: Uint8Array) => Promise<{ ok: boolean; rgb_pages: number[] }>;
  convert: (name: string, bytes: Uint8Array, mode: PressMode, kPages: number[], profile: string,
    onProgress: (p: { step?: string; fraction?: number; page?: number; pages?: number; pass?: number; passes?: number }) => void
  ) => Promise<{ ok: boolean; out: string; name: string; folder: string; cmyk_pages?: number[]; gray_pages?: number[];
    black_fixed?: number; gray_fixed?: number; profile?: string; error?: string; detail?: string }>;
  showInFolder: (path: string) => void;
  check: (path: string) => void;
}

const K_ONLY_CANDIDATE_CMY_THRESHOLD = 5; // % combined CMY below which a "color" page is flagged as a K-only candidate
const APFILL_BORDERLINE_MAX_CMY_PERCENT = 0.5; // APFill: any nonzero CMY = color; if max CMY ≤ this %, also flag borderline

interface InkCoveragePageProps {
  /** "New job": the parent remounts this tab, clearing the PDF and the analysis. */
  onNewJob?: () => void;
  /** Best imposition from the Imposition tab (null until it has one). */
  imposition?: CoverageImposition | null;
  /** Bleed, crop marks, run and simplex/duplex — to work out the best imposition here when the Imposition tab has none. */
  job?: BestImpositionJob;
  paperSizes?: PaperSize[];
  /** The size typed in on the Imposition tab, per machine; counts for that job only. */
  trialPapers?: PaperSize[];
  devices?: PrintDevice[];
  selectedDeviceIds?: string[];
  /** A layout sent from the Imposition tab: its PDF and settings are taken over. */
  incoming?: ColourHandoff | null;
}

const InkCoveragePage = ({ onNewJob, imposition = null, job = { bleed: 3, cutMarks: 0, runSize: 1, deviceMode: 'duplex' }, paperSizes = [], trialPapers, devices = [], selectedDeviceIds = [], incoming = null }: InkCoveragePageProps) => {
  const [askNew, setAskNew] = useState(false);
  const { t } = useLanguage();
  const { guard, dialog: guardDialog } = useExportGuard();
  const [pdfData, setPdfData] = useState<ArrayBuffer | null>(null);
  const [pdfFileName, setPdfFileName] = useState<string>('');
  const [pdfPages, setPdfPages] = useState(0);
  const [colorSpace, setColorSpace] = useState<DetectedColorSpace | null>(null);
  const [rgbBlendGroup, setRgbBlendGroup] = useState(false);
  const [binding, setBinding] = useState<BindingType>('perfect');
  const [papers, setPapers] = useState<PaperType[]>(defaultPapers);
  const [selectedPaperId, setSelectedPaperId] = useState(defaultPapers[0].id);
  const [sigOverrideA, setSigOverrideA] = useState<number | null>(null);
  // The user's typed signature spread ("16, 16, 20"); empty = follow the plan.
  const [sigSizesOverride, setSigSizesOverride] = useState('');
  const [sigOverrideB, setSigOverrideB] = useState<number | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  // Reading a big PDF takes seconds; the drop zone shows this while it runs.
  const [importing, setImporting] = useState<'pdf' | 'xls' | null>(null);
  // A long analysis needs to say how long it has been going and how much is
  // left, not just spin. `clock` ticks so elapsed keeps moving between pages.
  const [analyzeStart, setAnalyzeStart] = useState(0);
  const [clock, setClock] = useState(0);
  // Exports copy pages / build a report and can take seconds on a big book.
  const [exporting, setExporting] = useState<'both' | 'report' | null>(null);
  const [progress, setProgress] = useState({ current: 0, total: 0, at: 0 });
  const [pageResults, setPageResults] = useState<PageColorResult[] | null>(null);
  const [sheetResults, setSheetResults] = useState<SheetColorResult[] | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualPages, setManualPages] = useState(100);
  const [detailedMode, setDetailedMode] = useState(false);
  const [kCandidatesDismissed, setKCandidatesDismissed] = useState(false);
  const [pdfDimensions, setPdfDimensions] = useState<{ w: number; h: number } | null>(null);
  const [detectedPdfDimensions, setDetectedPdfDimensions] = useState<{ w: number; h: number } | null>(null);
  const [detectedBoxSource, setDetectedBoxSource] = useState<'TrimBox' | 'CropBox' | 'MediaBox' | 'page.view' | null>(null);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideW, setOverrideW] = useState<number>(0);
  const [overrideH, setOverrideH] = useState<number>(0);

  // Scale-to-sheet state
  // Coverage on the sheet: null = the first sheet of the selected machines.
  const [targetPaperId, setTargetPaperId] = useState<string | null>(null);
  const [customW, setCustomW] = useState<number>(320);
  const [customH, setCustomH] = useState<number>(450);
  // Pages on the sheet; null = as many as fit.
  const [sheetPagesN, setSheetPagesN] = useState<number | null>(null);
  const [pressDeviceId, setPressDeviceId] = useState('auto');

  const apfillRef = useRef<HTMLInputElement>(null);
  const pdfPickRef = useRef<HTMLInputElement>(null);
  const [apfillOverride, setApfillOverride] = useState<CmykOverride | null>(null);
  const [apfillFileName, setApfillFileName] = useState<string>('');
  const [apfillError, setApfillError] = useState<string>('');
  const [apfillDims, setApfillDims] = useState<Map<number, ApfillPageDims> | null>(null);
  const [apfillSizeKey, setApfillSizeKey] = useState<string | null>(null);
  const [copiedListKey, setCopiedListKey] = useState<string | null>(null);

  const selectedPaper = papers.find(p => p.id === selectedPaperId);
  const showSignature = binding === 'perfect-sawing' || binding === 'hardcover';

  // Snap dimensions within ±0.2 mm of a whole mm to the integer (rasterization noise).
  const snapMm = (mm: number) => {
    const r = Math.round(mm);
    return Math.abs(mm - r) <= 0.2 ? r : Math.round(mm * 10) / 10;
  };
  const formatMm = (n: number) => (Number.isInteger(n) ? n.toString() : n.toFixed(1));

  // Page-size groups from APFill dims (used for mixed-size handling).
  const apfillSizeGroups = useMemo(() => {
    if (!apfillDims || apfillDims.size === 0) return [];
    const counts = new Map<string, { key: string; count: number; wMm: number; hMm: number; dpi: number; pages: number[] }>();
    for (const [pn, d] of apfillDims.entries()) {
      const wMm = snapMm((d.wPx / d.dpi) * 25.4);
      const hMm = snapMm((d.hPx / d.dpi) * 25.4);
      const key = `${wMm}x${hMm}@${d.dpi}`;
      const ex = counts.get(key);
      if (ex) { ex.count++; ex.pages.push(pn); }
      else counts.set(key, { key, count: 1, wMm, hMm, dpi: d.dpi, pages: [pn] });
    }
    return [...counts.values()].sort((a, b) => b.count - a.count);
  }, [apfillDims]);

  const apfillIsMixed = apfillSizeGroups.length > 1;
  const chosenApfillSize = useMemo(() => {
    if (apfillSizeGroups.length === 0) return null;
    if (apfillSizeKey) {
      return apfillSizeGroups.find(g => g.key === apfillSizeKey) ?? apfillSizeGroups[0];
    }
    return apfillIsMixed ? null : apfillSizeGroups[0];
  }, [apfillSizeGroups, apfillSizeKey, apfillIsMixed]);

  const effectivePageCount = useMemo(() => {
    if (pdfPages > 0) return pdfPages;
    if (apfillOverride && apfillOverride.size > 0) {
      return Math.max(...apfillOverride.keys());
    }
    return 0;
  }, [pdfPages, apfillOverride]);

  const apfillOnly = !pdfData && !!apfillOverride;
  const analyzeBlocked = apfillOnly && apfillIsMixed && !apfillSizeKey;

  const offSizePages = useMemo(() => {
    if (!chosenApfillSize || !apfillIsMixed) return [];
    return apfillSizeGroups
      .filter(g => g.key !== chosenApfillSize.key)
      .flatMap(g => g.pages)
      .sort((a, b) => a - b);
  }, [apfillSizeGroups, chosenApfillSize, apfillIsMixed]);

  // The signature spread in BOOK ORDER — the same resolution the panel shows,
  // so what is drawn and what is composed can never disagree. Order matters:
  // it decides which pages land in which signature.
  const sigPlan = useMemo(() => {
    if (!showSignature || !selectedPaper || effectivePageCount === 0) return null;
    return planSignatures({
      pages: effectivePageCount,
      paperThickness: selectedPaper.thickness,
      overridePagesA: sigOverrideA,
      overridePagesB: sigOverrideB,
      sizesOverride: sigSizesOverride,
      recommend: calcSignatureSplit,
    });
  }, [effectivePageCount, selectedPaper, showSignature, sigOverrideA, sigOverrideB, sigSizesOverride]);
  const sigSizes = sigPlan?.spread.sizes ?? null;
  // Sewn work: nothing is counted by a suggested split until the operator picks or confirms it
  // (dk, 2026-12-30). The key holds the file, so new sizes or a new file ask again.
  const [confirmedSets, setConfirmedSets] = useState('');
  const setsKey = (sizes: number[]) => `${pdfFileName}|${apfillFileName}|${effectivePageCount}|${sizes.join(',')}`;
  const setsBlocked = !!sigPlan && (sigPlan.impossible || !!sigPlan.spread.problem);
  const setsOk = !showSignature || (!!sigSizes && !setsBlocked && confirmedSets === setsKey(sigSizes));
  const confirmSets = (sizes: number[]) => {
    if (sizes.join(',') !== sigSizes?.join(',')) { setSigOverrideA(null); setSigOverrideB(null); setSigSizesOverride(sizes.join(', ')); }
    setConfirmedSets(setsKey(sizes));
  };
  const setsConfirm = showSignature && sigSizes && selectedPaper && (
    <SetsConfirm sizes={sigSizes} pages={effectivePageCount} paperThickness={selectedPaper.thickness}
      confirmed={setsOk} blocked={setsBlocked} onConfirm={confirmSets} />
  );

  // Instant per-page classification straight from APFill rows.
  // Doesn't require a PDF to be loaded.
  const apfillRundown = useMemo(() => {
    if (!apfillOverride || apfillOverride.size === 0) return null;
    const colorPages: number[] = [];
    const kOnlyPages: number[] = [];
    const borderlinePages: number[] = [];
    const pages = Array.from(apfillOverride.keys()).sort((a, b) => a - b);
    let sumC = 0, sumM = 0, sumY = 0, sumK = 0;
    for (const pn of pages) {
      const v = apfillOverride.get(pn)!;
      const maxCmy = Math.max(v.C, v.M, v.Y);
      // Trust APFill: any nonzero CMY = color; trace amounts flagged for review.
      const isColor = maxCmy > 0;
      if (isColor) {
        colorPages.push(pn);
        if (maxCmy <= APFILL_BORDERLINE_MAX_CMY_PERCENT) borderlinePages.push(pn);
      } else {
        kOnlyPages.push(pn);
      }
      sumC += v.C; sumM += v.M; sumY += v.Y; sumK += v.K;
    }
    const n = pages.length;
    const avgC = sumC / n;
    const avgM = sumM / n;
    const avgY = sumY / n;
    const avgK = sumK / n;
    const avgTotal = avgC + avgM + avgY + avgK;

    // Page-size summary in mm from APFill Resolution/Width/Height (px → mm).
    let pageSize: { wMm: number; hMm: number; dpi: number; mixed: boolean } | null = null;
    if (apfillDims && apfillDims.size > 0) {
      const counts = new Map<string, { count: number; wMm: number; hMm: number; dpi: number }>();
      for (const d of apfillDims.values()) {
        const wMm = snapMm((d.wPx / d.dpi) * 25.4);
        const hMm = snapMm((d.hPx / d.dpi) * 25.4);
        const key = `${wMm}x${hMm}@${d.dpi}`;
        const ex = counts.get(key);
        if (ex) ex.count++;
        else counts.set(key, { count: 1, wMm, hMm, dpi: d.dpi });
      }
      const sorted = [...counts.values()].sort((a, b) => b.count - a.count);
      const top = sorted[0];
      pageSize = { wMm: top.wMm, hMm: top.hMm, dpi: top.dpi, mixed: counts.size > 1 };
    }

    return {
      total: pages.length,
      colorPages,
      kOnlyPages,
      borderlinePages,
      avgC, avgM, avgY, avgK, avgTotal,
      pageSize,
    };
  }, [apfillOverride, apfillDims]);

  /** A drop can be either input — route it by extension. */
  const handleDropped = (file: File) =>
    file.name.toLowerCase().endsWith('.pdf') ? handleFile(file) : handleApfillFile(file);

  useEffect(() => {
    if (!analyzing) return;
    const iv = setInterval(() => setClock(Date.now()), 250);
    return () => clearInterval(iv);
  }, [analyzing]);

  const mmss = (ms: number) => {
    const total = Math.max(0, Math.round(ms / 1000));
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  };
  // Elapsed is driven by the work (each page reports its own timestamp), with
  // the interval only smoothing the seconds in between: a hidden tab throttles
  // timers to ~1/s or worse, and a timer-only clock froze at 0:06 during a run
  // that really took 17 s.
  const elapsedMs = analyzing && analyzeStart
    ? Math.max(0, Math.max(clock, progress.at) - analyzeStart)
    : 0;
  const donePages = progress.current > 0 ? progress.current - 1 : 0; // current page is in flight
  const msPerPage = donePages > 0 ? elapsedMs / donePages : 0;
  const remainingMs = msPerPage > 0 ? msPerPage * Math.max(0, progress.total - donePages) : 0;
  const pctDone = progress.total > 0 ? Math.round((donePages / progress.total) * 100) : 0;

  const handleFile = async (file: File) => {
    setImporting('pdf');
    try {
      await readPdf(file);
    } finally {
      setImporting(null);
    }
  };

  // The same file again keeps its analysis (minutes on a big book); only the layout changes.
  useEffect(() => {
    if (!incoming) return;
    setBinding(incoming.binding);
    if (papers.some(p => p.id === incoming.paperId)) setSelectedPaperId(incoming.paperId);
    setSigOverrideA(incoming.sets.a);
    setSigOverrideB(incoming.sets.b);
    setSigSizesOverride(incoming.sets.sizes);
    setTargetPaperId(null);
    setSheetPagesN(null);
    setPressDeviceId('auto');
    if (pdfFileName !== incoming.fileName || pdfData?.byteLength !== incoming.bytes.byteLength)
      void handleFile(new File([incoming.bytes], incoming.fileName, { type: 'application/pdf' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incoming]);

  const readPdf = async (file: File) => {
    const arrayBuffer = await file.arrayBuffer();
    const cs = detectColorSpace(arrayBuffer.slice(0));
    setColorSpace(cs);
    // Objects in compressed object streams hide the colour space from the byte scan: read them with MuPDF.
    if (cs === 'Unknown') detectColorSpaceDeep(arrayBuffer.slice(0)).then(setColorSpace).catch(() => {});
    const storedCopy = arrayBuffer.slice(0);
    setPdfData(storedCopy);
    setPdfFileName(file.name);
    setPageResults(null);
    setSheetResults(null);
    // Leftover DeviceRGB blending group (typical after a PitStop RGB→CMYK
    // conversion). Doesn't affect the colour verdict, but drags density down.
    detectRgbBlendingGroup(arrayBuffer.slice(0))
      .then(setRgbBlendGroup)
      .catch(() => setRgbBlendGroup(false));

    // Raw box scan FIRST: pdf.js takes ownership of the buffer handed to
    // getDocument and detaches it, after which extractPageBox sees zero bytes
    // and silently falls back to page.view. That is why this tab reported a
    // 166 x 246 MediaBox for a file whose TrimBox is 160 x 240.
    const rawBox = extractPageBox(arrayBuffer.slice(0));

    // Get page count + page-1 dimensions via pdfjs (pts → mm)
    const pdfjsLib = await import('pdfjs-dist');
    await configurePdfjsWorker(pdfjsLib);
    const doc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    setPdfPages(doc.numPages);
    try {
      const ptToMm = 0.352778;
      let dims: { w: number; h: number };
      let boxSource: 'TrimBox' | 'CropBox' | 'MediaBox' | 'page.view';
      if (rawBox) {
        const w = Math.abs(rawBox.values[2] - rawBox.values[0]) * ptToMm;
        const h = Math.abs(rawBox.values[3] - rawBox.values[1]) * ptToMm;
        dims = { w, h };
        boxSource = rawBox.type;
        console.log(`Color Whisperer PDF box used (raw parse): ${rawBox.type}`, rawBox.values);
      } else {
        const p1 = await doc.getPage(1);
        const vp = p1.getViewport({ scale: 1 });
        dims = { w: vp.width * ptToMm, h: vp.height * ptToMm };
        boxSource = 'page.view';
        console.log('Color Whisperer PDF box used: page.view (fallback)');
      }
      setPdfDimensions(dims);
      setDetectedPdfDimensions(dims);
      setDetectedBoxSource(boxSource);
      setOverrideW(Math.round(dims.w * 10) / 10);
      setOverrideH(Math.round(dims.h * 10) / 10);
      setOverrideOpen(false);
    } catch {
      setPdfDimensions(null);
      setDetectedPdfDimensions(null);
      setDetectedBoxSource(null);
    }
  };

  const handleApfillFile = async (file: File) => {
    setApfillError('');
    setImporting('xls');
    try {
      const buf = await file.arrayBuffer();
      const { cmyk, dims } = parseApfillXls(buf);
      setApfillOverride(cmyk);
      setApfillDims(dims);
      setApfillFileName(file.name);
      setApfillSizeKey(null);
      // Force re-analysis so override is applied.
      setPageResults(null);
      setSheetResults(null);
      if (pdfPages > 0 && cmyk.size !== pdfPages) {
        setApfillError(t('apfillMismatch').replace('{m}', String(cmyk.size)).replace('{n}', String(pdfPages)));
      }
    } catch (e) {
      setApfillError(String((e as Error).message ?? e));
      setApfillOverride(null);
      setApfillDims(null);
      setApfillFileName('');
    } finally {
      setImporting(null);
    }
  };

  // Auto-recompose sheets when binding/signature changes
  useEffect(() => {
    if (pageResults) {
      const sheets = composeSheets(
        pageResults,
        binding,
        showSignature && sigSizes ? sigSizes : undefined
      );
      setSheetResults(sheets);
    }
  }, [pageResults, binding, sigSizes, showSignature]);

  const handleAnalyze = async () => {
    if (!pdfData && !apfillOverride) return;
    if (analyzeBlocked) return;
    if (pageResults) {
      // Already have page results, just recompose
      const sheets = composeSheets(
        pageResults,
        binding,
        showSignature && sigSizes ? sigSizes : undefined
      );
      setSheetResults(sheets);
      return;
    }
    // APFill-authoritative path: build PageResults directly from the .xls.
    if (apfillOverride) {
      const total = effectivePageCount;
      const results: PageColorResult[] = [];
      for (let i = 1; i <= total; i++) {
        const v = apfillOverride.get(i);
        if (v) {
          const maxCmy = Math.max(v.C, v.M, v.Y);
          const isColor = maxCmy > 0;
          results.push({
            pageNumber: i,
            isColor,
            colorPixelRatio: 0,
            cyan: Math.round(v.C * 1000) / 1000,
            magenta: Math.round(v.M * 1000) / 1000,
            yellow: Math.round(v.Y * 1000) / 1000,
            black: Math.round(v.K * 1000) / 1000,
            kInk: Math.round((v.K / 100) * 10000) / 10000,
            maxCmy: Math.round((maxCmy / 100) * 10000) / 10000,
            source: 'apfill-xls',
            reason: isColor
              ? (maxCmy <= APFILL_BORDERLINE_MAX_CMY_PERCENT
                  ? `Trace CMY C=${v.C.toFixed(3)}% M=${v.M.toFixed(3)}% Y=${v.Y.toFixed(3)}% — borderline, please verify (APFill XLS)`
                  : `CMY coverage C=${v.C.toFixed(3)}% M=${v.M.toFixed(3)}% Y=${v.Y.toFixed(3)}% (imported from APFill XLS)`)
              : `K-only (CMY all = 0) (imported from APFill XLS)`,
          });
        } else {
          results.push({
            pageNumber: i,
            isColor: false,
            colorPixelRatio: 0,
            cyan: 0, magenta: 0, yellow: 0, black: 0,
            kInk: 0, maxCmy: 0,
            source: 'apfill-xls',
            reason: 'no APFill row — treated as K-only',
          });
        }
      }
      setPageResults(results);
      // Seed dimensions from APFill if we don't have PDF dims (for scale-to-sheet).
      if (!pdfDimensions && chosenApfillSize) {
        setPdfDimensions({ w: chosenApfillSize.wMm, h: chosenApfillSize.hMm });
      }
      return;
    }
    if (!pdfData) return;
    setAnalyzing(true);
    setProgress({ current: 0, total: pdfPages, at: Date.now() });
    setAnalyzeStart(Date.now());
    setClock(Date.now());
    try {
      const results = await analyzePdfColors(
        pdfData.slice(0),
        (current, total) => setProgress({ current, total, at: Date.now() }),
        apfillOverride ?? undefined,
      );
      setPageResults(results);
    } catch (err) {
      console.error('Analysis error:', err);
    } finally {
      setAnalyzing(false);
    }
  };

  const press = useMemo<PressBridge | null>(() => {
    try {
      const p = window.parent as unknown as { tsColor?: PressBridge };
      return window.parent !== window && p.tsColor ? p.tsColor : null;
    } catch { return null; }
  }, []);
  const [pressProfiles, setPressProfiles] = useState<{ id: string; name: string; own: boolean; gray: boolean }[]>([]);
  const [pressProfile, setPressProfile] = useState('');
  const [pressGs, setPressGs] = useState(true);
  const [rgbPages, setRgbPages] = useState<number[] | null>(null);
  const [pressBusy, setPressBusy] = useState<PressMode | null>(null);
  const [pressProg, setPressProg] = useState<{ step?: string; fraction?: number; page?: number; pages?: number; pass?: number; passes?: number } | null>(null);
  useEffect(() => {
    if (!press) return;
    press.profiles().then(r => { if (r?.ok) { setPressProfiles(r.profiles); setPressProfile(r.default); setPressGs(r.gs); } }).catch(() => {});
  }, [press]);
  useEffect(() => {
    if (!press || !pdfData) { setRgbPages(null); return; }
    let live = true;
    setRgbPages(null);
    press.inspect(pdfFileName, new Uint8Array(pdfData))
      .then(r => { if (live) setRgbPages(r?.ok ? r.rgb_pages : []); })
      .catch(() => { if (live) setRgbPages([]); });
    return () => { live = false; };
  }, [press, pdfData, pdfFileName]);
  // v4.9: an RGB file is not counted until the user converts it or chooses to count it as it is.
  const [rgbAsIs, setRgbAsIs] = useState<ArrayBuffer | null>(null);
  const rgbHold = !!press && !!pdfData && !apfillOverride && rgbAsIs !== pdfData && (rgbPages === null || rgbPages.length > 0);
  // One step (Imposinator Easy, v3.0): the analysis starts as soon as a PDF is
  // read — once per file; the button stays for running it again.
  const autoRanFor = useRef<ArrayBuffer | null>(null);
  useEffect(() => {
    if (!pdfData || pdfPages <= 0 || pageResults || analyzing || apfillOverride || rgbHold) return;
    if (autoRanFor.current === pdfData) return;
    autoRanFor.current = pdfData;
    void handleAnalyze();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfData, pdfPages, pageResults, analyzing, apfillOverride, rgbHold]);

  // 4/4 · 4/1 · 1/1 per sheet (v2.6) — read off the same sheets as the split.
  const sheetSides = useMemo(
    () => (sheetResults && pageResults ? classifySheetSides(sheetResults, pageResults) : []),
    [sheetResults, pageResults],
  );
  const sidesGroups = useMemo(() => groupBySides(sheetSides), [sheetSides]);
  const SIDES_HINT: Record<SidesLabel, TranslationKey> = { '4/4': 'sides44', '4/1': 'sides41', '4/0': 'sides40', '1/1': 'sides11', '1/0': 'sides10' };

  const colorSheets = sheetResults?.filter(s => s.isColor) ?? [];
  // Black-only pages vs the pages that can actually go to the black press: in sewing / saddle stitch a black
  // page that shares a sheet with a colour page prints in colour (dk, 2026-12-13: "we have 10 pages 21-30").
  const kStory = useMemo(() => {
    const kp = (pageResults ?? []).filter(p => !p.isColor).map(p => p.pageNumber);
    const onK = new Set(pagesOfSheets(sheetResults, false, pageResults?.length ?? 0));
    const stranded = kp.filter(p => !onK.has(p));
    const sheets = (sheetResults ?? []).filter(sh => sh.isColor && sh.pages.some(p => stranded.includes(p))).map(sh => sh.sheetNumber);
    return { k: kp.length, onK: kp.length - stranded.length, stranded, sheets,
      colour: (pageResults ?? []).filter(p => p.isColor).length };
  }, [pageResults, sheetResults]);
  const kSheets = sheetResults?.filter(s => !s.isColor) ?? [];

  // The pages that actually land in the COLOR / BW split — derived from the
  // SHEETS, not from the per-page flags: one colour page turns its whole sheet
  // colour, so the sheet's partner pages ride along. This is the list PitStop
  // needs. Saddle stitch pads to a multiple of 4, so clamp: a page number past
  // the end of the file is a phantom and PitStop (or pdf-lib) would choke on it.
  const colorSheetPages = useMemo(
    () => pagesOfSheets(sheetResults, true, effectivePageCount),
    [sheetResults, effectivePageCount]
  );
  const bwSheetPages = useMemo(
    () => pagesOfSheets(sheetResults, false, effectivePageCount),
    [sheetResults, effectivePageCount]
  );

  const colorPages = useMemo(() => {
    if (!pageResults) return [];
    return pageResults.filter(p => p.isColor).map(p => p.pageNumber);
  }, [pageResults]);

  const bwPages = useMemo(() => {
    if (!pageResults) return [];
    return pageResults.filter(p => !p.isColor).map(p => p.pageNumber);
  }, [pageResults]);

  const kOnlyCandidates = useMemo(() => {
    if (!pageResults) return [];
    return pageResults.filter(p => {
      if (!p.isColor) return false;
      const c = p.cyan ?? 0;
      const m = p.magenta ?? 0;
      const y = p.yellow ?? 0;
      return (c + m + y) < K_ONLY_CANDIDATE_CMY_THRESHOLD;
    });
  }, [pageResults]);

  const kOnlyCandidatePages = useMemo(
    () => new Set(kOnlyCandidates.map(p => p.pageNumber)),
    [kOnlyCandidates]
  );

  // Shared with the report (v2.7): the screen and the PDF quote one average.
  const coverage = useMemo(() => summariseCoverage(pageResults), [pageResults]);
  const avgCoverage = coverage?.all ?? null;

  // Reset dismiss when new analysis runs
  useEffect(() => {
    setKCandidatesDismissed(false);
  }, [pageResults]);

  const colorPairsStr = useMemo(() => {
    if (!sheetResults) return '';
    const pairs = sheetResults.filter(s => s.isColor).map(s => {
      const min = Math.min(...s.pages);
      const max = Math.max(...s.pages);
      return min === max ? `${min}` : `${min}-${max}`;
    });
    return pairs.join(', ');
  }, [sheetResults]);

  const bwPairsStr = useMemo(() => {
    if (!sheetResults) return '';
    const pairs = sheetResults.filter(s => !s.isColor).map(s => {
      const min = Math.min(...s.pages);
      const max = Math.max(...s.pages);
      return min === max ? `${min}` : `${min}-${max}`;
    });
    return pairs.join(', ');
  }, [sheetResults]);

  const sides = useMemo(() => {
    if (!pageResults) return [];
    return composeSides(
      pageResults,
      binding,
      showSignature && sigSizes ? sigSizes : undefined
    );
  }, [pageResults, binding, sigSizes, showSignature]);

  // ── Scale-to-sheet ────────────────────────────────────────────────
  const compatiblePapers = useMemo(() => {
    if (paperSizes.length === 0) return [];
    if (selectedDeviceIds.length === 0) return paperSizes;
    return paperSizes.filter(p => selectedDeviceIds.includes(p.deviceId));
  }, [paperSizes, selectedDeviceIds]);

  // Default: the largest HP Indigo sheet (the coverage HP reports), else the
  // largest sheet of the selected machines.
  const largestOf = (list: PaperSize[]) => list.reduce<PaperSize | null>((a, p) => (!a || p.width * p.height > a.width * a.height ? p : a), null);
  const indigoIds = new Set(devices.filter(d => /indigo/i.test(d.name)).map(d => d.id));
  const largestPaperId = (largestOf(compatiblePapers.filter(p => indigoIds.has(p.deviceId))) ?? largestOf(compatiblePapers))?.id;
  // The Imposition tab's best layout wins when it is the same page (it may be
  // pinned or mixed); otherwise this tab works it out itself (dk, 2026-12-07:
  // no need to run Detektiv za montažu first).
  const fromTab = imposition && pdfDimensions && samePage(imposition.pageW, imposition.pageH, pdfDimensions.w, pdfDimensions.h)
    ? imposition : null;
  const ownImpo = useMemo(() => {
    if (fromTab || !pdfDimensions) return null;
    const sel = devices.filter(d => selectedDeviceIds.includes(d.id));
    return bestImpositionFor({ w: pdfDimensions.w, h: pdfDimensions.h, pages: pdfPages },
      binding, sel.length ? sel : devices, paperSizes, job);
  }, [fromTab, pdfDimensions, pdfPages, binding, devices, selectedDeviceIds, paperSizes, job.bleed, job.cutMarks, job.runSize, job.deviceMode]);
  const impo = fromTab ?? ownImpo;
  // Another binding or machine picked here stays on the size typed in for this job.
  const layoutPapers = fromTab && trialPapers ? trialPapers : paperSizes;
  // Press sheets by colours (v4.24). The Imposition tab's layout counts only when it was made for
  // THIS binding: pairs, spreads and singles put different pages on a sheet.
  const autoPressImpo = useMemo(() => {
    if (fromTab?.binding === binding) return fromTab;
    if (!fromTab) return ownImpo;
    if (!pdfDimensions) return null;
    const sel = devices.filter(d => selectedDeviceIds.includes(d.id));
    return bestImpositionFor({ w: pdfDimensions.w, h: pdfDimensions.h, pages: pdfPages },
      binding, sel.length ? sel : devices, layoutPapers, job);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromTab?.binding, fromTab?.pages, fromTab?.ppp, fromTab?.offset, fromTab?.sheetName, fromTab?.deviceName, ownImpo, pdfDimensions, pdfPages, binding, devices, selectedDeviceIds, layoutPapers, job]);
  // The operator may pick the machine (dk, 2026-12-30): then its own best sheet for this job.
  const pressDevice = devices.find(d => d.id === pressDeviceId);
  const pickedImpo = useMemo(() => (pressDevice && pdfDimensions
    ? bestImpositionFor({ w: pdfDimensions.w, h: pdfDimensions.h, pages: pdfPages }, binding, [pressDevice], layoutPapers, job)
    : null), [pressDevice, pdfDimensions, pdfPages, binding, layoutPapers, job]);
  const pressImpo = pressDevice ? pickedImpo : autoPressImpo;
  const [sheetFill, setSheetFill] = useState<SheetFill | undefined>(undefined);
  useEffect(() => { setSheetFill(undefined); }, [binding, pdfData, pressDeviceId]);
  const pressJob: PressJob | null = pressImpo ? {
    binding, pagesPerSide: pressImpo.pages, ppp: pressImpo.ppp ?? 1, offset: !!pressImpo.offset,
    duplex: job.deviceMode === 'duplex', runSize: job.runSize, signatureSizes: sigSizes ?? undefined,
  } : null;
  const pressPlan = pageResults && pressJob && setsOk ? planPressSheets(pageResults, pressJob, sheetFill) : null;
  const pressLayout = pressImpo ? fillVars(t('pressLayout'), {
    dev: pressImpo.deviceName, w: Math.round(pressImpo.sheetW), h: Math.round(pressImpo.sheetH), n: pressImpo.pages,
  }) : pressDevice ? fillVars(t('pressNoFit'), { dev: pressDevice.name }) : t('pressNoLayout');
  const sheetId = targetPaperId === 'imposition' && !impo ? (largestPaperId ?? 'custom')
    : targetPaperId ?? (impo ? 'imposition' : largestPaperId ?? 'custom');
  const targetSheet = useMemo(() => {
    if (sheetId === 'custom') {
      return { w: customW, h: customH };
    }
    if (sheetId === 'imposition' && impo) return { w: impo.sheetW, h: impo.sheetH };
    const p = paperSizes.find(p => p.id === sheetId);
    return p ? { w: p.width, h: p.height } : null;
  }, [sheetId, customW, customH, paperSizes, impo]);

  // Pages on the sheet, whatever the imposition (dk, 2026-12-07).
  const autoSheetN = sheetId === 'imposition' && impo ? impo.pages
    : pdfDimensions && targetSheet ? pagesThatFit(pdfDimensions.w, pdfDimensions.h, targetSheet.w, targetSheet.h) : 0;
  useEffect(() => { setSheetPagesN(null); }, [sheetId, customW, customH, pdfDimensions?.w, pdfDimensions?.h, impo?.pages]);
  const sheetN = sheetPagesN ?? Math.max(1, autoSheetN);
  const onSheetCov = avgCoverage && pdfDimensions && targetSheet
    ? sheetCoverage(avgCoverage, pdfDimensions.w, pdfDimensions.h, sheetN, targetSheet.w, targetSheet.h) : null;
  // HP's 750 x 530 carries what the Indigo gets there: from the imposition when
  // it was calculated on that sheet, else a plain grid — not the chosen sheet's n.
  const hpN = Math.max(1, impo?.hpPages ?? (pdfDimensions ? pagesThatFit(pdfDimensions.w, pdfDimensions.h, HP_MAX_SHEET.w, HP_MAX_SHEET.h) : 1));
  const onHpCov = avgCoverage && pdfDimensions
    ? sheetCoverage(avgCoverage, pdfDimensions.w, pdfDimensions.h, hpN, HP_MAX_SHEET.w, HP_MAX_SHEET.h) : null;

  const insertionGuide = useMemo(() => {
    if (!pageResults) return [];
    const guide: { afterBwPage: number; insertCount: number }[] = [];
    let cumulativeBw = 0;
    let i = 0;
    while (i < pageResults.length) {
      if (pageResults[i].isColor) {
        let count = 0;
        while (i < pageResults.length && pageResults[i].isColor) {
          count++;
          i++;
        }
        guide.push({ afterBwPage: cumulativeBw, insertCount: count });
      } else {
        cumulativeBw++;
        i++;
      }
    }
    return guide;
  }, [pageResults]);

  const copyList = async (key: string, text: string) => {
    if (!(await copyText(text))) { toast.error(t('copyFailed')); return; }
    setCopiedListKey(key);
    setTimeout(() => setCopiedListKey(c => (c === key ? null : c)), 1500);
  };
  const copyPitstopList = (key: string, pages: number[]) => {
    void copyList(key, pitstopRanges(pages));
  };

  const formatRanges = (sheets: SheetColorResult[]): string => {
    if (sheets.length === 0) return '—';
    const nums = sheets.map(s => s.sheetNumber).sort((a, b) => a - b);
    return formatNumberRanges(nums);
  };

  const formatNumberRanges = (nums: number[]): string => {
    if (nums.length === 0) return '—';
    const sorted = [...nums].sort((a, b) => a - b);
    const ranges: string[] = [];
    let start = sorted[0], end = sorted[0];
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i] === end + 1) {
        end = sorted[i];
      } else {
        ranges.push(start === end ? `${start}` : `${start}-${end}`);
        start = end = sorted[i];
      }
    }
    ranges.push(start === end ? `${start}` : `${start}-${end}`);
    return ranges.join(', ');
  };

  let step = 1;

  // Guard rails (v2.0): the split is checked before pdf-lib runs AND on the
  // bytes it produced; the report is checked against the same lists the
  // screen shows. See src/lib/exportGuard.ts.
  const splitIssues = (texts?: { color: string; bw: string }): GuardIssue[] => [
    ...(setsOk ? [] : [{ level: 'warn' as const, key: 'guardSetsUnconfirmed' as const, vars: { sets: (sigSizes ?? []).join(' + ') } }]),
    ...checkColorSplit({
    documentPages: pdfPages,
    analysedPages: pageResults?.map(p => p.pageNumber) ?? [],
    sheets: sheetResults ?? [],
    binding,
    colorPages: colorSheetPages,
    bwPages: bwSheetPages,
    colorPagesText: texts?.color,
    bwPagesText: texts?.bw,
  })];

  // Both halves at once into a folder the operator picks (dk, 2026-12-10):
  // one click instead of two downloads that land in Downloads. A sheet is K
  // only when BOTH its sides are K; one colour page makes the whole sheet colour
  // (colorSheetPages / bwSheetPages already follow the sheets). Without the
  // File System Access API (Firefox) the two files are downloaded instead.
  // ---- For press (v4.7): RGB pages to CMYK, black-only pages to gray -------------------------------
  // Only inside Tools-Shtek: its Python does the conversion with Ghostscript (a browser cannot convert colour
  // with ICC profiles properly). Standalone Tabakomath has no bridge, so the card is not shown.
  const kPages = useMemo(() => (pageResults ?? []).filter(p => !p.isColor).map(p => p.pageNumber), [pageResults]);
  // "Black" pages whose gray is built from C, M and Y (rich black, RGB gray): in gray they become tones, not 100 %.
  // v4.11: the pages to save in gray are a list the user can change, filled with Colorzilla's black-only pages.
  // A RIP / EPM can turn a "black" page into CMY over one stray object, so the operator adds or drops pages here.
  const [grayText, setGrayText] = useState('');
  const [grayEdited, setGrayEdited] = useState(false);
  useEffect(() => { setGrayEdited(false); }, [pdfData]);
  useEffect(() => { if (!grayEdited) setGrayText(pitstopRanges(kPages)); }, [kPages, grayEdited]);
  const grayList = useMemo(() => parsePageList(grayText, pdfPages), [grayText, pdfPages]);
  const grayPages = grayList.pages;
  const grayColourPages = useMemo(() => {
    const colour = new Set((pageResults ?? []).filter(p => p.isColor).map(p => p.pageNumber));
    return grayPages.filter(p => colour.has(p));
  }, [grayPages, pageResults]);
  const cmyGrayPages = useMemo(() => {
    const inList = new Set(grayPages);
    return (pageResults ?? [])
      .filter(p => inList.has(p.pageNumber) && !p.isColor && Math.max(p.cyan ?? 0, p.magenta ?? 0, p.yellow ?? 0) > 0.5).map(p => p.pageNumber);
  }, [pageResults, grayPages]);
  const runPress = async (mode: PressMode, thenCheck = false) => {
    if (!press || !pdfData || pressBusy) return;
    setPressBusy(mode); setPressProg(null);
    try {
      const r = await press.convert(pdfFileName, new Uint8Array(pdfData), mode, mode === 'cmyk' ? [] : grayPages, pressProfile, p => setPressProg(p));
      if (r?.ok) {
        const parts: string[] = [];
        if (r.cmyk_pages?.length) parts.push(fillVars(t('pressDoneCmyk'), { pages: pitstopRanges(r.cmyk_pages), profile: r.profile }));
        if (r.gray_pages?.length) parts.push(fillVars(t('pressDoneGray'), { pages: pitstopRanges(r.gray_pages) }));
        if (r.black_fixed) parts.push(fillVars(t('pressDoneBlack'), { n: r.black_fixed }));
        if (r.gray_fixed) parts.push(fillVars(t('pressDoneGrayK'), { n: r.gray_fixed }));
        if (thenCheck) { press.check(r.out); toast.success(fillVars(t('pressSaved'), { name: r.name, folder: r.folder }), { description: parts.join(' ') + ' ' + t('rgbFirstChecking'), duration: 8000 }); return; }
        toast.success(fillVars(t('pressSaved'), { name: r.name, folder: r.folder }), {
          description: parts.join(' '), duration: 12000,
          action: { label: t('pressCheck'), onClick: () => press.check(r.out) },
          cancel: { label: t('pressShow'), onClick: () => press.showInFolder(r.out) },
        });
      } else if (r?.error === 'cancelled') {
        // the Save dialog was closed: nothing written, nothing to say
      } else {
        const key: TranslationKey = r?.error === 'no_gs' ? 'pressNoGs' : r?.error === 'lost' ? 'pressLost'
          : r?.error === 'nothing_to_do' ? 'pressNothing' : 'pressFailed';
        toast.error(fillVars(t(key), { error: r?.detail || r?.error || '?' }), { duration: 15000 });
      }
    } catch (e) {
      toast.error(fillVars(t('pressFailed'), { error: (e as Error).message }));
    } finally { setPressBusy(null); setPressProg(null); }
  };

  const saveBothSplits = async () => {
    if (!pdfData || !sheetResults) return;
    type Dir = { name: string; getFileHandle: (n: string, o: { create: boolean }) => Promise<{ createWritable: () => Promise<{ write: (b: Uint8Array) => Promise<void>; close: () => Promise<void> }> }> };
    const picker = (window as unknown as { showDirectoryPicker?: (o: object) => Promise<Dir> }).showDirectoryPicker;
    let dir: Dir | null = null;
    if (picker) {
      // Ask for the folder first, while the click still counts as the user's.
      try { dir = await picker({ id: 'tabakomat-split', mode: 'readwrite' }); }
      catch (e) { if ((e as Error).name === 'AbortError') return; dir = null; }
    }
    const base = plainName(pdfFileName.replace(/\.pdf$/i, ''));
    const parts = [
      { pages: colorSheetPages, name: `${base}_COLOR.pdf` },
      { pages: bwSheetPages, name: `${base}_BW.pdf` },
    ].filter(p => p.pages.length > 0);
    await guard(splitIssues(), async () => {
      setExporting('both');
      try {
        await yieldToBrowser();
        const { colorPdf, bwPdf } = await splitPdfByColor(pdfData.slice(0), colorSheetPages, bwSheetPages);
        const files = parts.map(p => ({ ...p, bytes: p.name.endsWith('_COLOR.pdf') ? colorPdf : bwPdf }));
        const post = (await Promise.all(files.map(f => verifySplitOutput(f.bytes, pdfData, f.pages)))).flat();
        const write = async () => {
          for (const f of files) {
            if (dir) {
              const w = await (await dir.getFileHandle(f.name, { create: true })).createWritable();
              await w.write(f.bytes);
              await w.close();
            } else {
              downloadBlob(f.bytes, f.name);
            }
          }
          toast.success(fillVars(t(dir ? 'splitBothSaved' : 'splitBothDownloaded'), {
            folder: dir?.name ?? '', files: files.map(f => f.name).join(', '),
          }));
        };
        if (post.length === 0) await write(); else await guard(post, write);
      } catch (e) {
        toast.error(fillVars(t('splitBothFailed'), { error: (e as Error).message }));
      } finally {
        setExporting(null);
      }
    });
  };

  return (
    <div className="space-y-8">
      {guardDialog}
      {onNewJob && <ConfirmDialog open={askNew} title={t('newJob')} body={t('newJobQ')} yes={t('newJob')} onYes={onNewJob} onClose={() => setAskNew(false)} />}
      {onNewJob && (pdfFileName || apfillFileName) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setAskNew(true)} data-testid="ink-new-job">
            <FilePlus2 className="h-3.5 w-3.5" />{t('newJob')}
          </Button>
          <span className="text-xs text-muted-foreground">{t('newJobHint')}</span>
        </div>
      )}
      {/* Step — PDF Upload */}
      <section className="space-y-3">
        <StepHeader number={step++} title={t('uploadPdf')} />
        {!pdfData && <FileDropZone
          onFile={handleDropped}
          accept=".pdf,.xls,.xlsx"
          extensions={['pdf', 'xls', 'xlsx']}
          busy={importing !== null}
          busyLabel={importing === 'xls' ? t('readingXlsBusy') : t('readingPdfBusy')}
          title={t('dropPdfTitle')}
          hint={t('dropPdfHint')}
        >
        </FileDropZone>}
        <input ref={pdfPickRef} type="file" accept=".pdf" className="hidden" data-testid="pdf-pick"
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void handleFile(f); }} />
        {/* APFill as an ALTERNATIVE source (v4.0): for a shop that already
            measured the job in APFill — not a check on our own engine. */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm" data-testid="apfill-alt">
          <input
            ref={apfillRef}
            type="file"
            accept=".xls,.xlsx"
            className="hidden"
            onChange={e => { if (e.target.files?.[0]) handleApfillFile(e.target.files[0]); e.target.value = ''; }}
          />
          {apfillFileName ? (
            <div className="flex items-center gap-2 rounded-md border border-primary/40 bg-primary/5 px-3 py-1.5">
              <CheckCircle className="h-4 w-4 text-primary" />
              <span>{t('apfillInUse')}:</span>
              <span className="font-medium">{apfillFileName}</span>
              <span className="font-mono text-muted-foreground">({apfillOverride?.size ?? 0} {t('pages')})</span>
              <button
                type="button"
                className="ml-1 text-muted-foreground hover:text-foreground"
                title={t('apfillClear')}
                aria-label={t('apfillClear')}
                onClick={() => {
                  setApfillOverride(null);
                  setApfillDims(null);
                  setApfillFileName('');
                  setApfillError('');
                  setPageResults(null);
                  setSheetResults(null);
                }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => apfillRef.current?.click()} disabled={importing !== null}
              title={t('apfillAltLead')} data-testid="apfill-link"
              className="text-sm text-primary underline underline-offset-4 hover:text-primary/80 disabled:opacity-50">
              {t('apfillLink')}
            </button>
          )}
        </div>
        {apfillError && (
          <Alert className="border-warning/50 bg-warning/5">
            <AlertTriangle className="h-4 w-4 text-warning" />
            <AlertDescription className="text-sm">{apfillError}</AlertDescription>
          </Alert>
        )}

        {apfillRundown && (
          <ApfillRundownCard
            rundown={apfillRundown}
            apfillFileName={apfillFileName}
            formatNumberRanges={formatNumberRanges}
            copiedListKey={copiedListKey}
            onCopyList={(key, pages) => {
              void copyList(key, formatNumberRanges(pages));
            }}
            t={t}
          />
        )}

        {pdfData && (
          <div className="space-y-3">
            <div className="flex items-center gap-4 rounded-lg border bg-card p-4" data-testid="file-row"
              onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
              onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f && /\.(pdf|xlsx?)$/i.test(f.name)) void handleDropped(f); }}>
              {importing ? <Loader2 className="h-8 w-8 text-primary shrink-0 animate-spin" /> : <FileText className="h-8 w-8 text-primary shrink-0" />}
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm truncate" title={pdfFileName}>{pdfFileName}</div>
                <div className="text-xs text-muted-foreground">{pdfPages} {t('pages')} · {t('dropToReplace')}</div>
              </div>
              {colorSpace && (
                <ColorSpaceBadge colorSpace={rgbPages?.length ? 'RGB' : colorSpace} />
              )}
              <Button variant="outline" size="sm" onClick={() => pdfPickRef.current?.click()} disabled={importing !== null} data-testid="change-file">
                {t('changeFile')}
              </Button>
            </div>

            {pdfDimensions && (
              <div className="rounded-lg border bg-card p-3 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-mono">
                    <span className="text-muted-foreground">{t('detectedSize')}: </span>
                    <span className="font-semibold">
                      {pdfDimensions.w.toFixed(1)} × {pdfDimensions.h.toFixed(1)} mm
                    </span>
                    {detectedBoxSource && (
                      <span
                        className={`ml-2 inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                          detectedBoxSource === 'TrimBox'
                            ? 'bg-success/15 text-success '
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {detectedBoxSource}
                      </span>
                    )}
                    {detectedPdfDimensions && (
                      Math.abs(detectedPdfDimensions.w - pdfDimensions.w) > 0.05 ||
                      Math.abs(detectedPdfDimensions.h - pdfDimensions.h) > 0.05
                    ) && (
                      <span className="ml-2 inline-flex items-center rounded-md bg-warning/15 text-warning  px-1.5 py-0.5 text-[10px] font-medium">
                        {t('overrideActive')}
                      </span>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => setOverrideOpen(o => !o)}
                  >
                    {t('overridePageSize')}
                  </Button>
                </div>
                {overrideOpen && (
                  <div className="space-y-2 pt-2 border-t">
                    <div className="text-muted-foreground">{t('overridePageSizeDesc')}</div>
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="flex flex-col gap-1">
                        <Label className="text-[10px] text-muted-foreground">{t('width')} (mm)</Label>
                        <Input
                          type="number"
                          step="0.1"
                          min="1"
                          value={overrideW}
                          onChange={e => setOverrideW(+e.target.value)}
                          className="h-8 w-24"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <Label className="text-[10px] text-muted-foreground">{t('height')} (mm)</Label>
                        <Input
                          type="number"
                          step="0.1"
                          min="1"
                          value={overrideH}
                          onChange={e => setOverrideH(+e.target.value)}
                          className="h-8 w-24"
                        />
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        className="h-8"
                        onClick={() => {
                          if (overrideW > 0 && overrideH > 0) {
                            setPdfDimensions({ w: overrideW, h: overrideH });
                            setOverrideOpen(false);
                          }
                        }}
                      >
                        {t('overrideApply')}
                      </Button>
                      {detectedPdfDimensions && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8"
                          onClick={() => {
                            setPdfDimensions(detectedPdfDimensions);
                            setOverrideW(Math.round(detectedPdfDimensions.w * 10) / 10);
                            setOverrideH(Math.round(detectedPdfDimensions.h * 10) / 10);
                            setOverrideOpen(false);
                          }}
                        >
                          {t('overrideReset')}
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {colorSpace === 'RGB' && !rgbHold && (
              <Alert className="border-warning/50 bg-warning/5">
                <AlertTriangle className="h-4 w-4 text-warning" />
                <AlertDescription className="text-sm">
                  {t('rgbWarning')} <strong>RGB</strong> {t('rgbWarning2')}
                </AlertDescription>
              </Alert>
            )}

            {rgbHold && (
              <div className="rounded-lg border border-warning/60 bg-warning/5 p-4 space-y-3" data-testid="rgb-first">
                <div className="flex gap-2">
                  <AlertTriangle className="h-5 w-5 text-warning shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-sm font-semibold">
                      {rgbPages === null ? t('pressRgbChecking') : fillVars(t('rgbFirstTitle'), { n: rgbPages.length, pages: pitstopRanges(rgbPages) })}
                    </div>
                    {rgbPages !== null && <p className="text-sm text-muted-foreground">{t('rgbFirstBody')}</p>}
                  </div>
                </div>
                {rgbPages !== null && (
                  <>
                    {!pressGs && <p className="text-sm text-warning">{fillVars(t('pressNoGs'), { error: '' })}</p>}
                    <div className="flex flex-wrap items-center gap-3">
                      <Label htmlFor="rgb-first-profile" className="text-sm">{t('pressProfile')}</Label>
                      <Select value={pressProfile} onValueChange={setPressProfile} disabled={!!pressBusy}>
                        <SelectTrigger id="rgb-first-profile" className="w-[320px] max-w-full"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {pressProfiles.map(p => (
                            <SelectItem key={p.id} value={p.id}>{p.name}{p.own ? ` · ${t('pressOwn')}` : ''}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <Button className="gap-2" onClick={() => runPress('cmyk', true)} disabled={!!pressBusy || !pressGs} data-testid="rgb-first-convert">
                        {pressBusy === 'cmyk' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
                        {t('rgbFirstConvert')}
                      </Button>
                      <Button variant="ghost" onClick={() => setRgbAsIs(pdfData)} disabled={!!pressBusy} data-testid="rgb-first-asis">
                        {t('rgbFirstAsIs')}
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">{fillVars(t('rgbFirstNames'), { base: plainName(pdfFileName.replace(/\.pdf$/i, '')) })}</p>
                    {pressBusy === 'cmyk' && (
                      <div className="space-y-1" aria-live="polite">
                        <Progress value={Math.round((pressProg?.fraction ?? 0) * 100)} className="h-2" />
                        <p className="text-xs text-muted-foreground">
                          {pressProg?.page ? fillVars(t('pressProgress'), { what: t('pressWhatCmyk'), page: pressProg.page, pages: pressProg.pages ?? '?' }) : t('pressStarting')}
                        </p>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {colorSpace === 'Gray' && (
              <Alert className="border-blue-500/50 bg-blue-500/5">
                <Info className="h-4 w-4 text-blue-500" />
                <AlertDescription className="text-sm">
                  {t('grayscaleNote')} <strong>{t('grayscale')}</strong> {t('grayscaleNote2')}
                </AlertDescription>
              </Alert>
            )}

            {rgbBlendGroup && (
              <Alert className="border-warning/50 bg-warning/5">
                <AlertTriangle className="h-4 w-4 text-warning" />
                <AlertDescription className="text-sm">
                  <strong>{t('rgbGroupTitle')}</strong> {t('rgbGroupBody')}
                  <span className="mt-1 block text-muted-foreground">{t('rgbGroupFix')}</span>
                </AlertDescription>
              </Alert>
            )}
          </div>
        )}
      </section>

      {((pdfData && pdfPages > 0) || (apfillOverride && effectivePageCount > 0)) && (
        <>
          {/* Source indicator + Mixed-size warning */}
          {apfillOverride && (
            <div className="space-y-2">
              <div className="text-xs text-muted-foreground">
                {t('apfillSourceIndicator')}:{' '}
                <span className="font-medium text-foreground">
                  {apfillOnly ? t('apfillOnlyMode') : t('apfillWithPdf')}
                </span>
              </div>
              {apfillIsMixed && (
                <div className="rounded-lg border border-warning/40 bg-warning/5 p-4 space-y-3">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="text-sm font-semibold">{t('apfillMixedSizesTitle')}</div>
                      <div className="text-xs text-muted-foreground">{t('apfillMixedSizesHint')}</div>
                    </div>
                  </div>
                  <div className="space-y-1.5 pl-6">
                    {apfillSizeGroups.map(g => (
                      <label key={g.key} className="flex items-center gap-2 text-sm cursor-pointer">
                        <input
                          type="radio"
                          name="apfill-size"
                          checked={(apfillSizeKey ?? '') === g.key}
                          onChange={() => { setApfillSizeKey(g.key); setPageResults(null); setSheetResults(null); }}
                        />
                        <span className="font-mono">{g.wMm.toFixed(1)} × {g.hMm.toFixed(1)} mm</span>
                        <span className="text-xs text-muted-foreground">@ {g.dpi} dpi · {g.count} {t('pages')}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step — Binding */}
          <section className="space-y-3">
            <StepHeader number={step++} title={t('bindingType')} />
            <BindingSelector compact value={binding} onChange={b => { setBinding(b); setSheetResults(null); }} />
          </section>

          {/* Step — Paper (for sawing/hardcover) */}
          {showSignature && (
            <>
              <section className="space-y-3">
                <StepHeader number={step++} title={t('bookBlockPaper')} />
                <PaperSelector
                  papers={papers}
                  onPapersChange={setPapers}
                  selectedPaperId={selectedPaperId}
                  onSelectedPaperChange={setSelectedPaperId}
                  devices={[]}
                  selectedDeviceIds={[]}
                />
              </section>

              {selectedPaper && (
                <section className="space-y-3">
                  <StepHeader number={step++} title={t('signatureSets')} />
                  <SignatureSection
                    pages={effectivePageCount}
                    paperThickness={selectedPaper.thickness}
                    overridePagesA={sigOverrideA}
                    overridePagesB={sigOverrideB}
                    onOverrideA={setSigOverrideA}
                    onOverrideB={setSigOverrideB}
                    sizesOverride={sigSizesOverride}
                    onSizesOverride={setSigSizesOverride}
                  />
                  {setsConfirm}
                </section>
              )}
            </>
          )}

          {/* Analyze button */}
          <div className="pt-2">
            <Button
              size="lg"
              className="w-full gap-2 text-base"
              onClick={handleAnalyze}
              disabled={analyzing || analyzeBlocked}
            >
              {analyzing ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  {t('analyzingPage')} {progress.current} {t('of')} {progress.total}…
                </>
              ) : (
                <>
                  <Droplets className="h-5 w-5" />
                  {apfillOverride ? t('apfillApplyValues') : t('analyzeInkCoverage')}
                </>
              )}
            </Button>
            {analyzing && (
              <div className="mt-3 space-y-1.5">
                <Progress value={pctDone} />
                <div className="flex flex-wrap justify-between gap-x-4 text-xs font-mono text-muted-foreground">
                  <span>
                    {pctDone}% · {t('analyzeElapsed')} {mmss(elapsedMs)}
                    {remainingMs > 0 && <> · ~{mmss(remainingMs)} {t('analyzeRemaining')}</>}
                  </span>
                  <span>{t('analyzeKeepOpen')}</span>
                </div>
              </div>
            )}
            {apfillOnly && !pageResults && (
              <div className="mt-2 text-xs text-muted-foreground italic">
                {t('apfillNeedsPdfForPreview')} {t('apfillNeedsPdfForSplit')}
              </div>
            )}
          </div>

          {/* Results */}
          {pageResults && sheetResults && (
            <section className="space-y-6">
              <StepHeader number={step++} title={t('results')} />

              {/* The answer first (v4.11): sheets, sides, pages, and why black pages may not all go to the black press */}
              <div className="rounded-lg border bg-card p-4 space-y-4" data-testid="verdict">
                <div className="grid grid-cols-3 gap-4">
                  <SummaryCard label={t('colorSheets')} value={colorSheets.length} className="border-primary/30 bg-primary/5" />
                  <SummaryCard label={t('kOnlySheets')} value={kSheets.length} className="border-border bg-secondary/50" />
                  <SummaryCard label={t('totalSheets')} value={sheetResults.length} className="" />
                </div>
                <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="verdict-sides">
                  {sidesGroups.map(g => (
                    <span key={g.label} className="inline-flex items-center gap-2 rounded-md border px-2 py-1">
                      <span className="font-semibold">{g.label}</span>
                      <span className="tabular-nums text-muted-foreground">{fillVars(t('verdictSheetsN'), { n: g.sheets.length })}</span>
                    </span>
                  ))}
                </div>
                <div className="space-y-1 text-sm" data-testid="verdict-pages">
                  <p>{fillVars(t('verdictPages'), { c: kStory.colour, k: kStory.k })}</p>
                  {kStory.k > 0 && (kStory.stranded.length === 0
                    ? <p className="text-muted-foreground">{t('verdictKAll')}</p>
                    : <p className="text-muted-foreground" data-testid="verdict-stranded">{fillVars(t('verdictKStranded'), {
                        on: kStory.onK, k: kStory.k, pages: pitstopRanges(kStory.stranded), sheets: pitstopRanges(kStory.sheets) })}</p>)}
                </div>
              </div>

              {/* What goes through the machine: 4/4, 4/3, 4/1 … per imposed sheet (v4.24) */}
              <PressSheetsCard plan={pressPlan} layout={pressLayout}
                machines={devices} machineId={pressDevice?.id ?? 'auto'} bestMachine={autoPressImpo?.deviceName} fromLayout={fromTab?.binding === binding} onMachine={setPressDeviceId}
                fills={pressJob ? fillsFor(pressJob) : []}
                onFill={setSheetFill} runSize={Math.max(1, job.runSize)}>
                {!setsOk && setsConfirm}
              </PressSheetsCard>

              {/* For press (v4.7, reworked v4.11): RGB to CMYK, a page list to gray. Only inside Tools-Shtek. */}
              {press && pdfData && (
                <div className="rounded-lg border p-4 space-y-4" data-testid="press-card">
                  <div className="space-y-1">
                    <div className="text-sm font-semibold">{t('pressTitle')}</div>
                    <p className="text-sm text-muted-foreground max-w-[75ch]">{t('pressLead')}</p>
                  </div>
                  {!pressGs && (
                    <Alert className="border-warning/50 bg-warning/5"><AlertTriangle className="h-4 w-4 text-warning" />
                      <AlertDescription className="text-sm">{fillVars(t('pressNoGs'), { error: '' })}</AlertDescription></Alert>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="press-profile" className="text-sm">{t('pressProfile')}</Label>
                    <Select value={pressProfile} onValueChange={setPressProfile} disabled={!!pressBusy}>
                      <SelectTrigger id="press-profile" className="w-[320px] max-w-full"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {pressProfiles.map(p => (
                          <SelectItem key={p.id} value={p.id}>{p.name}{p.own ? ` · ${t('pressOwn')}` : ''}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="gray-pages" className="text-sm">{t('grayLabel')}</Label>
                    <Input id="gray-pages" value={grayText} data-testid="gray-pages" className="font-mono max-w-[520px]"
                      placeholder="21-30" disabled={!!pressBusy} spellCheck={false}
                      onChange={e => { setGrayText(e.target.value); setGrayEdited(true); }} />
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span data-testid="gray-count">{grayPages.length ? fillVars(t('grayCount'), { n: grayPages.length }) : t('grayEmpty')}</span>
                      {grayEdited && (
                        <button type="button" className="text-primary underline underline-offset-4" data-testid="gray-reset"
                          onClick={() => setGrayEdited(false)}>
                          {fillVars(t('grayReset'), { pages: pitstopRanges(kPages) || '—' })}
                        </button>
                      )}
                    </div>
                    {grayList.bad.length > 0 && (
                      <p className="text-xs text-destructive flex gap-1.5" data-testid="gray-bad"><AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                        <span>{fillVars(t('grayBad'), { bad: grayList.bad.join(', ') })}</span></p>
                    )}
                    {grayList.over.length > 0 && (
                      <p className="text-xs text-destructive flex gap-1.5" data-testid="gray-over"><AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                        <span>{fillVars(t('grayOver'), { total: pdfPages, pages: pitstopRanges(grayList.over) })}</span></p>
                    )}
                    {grayColourPages.length > 0 && (
                      <p className="text-xs text-warning flex gap-1.5" data-testid="gray-colour"><AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                        <span>{fillVars(t('grayColour'), { pages: pitstopRanges(grayColourPages) })}</span></p>
                    )}
                    {cmyGrayPages.length > 0 && (
                      <p className="text-xs text-warning flex gap-1.5"><AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                        <span>{fillVars(t('pressCmyGray'), { pages: pitstopRanges(cmyGrayPages) })}</span></p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <Button className="gap-2" data-testid="press-gray"
                      onClick={() => runPress(rgbPages?.length ? 'both' : 'kgray')}
                      disabled={!grayPages.length || grayList.bad.length > 0 || !!pressBusy || !pressGs}>
                      {pressBusy === 'kgray' || pressBusy === 'both' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
                      {rgbPages?.length ? t('graySaveBtnRgb') : t('graySaveBtn')}
                    </Button>
                    {!!rgbPages?.length && (
                      <Button variant="outline" className="gap-2" onClick={() => runPress('cmyk')} data-testid="press-cmyk"
                        disabled={!!pressBusy || !pressGs}>
                        {pressBusy === 'cmyk' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
                        {fillVars(t('pressCmykOnly'), { n: rgbPages.length })}
                      </Button>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {fillVars(t('pressNames'), { base: plainName(pdfFileName.replace(/\.pdf$/i, '')) })}
                  </p>
                  {pressBusy && (
                    <div className="space-y-1" aria-live="polite">
                      <Progress value={Math.round((pressProg?.fraction ?? 0) * 100)} className="h-2" />
                      <p className="text-xs text-muted-foreground">
                        {pressProg?.page ? fillVars(t('pressProgress'), {
                          what: pressProg.step === 'gray' ? t('pressWhatGray') : t('pressWhatCmyk'),
                          page: pressProg.page, pages: pressProg.pages ?? '?',
                        }) + (pressProg.passes && pressProg.passes > 1 ? ` (${pressProg.pass}/${pressProg.passes})` : '')
                          : t('pressStarting')}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Where the numbers come from — one plain line */}
              <p className="text-sm text-muted-foreground" data-testid="coverage-source">
                {apfillOverride ? t('apfillAuthoritativeBanner') : t('pressKBanner')}
              </p>

              {/* Safe K-only candidates advisory */}
              {kOnlyCandidates.length > 0 && !kCandidatesDismissed && (
                <div className="rounded-lg border border-warning/40 bg-warning/5 p-4 relative">
                  <button
                    type="button"
                    onClick={() => setKCandidatesDismissed(true)}
                    className="absolute top-2 right-2 text-muted-foreground hover:text-foreground transition-colors"
                    aria-label={t('kOnlyCandidatesDismiss')}
                  >
                    <X className="h-4 w-4" />
                  </button>
                  <div className="flex items-start gap-3">
                    <Lightbulb className="h-5 w-5 text-warning shrink-0 mt-0.5" />
                    <div className="flex-1 space-y-2">
                      <div className="text-sm font-semibold">{t('kOnlyCandidatesTitle')}</div>
                      <div className="text-sm text-muted-foreground">
                        <strong className="text-foreground">{kOnlyCandidates.length}</strong> {t('kOnlyCandidatesDescription')}
                      </div>
                      <div className="text-sm">
                        <span className="text-muted-foreground">{t('kOnlyCandidatesPagesLabel')} </span>
                        <span className="font-mono text-foreground">
                          {formatNumberRanges(kOnlyCandidates.map(p => p.pageNumber))}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground pt-1">
                        {t('kOnlyCandidatesSavings')} <strong className="text-foreground font-mono">{kOnlyCandidates.length}</strong> {t('kOnlyCandidatesClicks')}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Coverage: the page, the operator's sheet, HP's 750 x 530 - CMYK and EPM */}
              {avgCoverage && pdfDimensions && (
                <SheetCoverageCard
                  page={avgCoverage}
                  pageW={pdfDimensions.w}
                  pageH={pdfDimensions.h}
                  papers={compatiblePapers}
                  sheetId={sheetId}
                  onSheetId={setTargetPaperId}
                  imposition={impo}
                  customW={customW}
                  customH={customH}
                  onCustomW={setCustomW}
                  onCustomH={setCustomH}
                  sheetW={targetSheet?.w ?? 0}
                  sheetH={targetSheet?.h ?? 0}
                  n={sheetN}
                  hpN={hpN}
                  autoN={autoSheetN}
                  onN={setSheetPagesN}
                  onAutoN={() => setSheetPagesN(null)}
                  onSheet={onSheetCov}
                  onHp={onHpCov}
                />
              )}

              {/* Sheet sides: 4/4, 4/1, 1/1 */}
              {sidesGroups.length > 0 && (
                <div className="rounded-lg border p-4 space-y-3" data-testid="sheet-sides">
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-semibold">{t('sidesTitle')}<InfoTip text={t('sidesLead')} /></div>
                  </div>
                  <SheetMap sheets={sheetSides} />
                  <div className="grid gap-2">
                    {sidesGroups.map(g => {
                      const color = g.label.startsWith('4');
                      const front = g.sheets.filter(s => s.colorSide === 'front').map(s => s.sheetNumber);
                      const back = g.sheets.filter(s => s.colorSide === 'back').map(s => s.sheetNumber);
                      const pages = g.sheets.flatMap(s => s.pages).filter(p => p <= effectivePageCount);
                      return (
                        <div key={g.label} className={`rounded-md border p-3 ${color ? 'border-primary/30 bg-primary/5' : 'border-border bg-secondary/50'}`}>
                          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                            <span className="font-mono text-lg font-bold">{g.label}</span>
                            <span className="text-sm font-semibold">{g.sheets.length} {t('sheets')}</span>
                            <span className="text-xs text-muted-foreground">{t(SIDES_HINT[g.label])}</span>
                          </div>
                          <div className="mt-1 text-sm font-mono text-muted-foreground">
                            {t('sidesSheets')}: {formatNumberRanges(g.sheets.map(s => s.sheetNumber))}
                          </div>
                          {g.label === '4/1' && (
                            <div className="text-xs text-muted-foreground">
                              {t('sidesFrontBack').replace('{f}', front.length ? formatNumberRanges(front) : '—').replace('{b}', back.length ? formatNumberRanges(back) : '—')}
                            </div>
                          )}
                          <SheetPageList
                            label={t('sheetPagesLabel')}
                            hint={t('pitstopHint')}
                            pages={pages}
                            borderClass={color ? 'border-primary/20' : 'border-border'}
                            copyKey={`sides-${g.label}`}
                            copiedListKey={copiedListKey}
                            onCopy={copyPitstopList}
                            copyLabel={t('apfillCopyList')}
                            copiedLabel={t('apfillCopied')}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Colour / K split into a folder (dk, 2026-12-10) */}
              {sheetResults && sheetResults.length > 0 && (
                <div className="rounded-lg border p-4 space-y-3" data-testid="split-card">
                  <div className="space-y-1">
                    <div className="text-sm font-semibold">{t('splitBothTitle')}</div>
                    <p className="text-xs text-muted-foreground">{t('splitBothLead')}</p>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2 text-sm">
                    <div className="rounded-md border border-primary/30 bg-primary/5 p-3">
                      <div className="font-medium">{fillVars(t('splitBothColor'), { n: colorSheets.length })}</div>
                      <div className="text-xs text-muted-foreground font-mono truncate" title={pitstopRanges(colorSheetPages)}>
                        {colorSheetPages.length ? `${t('pagesLabel')}: ${pitstopRanges(colorSheetPages)}` : t('splitBothNone')}
                      </div>
                    </div>
                    <div className="rounded-md border bg-secondary/50 p-3">
                      <div className="font-medium">{fillVars(t('splitBothK'), { n: kSheets.length })}</div>
                      <div className="text-xs text-muted-foreground font-mono truncate" title={pitstopRanges(bwSheetPages)}>
                        {bwSheetPages.length ? `${t('pagesLabel')}: ${pitstopRanges(bwSheetPages)}` : t('splitBothNone')}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <Button className="gap-2" onClick={saveBothSplits}
                      disabled={!pdfData || exporting !== null} data-testid="split-both"
                      title={!pdfData ? t('apfillNeedsPdfForSplit') : undefined}>
                      {exporting === 'both' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderDown className="h-4 w-4" />}
                      {exporting === 'both' ? t('exportPreparing') : t('splitBothBtn')}
                    </Button>
                    <span className="text-xs text-muted-foreground">
                      {fillVars(t('splitBothNames'), { base: plainName(pdfFileName.replace(/\.pdf$/i, '')) })}
                    </span>
                  </div>
                </div>
              )}

              {apfillOnly && offSizePages.length > 0 && (
                <Alert className="border-warning/50 bg-warning/5">
                  <AlertTriangle className="h-4 w-4 text-warning" />
                  <AlertDescription className="text-sm">
                    {t('apfillOffSizePages')} ({offSizePages.length}):{' '}
                    <span className="font-mono">{formatNumberRanges(offSizePages)}</span>
                  </AlertDescription>
                </Alert>
              )}

              {/* Export buttons */}
              <div className="flex flex-wrap gap-3">
                <Button
                  variant="outline"
                  className="gap-2"
                  onClick={async () => {
                    if (!sheetResults || !pageResults) return;
                    const colorText = pitstopRanges(colorSheetPages);
                    const bwText = pitstopRanges(bwSheetPages);
                    await guard(splitIssues({ color: colorText, bw: bwText }), async () => {
                    setExporting('report');
                    try {
                    await yieldToBrowser();
                    await exportAnalysisPdf({
                      fileName: pdfFileName || apfillFileName,
                      totalPages: effectivePageCount,
                      binding,
                      colorSheetCount: colorSheets.length,
                      bwSheetCount: kSheets.length,
                      totalSheets: sheetResults.length,
                      colorSheetRanges: formatRanges(colorSheets),
                      bwSheetRanges: formatRanges(kSheets),
                      colorPages: formatNumberRanges(colorPages),
                      bwPages: formatNumberRanges(bwPages),
                      colorSheetPages: colorText,
                      bwSheetPages: bwText,
                      colorPairs: colorPairsStr,
                      bwPairs: bwPairsStr,
                      insertionGuide,
                      insertionString: insertionGuide.map(e => `${e.afterBwPage}/${e.insertCount}/`).join(', '),
                      bindingLabel: t(({ 'perfect': 'perfect', 'perfect-sawing': 'perfectSawing', 'hardcover': 'hardcover', 'saddle-stitch': 'saddleStitch', 'free-bind': 'freeBind', 'spiral': 'spiral', 'cut-flat': 'cutFlat' } as const)[binding]),
                      sides: sidesGroups.map(g => {
                        const front = g.sheets.filter(s => s.colorSide === 'front').map(s => s.sheetNumber);
                        const back = g.sheets.filter(s => s.colorSide === 'back').map(s => s.sheetNumber);
                        return {
                          label: g.label,
                          hint: t(SIDES_HINT[g.label]),
                          count: g.sheets.length,
                          sheets: formatNumberRanges(g.sheets.map(s => s.sheetNumber)),
                          pages: pitstopRanges(g.sheets.flatMap(s => s.pages).filter(p => p <= effectivePageCount)),
                          frontBack: g.label === '4/1'
                            ? t('sidesFrontBack').replace('{f}', front.length ? formatNumberRanges(front) : '—').replace('{b}', back.length ? formatNumberRanges(back) : '—')
                            : undefined,
                        };
                      }),
                      pressSheets: pressPlan ? {
                        layout: pressLayout, fill: t(FILL_KEY[pressPlan.fill]), runSize: Math.max(1, job.runSize),
                        different: pressPlan.sheets.length, repeats: pressPlan.repeats,
                        rows: pressPlan.groups.map(g => ({
                          label: g.label, count: g.sheets.length, run: g.run, inks: g.inks.join(', '),
                          sheets: formatNumberRanges(g.sheets.map(s => s.no)),
                          pages: formatNumberRanges(g.sheets.flatMap(s => [...s.front, ...s.back])),
                        })),
                      } : null,
                      coverage,
                      sheetCoverage: onSheetCov && onHpCov && targetSheet && pdfDimensions ? {
                        page: { w: pdfDimensions.w, h: pdfDimensions.h },
                        n: sheetN,
                        hpN,
                        sheet: {
                          w: targetSheet.w, h: targetSheet.h, ...onSheetCov,
                          ...(sheetId === 'imposition' && impo ? { label: fillVars(t('sheetCovRowImpo'), {
                            dev: impo.deviceName, w: String(Math.round(targetSheet.w)), h: String(Math.round(targetSheet.h)), n: sheetN,
                          }) } : {}),
                        },
                        hp: { ...HP_MAX_SHEET, ...onHpCov },
                      } : null,
                      t,
                    });
                    } finally {
                      setExporting(null);
                    }
                    }, fillVars(t('guardOkAnalysis'), { n: colorSheetPages.length + bwSheetPages.length }));
                  }}
                  disabled={exporting !== null || !setsOk}
                  data-testid="export-report"
                >
                  {exporting === 'report'
                    ? <Loader2 className="h-4 w-4 animate-spin" />
                    : <FileDown className="h-4 w-4" />}
                  {exporting === 'report' ? t('exportPreparing') : t('exportAnalysisPdf')}
                </Button>
                {!setsOk && <p className="self-center text-sm text-muted-foreground">{t('setsExportHint')}</p>}
              </div>
              <div className="space-y-3">
                <div className="rounded-lg border border-primary/30 bg-primary/5 p-4">
                  <div className="text-sm font-semibold mb-1">{t('colorSheets')} ({colorSheets.length})</div>
                  <div className="text-sm font-mono text-muted-foreground">{formatRanges(colorSheets)}</div>
                  <SheetPageList
                    label={t('sheetPagesLabel')}
                    hint={t('pitstopHint')}
                    pages={colorSheetPages}
                    borderClass="border-primary/20"
                    copyKey="pitstop-color"
                    copiedListKey={copiedListKey}
                    onCopy={copyPitstopList}
                    copyLabel={t('apfillCopyList')}
                    copiedLabel={t('apfillCopied')}
                  />
                </div>
                <div className="rounded-lg border border-border bg-secondary/50 p-4">
                  <div className="text-sm font-semibold mb-1">{t('kOnlySheets')} ({kSheets.length})</div>
                  <div className="text-sm font-mono text-muted-foreground">{formatRanges(kSheets)}</div>
                  <SheetPageList
                    label={t('sheetPagesLabel')}
                    hint={t('pitstopHint')}
                    pages={bwSheetPages}
                    borderClass="border-border"
                    copyKey="pitstop-bw"
                    copiedListKey={copiedListKey}
                    onCopy={copyPitstopList}
                    copyLabel={t('apfillCopyList')}
                    copiedLabel={t('apfillCopied')}
                  />
                </div>
              </div>

              {/* Page-level detail */}
              <Collapsible>
                <CollapsibleTrigger className="flex items-center gap-2 text-sm font-semibold hover:text-primary transition-colors w-full">
                  <ChevronRight className="h-4 w-4 transition-transform duration-200 [[data-state=open]>&]:rotate-90" />
                  {t('pageLevelDetail')}
                </CollapsibleTrigger>
                <CollapsibleContent className="pt-3 space-y-3">
                   <div className="rounded-lg border border-primary/30 bg-primary/5 p-4">
                     <div className="text-sm font-semibold mb-1">{t('colorPages')} ({colorPages.length})</div>
                     <div className="text-sm font-mono text-muted-foreground">{formatNumberRanges(colorPages)}</div>
                     {colorPairsStr && (
                       <div className="mt-2 pt-2 border-t border-primary/20">
                         <div className="text-sm font-semibold mb-1">{t('colorPagePairs')} ({colorSheets.length})</div>
                         <div className="text-xs font-mono text-muted-foreground">{colorPairsStr}</div>
                       </div>
                     )}
                   </div>
                   <div className="rounded-lg border border-border bg-secondary/50 p-4">
                     <div className="text-sm font-semibold mb-1">{t('bwPages')} ({bwPages.length})</div>
                     <div className="text-sm font-mono text-muted-foreground">{formatNumberRanges(bwPages)}</div>
                     {bwPairsStr && (
                       <div className="mt-2 pt-2 border-t border-border">
                         <div className="text-sm font-semibold mb-1">{t('bwPagePairs')} ({kSheets.length})</div>
                         <div className="text-xs font-mono text-muted-foreground">{bwPairsStr}</div>
                       </div>
                     )}
                   </div>
                 </CollapsibleContent>
              </Collapsible>

              {/* Detailed mode toggle + per-page debug table */}
              <div className="flex items-center gap-3 pt-2">
                <Switch
                  id="detailed-mode"
                  checked={detailedMode}
                  onCheckedChange={setDetailedMode}
                />
                <Label htmlFor="detailed-mode" className="text-sm cursor-pointer">
                  {t('detailedMode')}
                </Label>
              </div>

              {detailedMode && avgCoverage && (
                <div className="rounded-lg border bg-muted/20 p-4">
                  <div className="mb-3">
                    <div className="text-sm font-semibold">{t('avgInkCoverage')}</div>
                    <div className="text-xs text-muted-foreground">{t('avgInkCoverageDesc')}</div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <AvgChannelCard label="C" value={avgCoverage.cyan} className="text-cyan-600 dark:text-cyan-400 border-cyan-500/30 bg-cyan-500/5" />
                    <AvgChannelCard label="M" value={avgCoverage.magenta} className="text-pink-600 dark:text-pink-400 border-pink-500/30 bg-pink-500/5" />
                    <AvgChannelCard label="Y" value={avgCoverage.yellow} className="text-yellow-600 dark:text-yellow-500 border-yellow-500/30 bg-yellow-500/5" />
                    <AvgChannelCard label="K" value={avgCoverage.black} className="text-foreground border-border bg-muted/40" />
                    <AvgChannelCard label={t('avgTotal')} value={avgCoverage.total} className="text-primary border-primary/40 bg-primary/5" />
                  </div>

                </div>
              )}

              {detailedMode && (
                <div className="rounded-lg border overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b bg-muted/30">
                        <th className="text-left py-2 px-3 font-semibold text-muted-foreground">{t('detailPage')}</th>
                        <th className="text-left py-2 px-3 font-semibold text-muted-foreground">{t('detailVerdict')}</th>
                        <th className="text-right py-2 px-3 font-semibold text-cyan-600 dark:text-cyan-400 cursor-help" title={t('detailDensityTooltip')}>{t('detailCyan')}</th>
                        <th className="text-right py-2 px-3 font-semibold text-pink-600 dark:text-pink-400 cursor-help" title={t('detailDensityTooltip')}>{t('detailMagenta')}</th>
                        <th className="text-right py-2 px-3 font-semibold text-yellow-600 dark:text-yellow-400 cursor-help" title={t('detailDensityTooltip')}>{t('detailYellow')}</th>
                        <th
                          className="text-right py-2 px-3 font-semibold text-foreground cursor-help"
                          title={t('detailKTooltip')}
                        >
                          {t('detailK')}
                        </th>
                        <th
                          className="text-right py-2 px-3 font-semibold text-primary cursor-help"
                          title={t('detailInkedAreaTooltip')}
                        >
                          {t('detailInkedArea')}
                        </th>
                        <th className="text-left py-2 px-3 font-semibold text-muted-foreground">{t('detailSource')}</th>
                        <th className="text-left py-2 px-3 font-semibold text-muted-foreground">{t('detailReason')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pageResults.map(p => {
                        const c = p.cyan ?? 0;
                        const m = p.magenta ?? 0;
                        const y = p.yellow ?? 0;
                        const k = p.black ?? (p.kInk !== undefined ? p.kInk * 100 : 0);
                        const densTotal = c + m + y + k;
                        const cmyClose = Math.abs(c - m) <= 3 && Math.abs(m - y) <= 3 && Math.abs(c - y) <= 3;
                        const isRichBlack = densTotal > 240 || (cmyClose && k > 20);
                        const richBlackTitle = t('richBlackBadgeTooltip').replace('{total}', densTotal.toFixed(1));
                        return (
                        <tr key={p.pageNumber} className="border-b last:border-0 hover:bg-muted/20">
                          <td className="py-1.5 px-3 font-mono">{p.pageNumber}</td>
                          <td className="py-1.5 px-3">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {p.isColor ? (
                                <>
                                <Badge className="bg-warning/15 text-warning  border-warning/30 hover:bg-warning/20">
                                  {t('verdictColor')}
                                </Badge>
                                {kOnlyCandidatePages.has(p.pageNumber) && (
                                  <Badge
                                    title={t('kOnlyCandidatesBadgeTooltip')}
                                    className="bg-warning/15 text-warning  border-warning/30 hover:bg-warning/20"
                                  >
                                    {t('kOnlyCandidatesBadge')}
                                  </Badge>
                                )}
                                </>
                              ) : (
                                <Badge className="bg-success/15 text-success  border-success/30 hover:bg-success/20">
                                  {t('verdictKOnly')}
                                </Badge>
                              )}
                              {isRichBlack && (
                                <Badge
                                  title={richBlackTitle}
                                  className="bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30 hover:bg-red-500/20"
                                >
                                  {t('richBlackBadge')}
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="py-1.5 px-3 font-mono text-right">
                            {p.cyan !== undefined ? p.cyan.toFixed(2) : '—'}
                          </td>
                          <td className="py-1.5 px-3 font-mono text-right">
                            {p.magenta !== undefined ? p.magenta.toFixed(2) : '—'}
                          </td>
                          <td className="py-1.5 px-3 font-mono text-right">
                            {p.yellow !== undefined ? p.yellow.toFixed(2) : '—'}
                          </td>
                          <td className="py-1.5 px-3 font-mono text-right">
                            {p.black !== undefined ? p.black.toFixed(2) : (p.kInk !== undefined ? (p.kInk * 100).toFixed(2) : '—')}
                          </td>
                          <td className="py-1.5 px-3 font-mono text-right text-primary">
                            {p.inkedAreaPct !== undefined ? p.inkedAreaPct.toFixed(2) : '—'}
                          </td>
                          <td className="py-1.5 px-3 font-mono text-muted-foreground">
                            {p.source === 'apfill-xls' ? (
                              <Badge className="bg-success hover:bg-success text-white">APFill</Badge>
                            ) : p.source === 'mupdf-cmyk+gs-press-k' || p.source === 'mupdf-cmyk+gs-k'
                              ? t('sourcePressK')
                              : p.source === 'mupdf-cmyk'
                              ? t('sourceMupdf')
                              : p.source === 'vector'
                              ? t('sourceVector')
                              : p.source === 'raster'
                              ? t('sourceRaster')
                              : '—'}
                          </td>
                          <td className="py-1.5 px-3 text-muted-foreground truncate max-w-[280px]" title={p.reason}>
                            {p.reason ?? '—'}
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {detailedMode && sides.length > 0 && (
                <div className="space-y-2">
                  <div>
                    <div className="text-sm font-semibold">{t('pagesAsPrinted')}</div>
                    <div className="text-xs text-muted-foreground">{t('pagesAsPrintedDesc')}</div>
                  </div>
                  <div className="rounded-lg border overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b bg-muted/30">
                          <th className="text-left py-2 px-3 font-semibold text-muted-foreground">{t('sheetCol')}</th>
                          <th className="text-left py-2 px-3 font-semibold text-muted-foreground">{t('sideLabel')}</th>
                          <th className="text-left py-2 px-3 font-semibold text-muted-foreground">{t('pagesCol')}</th>
                          <th className="text-right py-2 px-3 font-semibold text-cyan-600 dark:text-cyan-400">{t('detailCyan')}</th>
                          <th className="text-right py-2 px-3 font-semibold text-pink-600 dark:text-pink-400">{t('detailMagenta')}</th>
                          <th className="text-right py-2 px-3 font-semibold text-yellow-600 dark:text-yellow-400">{t('detailYellow')}</th>
                          <th className="text-right py-2 px-3 font-semibold text-foreground">{t('detailK')}</th>
                          <th className="text-left py-2 px-3 font-semibold text-muted-foreground">{t('resultCol')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sides.map((s, i) => {
                          const prev = i > 0 ? sides[i - 1] : null;
                          const isNewSheet = !prev || prev.sheetNumber !== s.sheetNumber;
                          return (
                            <tr
                              key={`${s.sheetNumber}-${s.side}`}
                              className={`border-b last:border-0 hover:bg-muted/20 ${isNewSheet ? 'border-t-2 border-t-border' : ''}`}
                            >
                              <td className="py-1.5 px-3 font-mono">{isNewSheet ? s.sheetNumber : ''}</td>
                              <td className="py-1.5 px-3 text-muted-foreground">
                                {s.side === 'front' ? t('sideFront') : t('sideBack')}
                              </td>
                              <td className="py-1.5 px-3 font-mono">{s.pages[0]}, {s.pages[1]}</td>
                              <td className="py-1.5 px-3 font-mono text-right">{s.cyan.toFixed(2)}</td>
                              <td className="py-1.5 px-3 font-mono text-right">{s.magenta.toFixed(2)}</td>
                              <td className="py-1.5 px-3 font-mono text-right">{s.yellow.toFixed(2)}</td>
                              <td className="py-1.5 px-3 font-mono text-right">{s.black.toFixed(2)}</td>
                              <td className="py-1.5 px-3">
                                {s.isColor ? (
                                  <Badge className="bg-warning/15 text-warning  border-warning/30 hover:bg-warning/20">
                                    {t('verdictColor')}
                                  </Badge>
                                ) : (
                                  <Badge className="bg-success/15 text-success  border-success/30 hover:bg-success/20">
                                    {t('verdictKOnly')}
                                  </Badge>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Fiery insertion guide */}
              {insertionGuide.length > 0 && (
                <Collapsible>
                  <CollapsibleTrigger className="flex items-center gap-2 text-sm font-semibold hover:text-primary transition-colors w-full">
                    <ChevronRight className="h-4 w-4 transition-transform duration-200 [[data-state=open]>&]:rotate-90" />
                    {t('fieryInsertionGuide')}
                  </CollapsibleTrigger>
                  <CollapsibleContent className="pt-3">
                    <div className="rounded-lg border p-4 space-y-2">
                      <div className="text-xs text-muted-foreground mb-3">
                        {t('fieryDesc')}
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b">
                              <th className="text-left py-1.5 pr-4 font-semibold text-muted-foreground">#</th>
                              <th className="text-left py-1.5 pr-4 font-semibold text-muted-foreground">{t('afterBwPage')}</th>
                              <th className="text-left py-1.5 font-semibold text-muted-foreground">{t('insert')}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {insertionGuide.map((entry, i) => (
                              <tr key={i} className="border-b last:border-0">
                                <td className="py-1.5 pr-4 font-mono text-muted-foreground">{i + 1}</td>
                                <td className="py-1.5 pr-4 font-mono">{entry.afterBwPage}</td>
                                <td className="py-1.5 font-mono">{entry.insertCount} {entry.insertCount === 1 ? t('page') : t('pages')}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="text-xs text-muted-foreground mt-2 pt-2 border-t font-mono">
                        {insertionGuide.map((e, i) => `${e.afterBwPage}/${e.insertCount}/`).join(', ')}
                      </div>
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
};

const StepHeader = ({ number, title }: { number: number; title: string }) => (
  <div className="flex items-center gap-3">
    <span className="flex items-center justify-center w-7 h-7 rounded-full bg-primary text-primary-foreground text-sm font-semibold">
      {number}
    </span>
    <h2 className="text-base font-semibold">{title}</h2>
  </div>
);

const ColorSpaceBadge = ({ colorSpace }: { colorSpace: DetectedColorSpace }) => {
  if (colorSpace === 'CMYK') {
    return (
      <Badge className="bg-success/15 text-success  border-success/30 hover:bg-success/20 gap-1">
        <CheckCircle className="h-3 w-3" /> CMYK
      </Badge>
    );
  }
  if (colorSpace === 'RGB') {
    return (
      <Badge className="bg-warning/15 text-warning  border-warning/30 hover:bg-warning/20 gap-1">
        <AlertTriangle className="h-3 w-3" /> RGB
      </Badge>
    );
  }
  if (colorSpace === 'Gray') {
    return (
      <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30 hover:bg-blue-500/20 gap-1">
        <Info className="h-3 w-3" /> Grayscale
      </Badge>
    );
  }
  return <Badge variant="outline">Unknown</Badge>;
};

const SummaryCard = ({ label, value, className }: { label: string; value: number; className: string }) => (
  <div className={`rounded-lg border p-4 text-center ${className}`}>
    <div className="text-2xl font-bold font-mono">{value}</div>
    <div className="text-xs text-muted-foreground mt-1">{label}</div>
  </div>
);

const AvgChannelCard = ({ label, value, className }: { label: string; value: number; className: string }) => (
  <div className={`rounded-md border p-3 ${className}`}>
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-xs font-bold opacity-80">{label}</span>
      <span className="text-lg font-bold font-mono">{value.toFixed(2)}%</span>
    </div>
  </div>
);

type ApfillRundownShape = {
  total: number;
  colorPages: number[];
  kOnlyPages: number[];
  borderlinePages: number[];
  avgC: number; avgM: number; avgY: number; avgK: number; avgTotal: number;
  pageSize: { wMm: number; hMm: number; dpi: number; mixed: boolean } | null;
};

const formatMm = (n: number) => (Number.isInteger(n) ? n.toString() : n.toFixed(1));

const HP_SHEET_W = 750;
const HP_SHEET_H = 530;

function fitOnHpSheet(pw: number, ph: number) {
  if (pw <= 0 || ph <= 0) return { n: 0, orient: 'portrait' as const };
  const a = Math.floor(HP_SHEET_W / pw) * Math.floor(HP_SHEET_H / ph);
  const b = Math.floor(HP_SHEET_W / ph) * Math.floor(HP_SHEET_H / pw);
  const n = Math.max(a, b, 0);
  const orient: 'portrait' | 'landscape' = b > a ? 'landscape' : 'portrait';
  return { n, orient };
}

function ApfillRundownCard({
  rundown,
  apfillFileName,
  formatNumberRanges,
  copiedListKey,
  onCopyList,
  t,
}: {
  rundown: ApfillRundownShape;
  apfillFileName: string;
  formatNumberRanges: (nums: number[]) => string;
  copiedListKey: string | null;
  onCopyList: (key: string, pages: number[]) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  t: (k: any) => string;
}) {
  const renderChips = (pages: number[], emptyLabel: string, chipClass: string) => {
    if (!pages.length) {
      return <span className="text-muted-foreground italic text-xs">{emptyLabel}</span>;
    }
    const ranges = formatNumberRanges(pages).split(', ');
    return (
      <div className="flex flex-wrap gap-1">
        {ranges.map((r, i) => (
          <span
            key={i}
            className={`font-mono text-[11px] px-1.5 py-0.5 rounded border ${chipClass}`}
          >
            {r}
          </span>
        ))}
      </div>
    );
  };

  const pageW = rundown.pageSize?.wMm ?? 0;
  const pageH = rundown.pageSize?.hMm ?? 0;
  const auto = fitOnHpSheet(pageW, pageH);
  const [userN, setUserN] = useState<number | null>(null);
  // Reset override when source page size changes.
  useEffect(() => { setUserN(null); }, [pageW, pageH]);
  const effectiveN = userN ?? auto.n;
  const sheetArea = HP_SHEET_W * HP_SHEET_H;
  const ratio = pageW > 0 && pageH > 0
    ? Math.min(1, (effectiveN * pageW * pageH) / sheetArea)
    : 0;
  const hp = {
    C: rundown.avgC * ratio,
    M: rundown.avgM * ratio,
    Y: rundown.avgY * ratio,
    K: rundown.avgK * ratio,
    T: rundown.avgTotal * ratio,
  };
  const maxN = Math.max(auto.n, 8, effectiveN);

  return (
    <div className="rounded-lg border border-success/40 bg-success/5 p-4 space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <div className="font-semibold text-sm flex items-center gap-2">
            <Droplets className="h-4 w-4 text-success" />
            {t('apfillRundownTitle')}
          </div>
          <div className="text-xs text-muted-foreground mt-0.5">
            {t('apfillRundownSource')}{' '}
            <span className="font-medium text-foreground">{apfillFileName}</span> ·{' '}
            {t('apfillRundownNote')}
          </div>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <StatTile label={t('apfillColor')} value={rundown.colorPages.length} accent="text-rose-600 dark:text-rose-400" />
        <StatTile label={t('apfillKOnly')} value={rundown.kOnlyPages.length} accent="text-slate-700 dark:text-slate-300" />
        <StatTile label={t('apfillBorderline')} value={rundown.borderlinePages.length} accent="text-warning " />
        <StatTile label={t('apfillTotal')} value={rundown.total} accent="text-foreground" />
      </div>

      {/* Coverage tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        <CovTile dotClass="bg-cyan-400" label={t('apfillAvgC')} value={rundown.avgC} />
        <CovTile dotClass="bg-fuchsia-500" label={t('apfillAvgM')} value={rundown.avgM} />
        <CovTile dotClass="bg-yellow-300" label={t('apfillAvgY')} value={rundown.avgY} />
        <CovTile dotClass="bg-neutral-900 border border-neutral-700" label={t('apfillAvgK')} value={rundown.avgK} />
        <CovTile dotClass="bg-muted-foreground/40" label={t('apfillAvgTotal')} value={rundown.avgTotal} emphasised />
      </div>

      {/* Page size */}
      {rundown.pageSize && (
        <div className="rounded-md border border-border bg-muted/40 px-3 py-2 flex items-center gap-2 text-sm">
          <span className="font-semibold text-foreground">
            {rundown.pageSize.mixed ? t('apfillPageSizeMixed') : t('apfillPageSize')}:
          </span>
          <span className="font-mono text-base font-bold text-foreground">
            {formatMm(rundown.pageSize.wMm)} × {formatMm(rundown.pageSize.hMm)} mm
          </span>
          <span className="text-xs text-muted-foreground ml-auto font-mono">
            {rundown.pageSize.dpi} {t('apfillDpi')}
          </span>
        </div>
      )}

      {/* HP Indigo coverage */}
      {rundown.pageSize && (
        <div className="rounded-md border border-success/30 bg-background/60 p-3 space-y-3">
          <div className="flex items-baseline justify-between gap-2 flex-wrap">
            <div className="font-semibold text-sm">{t('apfillHpTitle')}</div>
            <div className="text-xs text-muted-foreground font-mono">{t('apfillHpSheet')}</div>
          </div>

          {auto.n === 0 ? (
            <div className="text-xs text-warning ">{t('apfillHpTooLarge')}</div>
          ) : (
            <div className="flex items-center gap-2 flex-wrap text-sm">
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => setUserN(Math.max(1, effectiveN - 1))}
                  disabled={effectiveN <= 1}
                >−</Button>
                <Input
                  type="number"
                  className="h-7 w-16 text-center font-mono"
                  value={effectiveN}
                  min={1}
                  max={maxN}
                  onChange={e => {
                    const v = parseInt(e.target.value, 10);
                    if (!isNaN(v)) setUserN(Math.max(1, Math.min(maxN, v)));
                  }}
                />
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => setUserN(Math.min(maxN, effectiveN + 1))}
                  disabled={effectiveN >= maxN}
                >+</Button>
                <span className="text-xs text-muted-foreground ml-1">{t('apfillHpPagesPerSheet')}</span>
              </div>
              <span className="text-xs text-muted-foreground font-mono">
                {t('apfillHpAuto')}: {auto.n} ({auto.orient})
              </span>
              {userN !== null && userN !== auto.n && (
                <button
                  type="button"
                  onClick={() => setUserN(null)}
                  className="text-xs underline text-muted-foreground hover:text-foreground"
                >
                  {t('apfillHpReset')}
                </button>
              )}
              <span className="text-xs text-muted-foreground font-mono ml-auto">
                {t('apfillHpUsage')} {(ratio * 100).toFixed(1)}%
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <CovTile dotClass="bg-cyan-400" label={t('apfillAvgC')} value={hp.C} />
            <CovTile dotClass="bg-fuchsia-500" label={t('apfillAvgM')} value={hp.M} />
            <CovTile dotClass="bg-yellow-300" label={t('apfillAvgY')} value={hp.Y} />
            <CovTile dotClass="bg-neutral-900 border border-neutral-700" label={t('apfillAvgK')} value={hp.K} />
            <CovTile dotClass="bg-muted-foreground/40" label={t('apfillAvgTotal')} value={hp.T} emphasised />
          </div>
        </div>
      )}

      {/* Page lists as chips */}
      <div className="space-y-2 pt-1">
        <ChipRow
          label={`${t('apfillColor')} (${rundown.colorPages.length})`}
          badgeClass="bg-rose-600 hover:bg-rose-600 text-white"
          pages={rundown.colorPages}
          copyKey="color"
          copiedListKey={copiedListKey}
          onCopy={onCopyList}
          copyLabel={t('apfillCopyList')}
          copiedLabel={t('apfillCopied')}
          content={renderChips(
            rundown.colorPages,
            t('apfillNoColor'),
            'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300',
          )}
        />
        <ChipRow
          label={`${t('apfillKOnly')} (${rundown.kOnlyPages.length})`}
          badgeClass="bg-slate-700 hover:bg-slate-700 text-white"
          pages={rundown.kOnlyPages}
          copyKey="kOnly"
          copiedListKey={copiedListKey}
          onCopy={onCopyList}
          copyLabel={t('apfillCopyList')}
          copiedLabel={t('apfillCopied')}
          content={renderChips(
            rundown.kOnlyPages,
            t('apfillNoKOnly'),
            'bg-slate-500/10 border-slate-500/30 text-slate-700 dark:text-slate-300',
          )}
        />
        <ChipRow
          label={`${t('apfillBorderline')} (${rundown.borderlinePages.length})`}
          badgeClass="bg-warning/15 text-warning  border-warning/40 border"
          pages={rundown.borderlinePages}
          copyKey="borderline"
          copiedListKey={copiedListKey}
          onCopy={onCopyList}
          copyLabel={t('apfillCopyList')}
          copiedLabel={t('apfillCopied')}
          content={renderChips(
            rundown.borderlinePages,
            t('apfillNoBorderline'),
            'bg-warning/10 border-warning/30 text-warning ',
          )}
          badgeTitle={t('apfillBorderlineHint')}
        />
      </div>
    </div>
  );
}

const StatTile = ({ label, value, accent }: { label: string; value: number; accent: string }) => (
  <div className="rounded-md border bg-background/60 px-3 py-2">
    <div className={`text-2xl font-bold font-mono leading-tight ${accent}`}>{value}</div>
    <div className="text-[11px] text-muted-foreground mt-0.5">{label}</div>
  </div>
);

const CovTile = ({
  dotClass,
  label,
  value,
  emphasised,
}: {
  dotClass: string;
  label: string;
  value: number;
  emphasised?: boolean;
}) => (
  <div className={`rounded-md border px-2.5 py-2 bg-background/60 ${emphasised ? 'ring-1 ring-success/30' : ''}`}>
    <div className="flex items-center gap-1.5">
      <span className={`inline-block h-2.5 w-2.5 rounded-full ${dotClass}`} />
      <span className="text-[11px] text-muted-foreground">{label}</span>
    </div>
    <div className="text-sm font-mono font-semibold mt-1">{value.toFixed(2)} %</div>
  </div>
);

/**
 * The page numbers behind a sheet list — what the prepress operator types into
 * PitStop. Shown next to the sheets rather than hidden in the detail panel,
 * because the sheet numbers alone are useless at the workstation.
 */
const SheetPageList = ({
  label,
  hint,
  pages,
  borderClass,
  copyKey,
  copiedListKey,
  onCopy,
  copyLabel,
  copiedLabel,
}: {
  label: string;
  hint: string;
  pages: number[];
  borderClass: string;
  copyKey: string;
  copiedListKey: string | null;
  onCopy: (key: string, pages: number[]) => void;
  copyLabel: string;
  copiedLabel: string;
}) => {
  if (pages.length === 0) return null;
  return (
    <div className={`mt-3 pt-2 border-t ${borderClass}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-semibold">
          {label} ({pages.length})
        </div>
        <button
          type="button"
          onClick={() => onCopy(copyKey, pages)}
          className="shrink-0 inline-flex items-center gap-1 rounded-md border border-border bg-background/60 px-1.5 py-0.5 text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          title={hint}
          aria-label={copyLabel}
        >
          {copiedListKey === copyKey ? (
            <>
              <Check className="h-3 w-3 text-success" />
              <span>{copiedLabel}</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>{copyLabel}</span>
            </>
          )}
        </button>
      </div>
      <div className="text-xs font-mono text-muted-foreground break-words mt-1">
        {pitstopRanges(pages)}
      </div>
      <div className="text-[10px] text-muted-foreground/80 mt-1">{hint}</div>
    </div>
  );
};

const ChipRow = ({
  label,
  badgeClass,
  content,
  badgeTitle,
  pages,
  copyKey,
  copiedListKey,
  onCopy,
  copyLabel,
  copiedLabel,
}: {
  label: string;
  badgeClass: string;
  content: ReactNode;
  badgeTitle?: string;
  pages: number[];
  copyKey: string;
  copiedListKey: string | null;
  onCopy: (key: string, pages: number[]) => void;
  copyLabel: string;
  copiedLabel: string;
}) => (
  <div className="flex gap-2 items-start">
    <span
      className={`shrink-0 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${badgeClass}`}
      title={badgeTitle}
    >
      {label}
    </span>
    <div className="min-w-0 flex-1">{content}</div>
    {pages.length > 0 && (
      <button
        type="button"
        onClick={() => onCopy(copyKey, pages)}
        className="shrink-0 inline-flex items-center gap-1 rounded-md border border-border bg-background/60 px-1.5 py-0.5 text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        title={copiedListKey === copyKey ? copiedLabel : copyLabel}
        aria-label={copyLabel}
      >
        {copiedListKey === copyKey ? (
          <>
            <Check className="h-3 w-3 text-success" />
            <span>{copiedLabel}</span>
          </>
        ) : (
          <>
            <Copy className="h-3 w-3" />
            <span>{copyLabel}</span>
          </>
        )}
      </button>
    )}
  </div>
);


// ── Sheet map (Imposinator Proof, v4.0) ────────────────────────────────
// Every sheet as a small leaf, front half and back half: process colour where
// that side prints four-colour, ink grey where it prints black only, empty
// where nothing prints. The whole job's colour pattern at a glance; the groups
// below give the lists to copy.
const PROCESS = 'linear-gradient(135deg, #0091D3 0 34%, #C2185B 34% 67%, #F2C500 67%)';
const sideStyle = (color: boolean | null): CSSProperties =>
  color === null ? { background: 'transparent' }
    : color ? { background: PROCESS }
    : { background: 'hsl(var(--foreground) / 0.55)' };

const SheetMap = ({ sheets }: { sheets: SheetSides[] }) => {
  const { t } = useLanguage();
  if (sheets.length === 0) return null;
  return (
    <div className="space-y-2" data-testid="sheet-map">
      <div className="flex flex-wrap gap-1.5">
        {sheets.map(s => (
          <div key={s.sheetNumber} className="flex flex-col items-center gap-0.5"
            title={`${t('sheet')} ${s.sheetNumber}: ${s.label} (${s.front.join(', ')}${s.back.length ? ' / ' + s.back.join(', ') : ''})`}
            data-testid="sheet-map-cell" data-label={s.label}>
            <div className="flex h-8 w-10 overflow-hidden rounded-[2px] border border-foreground/30">
              <div className="h-full flex-1" style={sideStyle(s.frontColor)} />
              <div className="h-full w-px bg-card" />
              <div className="h-full flex-1" style={sideStyle(s.backColor)} />
            </div>
            <span className="font-mono text-[11px] leading-none text-muted-foreground">{s.sheetNumber}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-[2px]" style={{ background: PROCESS }} />{t('mapColour')}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-[2px]" style={sideStyle(false)} />{t('mapBlack')}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-[2px] border border-foreground/30" />{t('mapBlank')}</span>
        <span>{t('mapHalves')}</span>
      </div>
    </div>
  );
};

export default InkCoveragePage;
