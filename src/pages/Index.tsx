import { isHpMaxSheet, type CoverageImposition } from '@/lib/sheetCoverage';
import { useState, useMemo, useEffect, useCallback, Suspense } from 'react';
import imposinatorLogo from '@/assets/imposinator_logo.png';
import { APP_VERSION, BUILD_STAMP } from '@/version';
import birografLogo from '@/assets/birograf_logo.png';
import { Calculator, Droplets, Globe, Info, User, Plus, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import PdfImport from '@/components/PdfImport';
import NumberInput from '@/components/NumberInput';
import BindingSelector from '@/components/BindingSelector';
import PaperSelector from '@/components/PaperSelector';
import CoverSection from '@/components/CoverSection';
import SignatureSection from '@/components/SignatureSection';
import { planSignatures } from '@/lib/signatureSpread';
import DeviceSelector from '@/components/DeviceSelector';
import TrySheetSize from '@/components/TrySheetSize';
import { trialSheets, type SheetDims } from '@/lib/trySize';
import ResultsSection from '@/components/ResultsSection';
import type { SingleCheckResults } from '@/components/SinglePaperCheck';
import ProofStrip from '@/components/ProofStrip';
import type { InkMode } from '@/lib/calculations';
import PackingAdvisor from '@/components/PackingAdvisor';
import { PdfInfo, BindingType, PaperType, PrintDevice, PaperSize, ImpositionResult, MixedImpositionResult, CoverSettings, DeviceMode } from '@/lib/types';
import { fewerClicks, mixedCandidate, rankForRun, resultPages, pagesPerProduction, isFlatWork, calcRealDimensions, calcSinglesOptions, SinglesAlternative, MarginRelief, calcCoverDimensions, calcSpineThickness, calcImposition, calcMixedImposition, getBestResults, calcOptimizationSuggestions, calcSignatureSplit, calcRecommendedSpiralDiameter, OptimizationSuggestion, DEFAULT_COVER_SETTINGS, validateOffsetJob, suggestNextPow2, applyDeviceMode, defaultFlapWidth, hardcoverSpineAllowance, coverLabBlockThickness } from '@/lib/calculations';
import { defaultPapers, defaultDevices, defaultPaperSizes, migratePaperSizes } from '@/lib/defaultData';
import PaperCatalogNotice from '@/components/PaperCatalogNotice';
import { applyTheme, readTheme, saveTheme, type Theme } from '@/lib/theme';
import { adviseImposition, type AdvisorResult, type PackingChoice } from '@/lib/packingAdvisor';
import JobBar from '@/components/JobBar';
import AnswerCard from '@/components/AnswerCard';
import { colourTarget, listenForHandoff, sendToColorzilla, type ColourHandoff } from '@/lib/colourHandoff';
import JobsPicker from '@/components/JobsPicker';
import { readJobs, rememberRecent, saveJob, deleteJob, clearJobs, type SavedJob } from '@/lib/savedJobs';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { SlidersHorizontal, ChevronDown, ArrowLeft, ArrowUp } from 'lucide-react';
import { toast } from 'sonner';
import { useWhiteMarginScan } from '@/hooks/useWhiteMarginScan';
import CompareTable from '@/components/CompareTable';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { fillVars } from '@/lib/exportGuard';
import { useLanguage } from '@/contexts/useLanguage';
import { useProfile } from '@/contexts/useProfile';
import { TranslationKey } from '@/lib/translations';

// A plain import, not lazy(): the portable build is one file, so lazy loading saved nothing, and the
// inlined lazy module could be asked for before it was defined. That crashed the colour tab when a PDF
// arrived while the app was still starting (Colorzilla in Tools-Shtek, after Tabakomath had a PDF).
import InkCoveragePage from '@/components/InkCoveragePage';

const BINDING_LABEL_KEYS: Record<BindingType, TranslationKey> = {
  'perfect': 'perfectShort',
  'perfect-sawing': 'perfectSawingShort',
  'hardcover': 'hardcover',
  'saddle-stitch': 'saddleStitchShort',
  'free-bind': 'freeBindShort',
  'spiral': 'spiralShort',
  'cut-flat': 'cutFlat',
};

const COVER_SETTINGS_BASE = 'app_cover_settings';
const PAPERS_BASE = 'papers-v1';
// Fingerprint of the shop catalogue this profile last reconciled with (v2.0).
const PAPER_CATALOG_BASE = 'papers-catalog';
const DEVICES_BASE = 'devices';
const PAPER_SIZES_BASE = 'paperSizes';
const JOB_DEFAULTS_BASE = 'job-defaults';

interface JobDefaults {
  bleed: number;
  cutMarks: number;
  lamination: number;
  binding: BindingType;
  selectedDeviceIds: string[];
  deviceMode: DeviceMode;
}

const DEFAULT_JOB_DEFAULTS: JobDefaults = {
  bleed: 3,
  cutMarks: 3,
  lamination: 5,
  binding: 'perfect',
  selectedDeviceIds: [],
  deviceMode: 'duplex',
};

const readLS = (key: string): string | null => {
  if (typeof window === 'undefined') return null;
  try { return window.localStorage.getItem(key); } catch { return null; }
};
const writeLS = (key: string, value: string) => {
  if (typeof window === 'undefined') return;
  try { window.localStorage.setItem(key, value); } catch { /* ignore */ }
};

const loadPapers = (key: string): PaperType[] => {
  try {
    const saved = readLS(key);
    if (!saved) return defaultPapers;
    const parsed = JSON.parse(saved);
    if (Array.isArray(parsed) && parsed.length > 0) {
      // Migration: cached papers from before KBA (d5) was added. If a paper had
      // all legacy digital devices, attach d5 too — except for the offset
      // blacklist (self-adhesive, bookbinding cloth, oversize boards).
      const LEGACY_ALL = ['d1', 'd2', 'd3', 'd4'];
      const NO_OFFSET = /(samoa|wibalin|350g GC1|400g GC1|350g offset|450g triplex)/i;
      const migrated = (parsed as PaperType[]).map(p => {
        if (!p.deviceIds) return p;
        // Migrate legacy 'd3' (HP Indigo simplex, removed) → 'd2' (HP Indigo 120K).
        const remapped = p.deviceIds.map(id => id === 'd3' ? 'd2' : id);
        // Broaden legacy 'd1' (generic RICOH) to also include new mono Ricoh
        // presses 'd1b' (Pro 8200S) and 'd1c' (Pro 8300S) so users keep paper
        // compatibility when the catalog refresh lands.
        const broadened = remapped.includes('d1')
          ? [...remapped, 'd1b', 'd1c']
          : remapped;
        const deduped = Array.from(new Set(broadened));
        const set = new Set(deduped);
        const hasAllLegacy = LEGACY_ALL.every(id => set.has(id));
        if (hasAllLegacy && !set.has('d5') && !NO_OFFSET.test(p.name)) {
          return { ...p, deviceIds: [...deduped, 'd5'] };
        }
        return deduped.length === p.deviceIds.length && deduped.every((id, i) => id === p.deviceIds![i])
          ? p
          : { ...p, deviceIds: deduped };
      });
      return migrated;
    }
  } catch { /* ignore */ }
  return defaultPapers;
};

const loadJSON = <T,>(key: string, fallback: T): T => {
  const raw = readLS(key);
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed as T;
  } catch {
    return fallback;
  }
};

const loadCoverSettings = (key: string): CoverSettings => {
  const v = loadJSON<CoverSettings | null>(key, null);
  return v && typeof v === 'object' ? v : {};
};
const loadDevices = (key: string): PrintDevice[] => {
  const v = loadJSON<PrintDevice[] | null>(key, null);
  return Array.isArray(v) && v.length > 0 ? v : defaultDevices;
};
// Sheet sizes from real work orders replaced the built-in list on 2026-12-14; a saved list is moved
// over once (own sizes kept), marked by this flag next to it.
const PAPER_SIZES_MIGRATION = '__rnl-2026-12-14';
const loadPaperSizes = (key: string): PaperSize[] => {
  const v = loadJSON<PaperSize[] | null>(key, null);
  if (!Array.isArray(v) || v.length === 0) return defaultPaperSizes;
  if (readLS(key + PAPER_SIZES_MIGRATION)) return v;
  const moved = migratePaperSizes(v);
  writeLS(key + PAPER_SIZES_MIGRATION, '1');
  writeLS(key, JSON.stringify(moved));
  return moved;
};
const loadJobDefaults = (key: string): JobDefaults => {
  const v = loadJSON<Partial<JobDefaults> | null>(key, null);
  if (!v || typeof v !== 'object') return { ...DEFAULT_JOB_DEFAULTS };
  return { ...DEFAULT_JOB_DEFAULTS, ...v };
};

const Index = () => {
  const { t, lang, setLang } = useLanguage();
  const [theme, setTheme] = useState<Theme>(readTheme);
  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    saveTheme(next);
    setTheme(next);
  };
  const { profiles, activeProfile, setActiveProfile, createProfile, renameProfile, deleteProfile, scopedKey } = useProfile();

  // Keys are re-derived on each profile switch.
  const papersKey = scopedKey(PAPERS_BASE);
  const coverKey = scopedKey(COVER_SETTINGS_BASE);
  const devicesKey = scopedKey(DEVICES_BASE);
  const paperSizesKey = scopedKey(PAPER_SIZES_BASE);
  const jobDefaultsKey = scopedKey(JOB_DEFAULTS_BASE);

  const [pdfInfo, setPdfInfo] = useState<PdfInfo | null>(null);
  const [tab, setTab] = useState('imposition');
  const [inkOpened, setInkOpened] = useState(false);
  const [inkKey, setInkKey] = useState(0);
  const initialJobDefaults = useMemo(() => loadJobDefaults(jobDefaultsKey), [jobDefaultsKey]);
  const [bleed, setBleed] = useState(initialJobDefaults.bleed);
  const [binding, setBinding] = useState<BindingType>(initialJobDefaults.binding);
  const [papers, setPapers] = useState<PaperType[]>(() => loadPapers(papersKey));
  const [selectedPaperId, setSelectedPaperId] = useState<string>(
    () => papers[0]?.id ?? defaultPapers[0].id,
  );
  useEffect(() => {
    writeLS(papersKey, JSON.stringify(papers));
  }, [papers, papersKey]);
  // Repair a dangling selection when the papers list changes (edit/delete/reset).
  useEffect(() => {
    if (papers.length > 0 && !papers.some(p => p.id === selectedPaperId)) {
      setSelectedPaperId(papers[0].id);
    }
  }, [papers, selectedPaperId]);
  const [coverOn, setCoverEnabled] = useState(false);
  // Cut flat has no cover; the choice comes back with a bound job.
  const coverEnabled = coverOn && binding !== 'cut-flat';
  const [lamination, setLamination] = useState(initialJobDefaults.lamination);
  const [coverSettings, setCoverSettings] = useState<CoverSettings>(() => loadCoverSettings(coverKey));
  useEffect(() => {
    writeLS(coverKey, JSON.stringify(coverSettings));
  }, [coverSettings, coverKey]);
  /** Spine type lives in coverSettings so it persists per profile and reaches the calc. */
  const hardcoverSpine = coverSettings.hardcover?.spineType ?? DEFAULT_COVER_SETTINGS.hardcover.spineType;
  const setHardcoverSpine = (v: 'flat' | 'round') =>
    setCoverSettings(s => ({ ...s, hardcover: { ...s.hardcover, spineType: v } }));
  const [devices, setDevices] = useState<PrintDevice[]>(() => loadDevices(devicesKey));
  useEffect(() => {
    writeLS(devicesKey, JSON.stringify(devices));
  }, [devices, devicesKey]);
  const [selectedDeviceIds, setSelectedDeviceIds] = useState<string[]>(initialJobDefaults.selectedDeviceIds);
  const [deviceMode, setDeviceMode] = useState<DeviceMode>(initialJobDefaults.deviceMode);
  const [paperSizes, setPaperSizes] = useState<PaperSize[]>(() => loadPaperSizes(paperSizesKey));
  useEffect(() => {
    writeLS(paperSizesKey, JSON.stringify(paperSizes));
  }, [paperSizes, paperSizesKey]);
  // A size typed in for this job only (dk, 2026-12-30). While it is on, everything below is
  // calculated on it instead of the saved sizes; it is never written to them.
  const [trySize, setTrySize] = useState<SheetDims | null>(null);
  const trial = useMemo(
    () => (trySize ? trialSheets(trySize, devices.filter(d => selectedDeviceIds.includes(d.id)), paperSizes) : null),
    [trySize, devices, selectedDeviceIds, paperSizes],
  );
  const calcPapers = trial?.papers ?? paperSizes;
  const [cutMarks, setCutMarks] = useState(initialJobDefaults.cutMarks);

  // Persist job defaults (per profile) whenever any of them change.
  useEffect(() => {
    const jd: JobDefaults = { bleed, cutMarks, lamination, binding, selectedDeviceIds, deviceMode };
    writeLS(jobDefaultsKey, JSON.stringify(jd));
  }, [bleed, cutMarks, lamination, binding, selectedDeviceIds, deviceMode, jobDefaultsKey]);

  // Reload all per-profile state when the active profile changes.
  // Skip the initial mount (state was already seeded from the initial profile).
  const [profileMounted, setProfileMounted] = useState(false);
  useEffect(() => {
    if (!profileMounted) { setProfileMounted(true); return; }
    setPapers(loadPapers(papersKey));
    setCoverSettings(loadCoverSettings(coverKey));
    setDevices(loadDevices(devicesKey));
    setPaperSizes(loadPaperSizes(paperSizesKey));
    const jd = loadJobDefaults(jobDefaultsKey);
    setBleed(jd.bleed);
    setCutMarks(jd.cutMarks);
    setLamination(jd.lamination);
    setBinding(jd.binding);
    setSelectedDeviceIds(jd.selectedDeviceIds);
    setDeviceMode(jd.deviceMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProfile]);

  const [mixedOrientations, setMixedOrientations] = useState(false);
  const [runSize, setRunSize] = useState(500);
  const [mixedBlockResult, setMixedBlockResult] = useState<MixedImpositionResult | null>(null);
  const [singlesAlt, setSinglesAlt] = useState<SinglesAlternative | null>(null);
  // The PDF's bytes, kept only so the white-margin scan can render pages.
  const [pdfData, setPdfData] = useState<ArrayBuffer | null>(null);
  // Earned by a white-margin scan: how far outer productions may cross into
  // the press's non-printable margin. Null = normal margins.
  const [marginRelief, setMarginRelief] = useState<MarginRelief | null>(null);
  const [mixedCoverResult, setMixedCoverResult] = useState<MixedImpositionResult | null>(null);
  const [sigOverrideA, setSigOverrideA] = useState<number | null>(null);
  // The user's typed signature spread ("16, 16, 20"); empty = follow the plan.
  const [sigSizesOverride, setSigSizesOverride] = useState('');
  const [sigOverrideB, setSigOverrideB] = useState<number | null>(null);
  const [blockResults, setBlockResults] = useState<ImpositionResult[]>([]);
  const [advice, setAdvice] = useState<AdvisorResult | null>(null);
  // "Use this" (v2.2, ImpoZilla's Apply): an option from the advisor written
  // into the settings. The ordinary calculation runs under it — pinned to the
  // option's machine × sheet, with its gaps, margin and layout. `prev` is what
  // the settings were, so "Back to standard" restores them.
  type AppliedPacking = PackingChoice & { prev: { cutMarks: number; mixed: boolean } };
  const [packing, setPacking] = useState<AppliedPacking | null>(null);
  const [pendingChoice, setPendingChoice] = useState<PackingChoice | null>(null);
  const [recalcTick, setRecalcTick] = useState(0);
  const [allBlockResults, setAllBlockResults] = useState<ImpositionResult[]>([]);
  // What the best PAIRS layout gives, so a singles win can say what it beat.
  const bestPairsPages = useMemo(
    () => Math.max(0, ...allBlockResults.filter(r => !r.singles && !r.mixed).map(resultPages)),
    [allBlockResults],
  );
  // One white-margin scan of the book for every options list (results + paper-size check).
  const scanState = useWhiteMarginScan(pdfData, pdfInfo?.width ?? 0, pdfInfo?.height ?? 0, bleed);
  const [coverResults, setCoverResults] = useState<ImpositionResult[]>([]);
  const [blockSuggestions, setBlockSuggestions] = useState<OptimizationSuggestion[]>([]);
  const [coverSuggestions, setCoverSuggestions] = useState<OptimizationSuggestion[]>([]);
  const [singleCheckResults, setSingleCheckResults] = useState<SingleCheckResults | null>(null);
  const [lastCalcParams, setLastCalcParams] = useState<{ bleed: number; cutMarks: number; paperId: string; binding: BindingType; pdfWidth: number; pdfHeight: number; pdfPages: number; deviceIds: string[] } | null>(null);

  const realBlock = useMemo(() => {
    if (!pdfInfo) return null;
    return calcRealDimensions(pdfInfo, bleed, binding);
  }, [pdfInfo, bleed, binding]);

  const selectedPaper = papers.find(p => p.id === selectedPaperId);
  const safePaper = selectedPaper ?? papers[0] ?? defaultPapers[0];

  const realCover = useMemo(() => {
    if (!pdfInfo || !coverEnabled || !selectedPaper) return null;
    const rt = calcSpineThickness(pdfInfo.pages, selectedPaper.thickness);
    return calcCoverDimensions(pdfInfo, bleed, binding, rt, coverSettings);
  }, [pdfInfo, coverEnabled, selectedPaper, bleed, binding, coverSettings]);

  const canCalculate = pdfInfo && realBlock && selectedDeviceIds.length > 0;

  const showSignature = binding === 'perfect-sawing' || binding === 'hardcover';

  // Offset device + validation for the currently selected paper.
  const offsetDevice = useMemo(
    () => devices.find(d => selectedDeviceIds.includes(d.id) && d.kind === 'offset') ?? null,
    [devices, selectedDeviceIds],
  );
  // The sewing plan, resolved ONCE and shared: the panel shows it, the exported
  // report quotes it. The report used to re-derive the bare recommendation, so
  // it printed a split the user had already overruled on screen.
  const signaturePlan = useMemo(() => {
    if (!showSignature || !selectedPaper || !pdfInfo) return null;
    return planSignatures({
      pages: pdfInfo.pages,
      paperThickness: selectedPaper.thickness,
      maxThickness: offsetDevice?.maxSignatureThickness ?? 2,
      overridePagesA: sigOverrideA,
      overridePagesB: sigOverrideB,
      sizesOverride: sigSizesOverride,
      recommend: calcSignatureSplit,
    });
  }, [showSignature, selectedPaper, pdfInfo, offsetDevice, sigOverrideA, sigOverrideB, sigSizesOverride]);

  const offsetValidation = useMemo(() => {
    if (!offsetDevice) return { hardErrors: [], warnings: [] };
    // Validate every paper-size attached to the offset device that is also
    // compatible with the chosen paper type's deviceIds.
    const sizes = calcPapers.filter(ps => ps.deviceId === offsetDevice.id);
    const seen = new Set<string>();
    const hardErrors: string[] = [];
    const warnings: string[] = [];
    for (const ps of sizes) {
      const v = validateOffsetJob(offsetDevice, ps, selectedPaper);
      for (const m of v.hardErrors) if (!seen.has(m)) { seen.add(m); hardErrors.push(m); }
      for (const m of v.warnings) if (!seen.has(m)) { seen.add(m); warnings.push(m); }
    }
    return { hardErrors, warnings };
  }, [offsetDevice, calcPapers, selectedPaper]);

  // Power-of-two suggestion for the current best offset block result.
  const nextPow2Tip = useMemo(() => {
    const best = blockResults[0];
    // The tip reasons in pairs; a singles win is laid out differently.
    if (!best || best.singles || isFlatWork(binding) || best.device.kind !== 'offset' || !pdfInfo) return null;
    const dimsAt = (b: number) => calcRealDimensions(pdfInfo, b, binding);
    return suggestNextPow2(best.device, best.paper, dimsAt, bleed, cutMarks, best.totalPagesPerSheet);
  }, [blockResults, pdfInfo, binding, bleed, cutMarks]);

  // ── Imposinator Easy (v3.0) ─────────────────────────────────────────────
  // Settings block open/closed, remembered per browser.
  const [settingsOpen, setSettingsOpenState] = useState<boolean>(() => readLS('easy-settings-open') === '1');
  const setSettingsOpen = (o: boolean) => { setSettingsOpenState(o); writeLS('easy-settings-open', o ? '1' : '0'); };
  const settingsSummary = `${t('settingsSummaryBleed')} ${bleed} · ${t('settingsSummaryMarks')} ${cutMarks} · ${selectedDeviceIds.length} ${t('settingsSummaryMachines')} · ${t('settingsSummaryRun')} ${runSize}`;

  // No button means no "tick the machines, then press Calculate" moment: a
  // profile that has never chosen machines starts with all of them, once.
  useEffect(() => {
    if (selectedDeviceIds.length === 0 && devices.length > 0 && readLS('easy-machines-init') !== '1') {
      setSelectedDeviceIds(devices.map(d => d.id));
    }
    writeLS('easy-machines-init', '1');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Saved & recent jobs (v3.0) ──
  const [jobs, setJobs] = useState<SavedJob[]>(() => readJobs());
  const jobSnapshot = () => pdfInfo ? {
    pdf: { width: pdfInfo.width, height: pdfInfo.height, pages: pdfInfo.pages, fileName: pdfInfo.fileName },
    binding, paperId: selectedPaperId, bleed, cutMarks, deviceIds: selectedDeviceIds, deviceMode,
    runSize, coverEnabled, lamination, mixed: mixedOrientations,
  } : null;
  // Every job you work on is remembered, a moment after the last change.
  useEffect(() => {
    const snap = jobSnapshot();
    if (!snap) return;
    const id = setTimeout(() => setJobs(rememberRecent(snap)), 800);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfInfo, binding, selectedPaperId, bleed, cutMarks, selectedDeviceIds, deviceMode, runSize, coverEnabled, lamination, mixedOrientations]);
  const loadJob = (j: SavedJob) => {
    setTrySize(null);
    setPdfData(null);
    setPdfInfo({ width: j.pdf.width, height: j.pdf.height, pages: j.pdf.pages, fileName: j.pdf.fileName });
    setBinding(j.binding);
    if (papers.some(p => p.id === j.paperId)) setSelectedPaperId(j.paperId);
    setCutMarks(j.cutMarks);
    setSelectedDeviceIds(j.deviceIds.filter(id => devices.some(d => d.id === id)));
    setDeviceMode(j.deviceMode);
    setRunSize(j.runSize);
    setCoverEnabled(j.coverEnabled);
    setLamination(j.lamination);
    setMixedOrientations(j.mixed);
    // Bleed last: the PDF-box effect clears its note for a job with no file.
    setTimeout(() => setBleed(j.bleed), 0);
    toast.info(fillVars(t('jobsLoaded'), { name: j.name }));
  };

  // "New job" (dk, 2026-12-07): the PDF and every result go, the settings
  // (machines, paper, bleed, run…) stay for the next file.
  const newJob = () => {
    setTrySize(null);
    setPdfInfo(null);
    setPdfData(null);
    setMarginRelief(null);
    setPacking(null);
    setPendingChoice(null);
    setBlockResults([]);
    setAllBlockResults([]);
    setStripSheets([]);
    setCoverResults([]);
    setMixedBlockResult(null);
    setMixedCoverResult(null);
    setAdvice(null);
    setBlockSuggestions([]);
    setCoverSuggestions([]);
    setSingleCheckResults(null);
    setSinglesAlt(null);
    setLastCalcParams(null);
    setSigOverrideA(null);
    setSigOverrideB(null);
    setSigSizesOverride('');
  };

  // Sheet-table row → that machine × sheet goes on the proof (v4.0).
  const pickSheetFromTable = (deviceId: string, paperId: string) => {
    const r = stripSheets.find(x => x.device.id === deviceId && x.paper.id === paperId);
    if (r) pickSheet(r);
  };
  const pickSheet = (r: ImpositionResult) => {
    applyChoice({
      deviceId: r.device.id, paperId: r.paper.id, cutMarks: packing ? packing.prev.cutMarks : cutMarks, singles: !!r.singles, mixed: !!r.mixed,
      expectPages: resultPages(r), cls: 0, need: { side: 0, headFoot: 0 }, trimGap: { short: 2 * bleed, long: 2 * bleed },
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // How clicks are counted: per separation per side (CMYK 4, EPM 3, K 1).
  const [inkMode, setInkMode] = useState<InkMode>(() => {
    try { const v = localStorage.getItem('proof-ink-mode'); return v === 'epm' || v === 'k' ? v : 'cmyk'; } catch { return 'cmyk'; }
  });
  const setInkModePersist = (m: InkMode) => {
    setInkMode(m);
    try { localStorage.setItem('proof-ink-mode', m); } catch { /* storage blocked */ }
  };
  // Imposinator Proof (v4.0): one result per machine × sheet for the strip.
  const [stripSheets, setStripSheets] = useState<ImpositionResult[]>([]);
  // The options list is folded behind the answer card; its button opens it.
  const [optionsOpen, setOptionsOpen] = useState(false);
  const showOptions = () => {
    setOptionsOpen(true);
    setTimeout(() => document.querySelector('[data-testid=packing-advisor]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  // Bleed read from the PDF: a TrimBox inside a bigger MediaBox is the bleed.
  // Only set when the file states it plainly (symmetric, 0.5–10 mm).
  const [bleedFromPdf, setBleedFromPdf] = useState<number | null>(null);
  useEffect(() => {
    if (!pdfInfo || pdfInfo.boxSource !== 'TrimBox' || !pdfInfo.mediaBox) { setBleedFromPdf(null); return; }
    const bx = (pdfInfo.mediaBox.width - pdfInfo.width) / 2;
    const by = (pdfInfo.mediaBox.height - pdfInfo.height) / 2;
    const b = Math.round(Math.min(bx, by) * 2) / 2;
    if (b >= 0.5 && b <= 10 && Math.abs(bx - by) < 0.6) { setBleedFromPdf(b); setBleed(b); }
    else setBleedFromPdf(null);
  }, [pdfInfo]);

  // ── "Use this" (v2.2) ──────────────────────────────────────────────────
  // Production size under an applied option: singles lay a perfect-bound book
  // out page by page. Null = the binding's own production (realBlock).
  const singlesBlock = useMemo(
    () => (pdfInfo ? calcRealDimensions(pdfInfo, bleed, 'free-bind') : null),
    [pdfInfo, bleed],
  );
  // The best result decides how the block is drawn, checked and reported:
  // perfect binding may come out as singles (v2.4) or be pinned to them.
  const bestIsSingles = !!blockResults[0]?.singles;
  // Mixed orientation is the best for this run by itself (v4.31): it is the answer, not an option.
  const bestMixed = !packing && stripSheets[0]?.mixed ? stripSheets[0] : null;
  const shownMixed = bestMixed?.mixed ?? (packing?.mixed ? mixedBlockResult : null);
  const mixedIsSingles = bestMixed ? !!bestMixed.singles : !!packing?.mixed && !!packing.singles;
  // The best imposition, for the colour tab's coverage on the sheet (dk,
  // 2026-12-07): the applied mixed layout when there is one, else the best block.
  const coverageImposition: CoverageImposition | null = (() => {
    if (!pdfInfo) return null;
    // What the Indigo itself gets on 750 x 530, for the HP row.
    const onHp = allBlockResults.filter(r => isHpMaxSheet(r.paper.width, r.paper.height)).map(resultPages);
    const base = { binding, pageW: pdfInfo.width, pageH: pdfInfo.height, ...(onHp.length ? { hpPages: Math.max(...onHp) } : {}) };
    if (shownMixed) {
      const m = shownMixed;
      return { ...base, deviceName: m.device.name, sheetName: m.paper.name, sheetW: m.paper.width, sheetH: m.paper.height,
        pages: m.totalPagesPerSheet * (mixedIsSingles ? 1 : pagesPerProduction(binding)),
        ppp: mixedIsSingles ? 1 : pagesPerProduction(binding), offset: m.device.kind === 'offset' };
    }
    const r = blockResults[0];
    return r ? { ...base, deviceName: r.device.name, sheetName: r.paper.name, sheetW: r.paper.width, sheetH: r.paper.height, pages: resultPages(r),
      ppp: r.pagesPerProduction ?? 1, offset: r.device.kind === 'offset' } : null;
  })();
  const coverageJob = useMemo(() => ({ bleed, cutMarks, runSize, deviceMode }), [bleed, cutMarks, runSize, deviceMode]);
  // The chosen layout goes to the colour check with its PDF (dk, 2026-12-30): the colour tab here, or
  // Colorzilla when Tools-Shtek shows the two as separate tools.
  const [handoff, setHandoff] = useState<ColourHandoff | null>(null);
  const takeHandoff = useCallback((h: ColourHandoff) => { setHandoff(h); setInkOpened(true); setTab('ink-coverage'); }, []);
  useEffect(() => listenForHandoff(takeHandoff), [takeHandoff]);
  const colourTo = colourTarget();
  const checkColours = () => {
    if (!pdfData) return;
    const h: ColourHandoff = {
      fileName: pdfInfo?.fileName || 'PDF.pdf', bytes: pdfData, binding, job: coverageJob, imposition: coverageImposition,
      paperId: selectedPaperId, sets: { a: sigOverrideA, b: sigOverrideB, sizes: sigSizesOverride },
    };
    if (colourTo === 'colorzilla') sendToColorzilla(h); else { takeHandoff(h); window.scrollTo({ top: 0 }); }
  };
  const layoutBlock = (packing?.singles || bestIsSingles) ? singlesBlock : null;
  // A mixed option with less bleed draws its productions at that bleed.
  const mixedBlockDims = packing?.mixed && packing.mixedBleed !== undefined && pdfInfo
    ? calcRealDimensions(pdfInfo, packing.mixedBleed, packing.singles ? 'free-bind' : binding)
    : null;

  const mmTxt = (x: number) => `${Math.round(x * 10) / 10} mm`;
  const machineSheet = (c: PackingChoice) => {
    const d = devices.find(x => x.id === c.deviceId);
    const p = calcPapers.find(x => x.id === c.paperId);
    return `${d?.name ?? c.deviceId} / ${p?.name ?? c.paperId}`;
  };
  const describeChoice = (c: PackingChoice): string => {
    const parts = [machineSheet(c)];
    if (c.gaps) {
      if (c.trimGap.short !== 2 * bleed) parts.push(`${t('packAcross')} ${mmTxt(c.trimGap.short)}`);
      if (c.trimGap.long !== 2 * bleed) parts.push(`${t('packDown')} ${mmTxt(c.trimGap.long)}`);
    }
    if (c.relief) parts.push(`${t('applyMargin').toLowerCase()} ${mmTxt(Math.max(c.relief.short, c.relief.long))}`);
    if (c.singles) parts.push(t('applySingles'));
    if (c.mixed) parts.push(t('packMixed'));
    if (c.mixedBleed !== undefined) parts.push(fillVars(t('proofBleed'), { mm: c.mixedBleed }));
    parts.push(`${t('applyCutMarks').toLowerCase()} ${mmTxt(c.cutMarks)}`);
    return parts.join(', ');
  };
  const packingSummary = packing ? describeChoice(packing) : null;

  /** What "Apply" will change, as rows of [setting, now, after] — ImpoZilla shows
   *  the value before it lands in the field; dk asked for the same. */
  const choiceDiff = (c: PackingChoice): [string, string, string][] => {
    const rows: [string, string, string][] = [[t('applyMachine'), packing ? machineSheet(packing) : t('applyAllSelected'), machineSheet(c)]];
    if (c.cutMarks !== cutMarks) rows.push([t('applyCutMarks'), mmTxt(cutMarks), mmTxt(c.cutMarks)]);
    if (c.trimGap.short !== 2 * bleed && !c.mixed) rows.push([t('applyGapAcross'), mmTxt(2 * bleed), mmTxt(c.trimGap.short)]);
    if (c.trimGap.long !== 2 * bleed && !c.mixed) rows.push([t('applyGapDown'), mmTxt(2 * bleed), mmTxt(c.trimGap.long)]);
    if (c.relief) rows.push([t('applyMargin'), '—', fillVars(t('applyMarginVal'), { short: Math.round(c.relief.short * 10) / 10, long: Math.round(c.relief.long * 10) / 10 })]);
    if (c.singles) rows.push([t('applyLayout'), t('applyPairs'), t('applySingles')]);
    if (c.mixed !== mixedOrientations) rows.push([t('applyMixed'), t(mixedOrientations ? 'applyOn' : 'applyOff'), t(c.mixed ? 'applyOn' : 'applyOff')]);
    if (c.need.side > 0 || c.need.headFoot > 0) {
      const need = [c.need.side > 0 ? `${mmTxt(c.need.side)} ${t('packAcross')}` : '', c.need.headFoot > 0 ? `${mmTxt(c.need.headFoot)} ${t('packDown')}` : ''].filter(Boolean).join(', ');
      rows.push([t('applyNeeds'), '', need]);
    }
    return rows;
  };

  const applyChoice = (c: PackingChoice) => {
    const prev = packing?.prev ?? { cutMarks, mixed: mixedOrientations };
    setPacking({ ...c, prev });
    setCutMarks(c.cutMarks);
    setMixedOrientations(c.mixed || prev.mixed);
    setMarginRelief(null);
    setPendingChoice(null);
    setRecalcTick(x => x + 1);
  };
  const undoPacking = () => {
    if (!packing) return;
    setCutMarks(packing.prev.cutMarks);
    setMixedOrientations(packing.prev.mixed);
    setPacking(null);
    setRecalcTick(x => x + 1);
  };
  // A picked sheet belongs to the list it was picked from, so it goes when the list changes.
  const changeTrySize = (s: SheetDims | null) => {
    undoPacking();
    setTrySize(s);
  };
  // The typed size is for this job: another file starts from the machines' own sizes.
  const jobFile = pdfInfo?.fileName;
  useEffect(() => { setTrySize(null); }, [jobFile]);
  // Recalculate once the applied settings have landed in state.
  useEffect(() => {
    if (recalcTick > 0) calculate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recalcTick]);
  // The gaps are bleed-relative and the pin is file-specific: an option does
  // not survive a new file, bleed, binding or print mode.
  useEffect(() => {
    setPacking(p => {
      if (p) toast.info(t('packingStale'));
      return null;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfInfo, bleed, binding, deviceMode]);

  const resultsStale = !!lastCalcParams && (
    lastCalcParams.bleed !== bleed || lastCalcParams.cutMarks !== cutMarks || lastCalcParams.paperId !== selectedPaperId ||
    lastCalcParams.binding !== binding || !pdfInfo || lastCalcParams.pdfWidth !== pdfInfo.width ||
    lastCalcParams.pdfHeight !== pdfInfo.height || lastCalcParams.pdfPages !== pdfInfo.pages ||
    JSON.stringify(lastCalcParams.deviceIds) !== JSON.stringify([...selectedDeviceIds].sort()));
  const jobStatus: 'none' | 'current' | 'stale' =
    !lastCalcParams || (blockResults.length === 0 && coverResults.length === 0) ? 'none' : resultsStale ? 'stale' : 'current';

  const calculate = () => {
    if (!pdfInfo || !realBlock) return;
    const allSelectedDev = devices
      .filter(d => selectedDeviceIds.includes(d.id))
      .map(d => applyDeviceMode(d, deviceMode));
    // An applied packing option pins the BLOCK to its machine × sheet; covers
    // are imposed on their own and keep the whole selection.
    const pin = packing;
    const selectedDev = allSelectedDev;
    const ppp = pagesPerProduction(binding);
    // Perfect binding: pairs AND single pages on every sheet, whichever gives
    // more pages wins (dk, 2026-10-02). An applied option decides for itself.
    const layouts: { dims: { wr: number; hr: number }; singles: boolean; ppp: number }[] = pin
      ? [{ dims: pin.singles ? singlesBlock! : realBlock, singles: !!pin.singles, ppp: pin.singles ? 1 : ppp }]
      : binding === 'perfect' && singlesBlock
        ? [{ dims: realBlock, singles: false, ppp }, { dims: singlesBlock, singles: true, ppp: 1 }]
        : [{ dims: realBlock, singles: false, ppp }];
    const blockDims = layouts[0].dims;
    // A mixed option may ask for less bleed than the job has (the file is cropped to it).
    const mixedDims = pin?.mixed && pin.mixedBleed !== undefined
      ? calcRealDimensions(pdfInfo, pin.mixedBleed, pin.singles ? 'free-bind' : binding)
      : blockDims;
    const allBlock: ImpositionResult[] = [];
    const allCoverResults: ImpositionResult[] = [];
    const pinnedSheet = (dev: { id: string }, paper: { id: string }) => !pin || (dev.id === pin.deviceId && paper.id === pin.paperId);
    for (const dev of selectedDev) {
      const devPapers = calcPapers.filter(p => p.deviceId === dev.id);
      for (const paper of devPapers) {
        if (pinnedSheet(dev, paper)) {
          for (const lay of layouts) {
            for (const r of calcImposition(lay.dims.wr, lay.dims.hr, dev, paper, cutMarks,
              pin ? pin.relief : marginRelief ?? undefined, pin?.gaps, isFlatWork(binding))) {
              allBlock.push({ ...r, pagesPerProduction: lay.ppp, ...(lay.singles ? { singles: true } : {}) });
            }
          }
        }
        if (coverEnabled && realCover) {
          allCoverResults.push(...calcImposition(realCover.wr + 2 * lamination, realCover.hr + 2 * lamination, dev, paper, cutMarks, marginRelief ?? undefined, undefined, true));
        }
      }
    }
    // Best = cheapest for this run (fewest sheets → least waste), the same rule
    // as the compare table — not "most pages per sheet", which always picks B1.
    const sortedBlock = rankForRun(getBestResults(allBlock), pdfInfo.pages, runSize, deviceMode === 'duplex' ? 2 : 1, binding);
    // The strip and the sheet table show every sheet at the STANDARD settings,
    // also while one is pinned — otherwise picking a sheet would empty the strip.
    const everySheet: ImpositionResult[] = [];
    const stdLayouts = binding === 'perfect' && singlesBlock
      ? [{ dims: realBlock, singles: false, ppp }, { dims: singlesBlock, singles: true, ppp: 1 }]
      : [{ dims: realBlock, singles: false, ppp }];
    const stdCut = pin ? pin.prev.cutMarks : cutMarks;
    for (const dev of selectedDev) {
      for (const paper of calcPapers.filter(p => p.deviceId === dev.id)) {
        for (const lay of stdLayouts) {
          for (const r of calcImposition(lay.dims.wr, lay.dims.hr, dev, paper, stdCut, marginRelief ?? undefined, undefined, isFlatWork(binding))) {
            everySheet.push({ ...r, pagesPerProduction: lay.ppp, ...(lay.singles ? { singles: true } : {}) });
          }
          everySheet.push(...mixedCandidate(lay.dims.wr, lay.dims.hr, dev, paper, stdCut, lay.ppp, lay.singles));
        }
      }
    }
    const sides = deviceMode === 'duplex' ? 2 : 1;
    const perSheetBest = new Map<string, ImpositionResult>();
    const ranked = rankForRun(getBestResults(everySheet), pdfInfo.pages, runSize, sides, binding);
    for (const r of ranked) {
      const k = `${r.device.id}|${r.paper.id}`;
      if (!perSheetBest.has(k)) perSheetBest.set(k, r);
    }
    // When the best is mixed, the best without mixing stays on offer too.
    const shown = new Set(perSheetBest.values());
    const plain = ranked[0]?.mixed ? ranked.find(r => !r.mixed) : undefined;
    if (plain) shown.add(plain);
    setStripSheets(ranked.filter(r => shown.has(r)));
    setAllBlockResults(everySheet);
    // The singles check now lives in the "every option" list (v2.2).
    setSinglesAlt(null);
    const sortedCover = getBestResults(allCoverResults);
    setBlockResults(sortedBlock);
    setCoverResults(sortedCover);
    // Every packing option on the same devices and sheets (book block only —
    // covers bleed almost always, so trim to trim is not offered for them).
    // Always from the standard settings, so the list stays the same while an
    // option is in use and another can be picked.
    setAdvice(adviseImposition({ pdf: pdfInfo, bleed, cutMarks: pin ? pin.prev.cutMarks : cutMarks, binding, devices: selectedDev, papers: calcPapers }));
    setLastCalcParams({ bleed, cutMarks, paperId: selectedPaperId, binding, pdfWidth: pdfInfo.width, pdfHeight: pdfInfo.height, pdfPages: pdfInfo.pages, deviceIds: [...selectedDeviceIds].sort() });

    // Mixed orientation calculation
    if (mixedOrientations) {
      let bestMixedBlock: MixedImpositionResult | null = null;
      let bestMixedCover: MixedImpositionResult | null = null;
      for (const dev of selectedDev) {
        const devPapers = calcPapers.filter(p => p.deviceId === dev.id);
        for (const paper of devPapers) {
          const mb = pinnedSheet(dev, paper) ? calcMixedImposition(mixedDims.wr, mixedDims.hr, dev, paper, cutMarks, isFlatWork(binding)) : null;
          if (mb && (!bestMixedBlock || mb.totalPagesPerSheet > bestMixedBlock.totalPagesPerSheet || (mb.totalPagesPerSheet === bestMixedBlock.totalPagesPerSheet && mb.waste < bestMixedBlock.waste))) {
            bestMixedBlock = mb;
          }
          if (coverEnabled && realCover) {
            const cwr = realCover.wr + 2 * lamination;
            const chr = realCover.hr + 2 * lamination;
            const mc = calcMixedImposition(cwr, chr, dev, paper, cutMarks, true);
            if (mc && (!bestMixedCover || mc.totalPagesPerSheet > bestMixedCover.totalPagesPerSheet || (mc.totalPagesPerSheet === bestMixedCover.totalPagesPerSheet && mc.waste < bestMixedCover.waste))) {
              bestMixedCover = mc;
            }
          }
        }
      }
      setMixedBlockResult(bestMixedBlock);
      setMixedCoverResult(bestMixedCover);
    } else {
      setMixedBlockResult(null);
      setMixedCoverResult(null);
    }

    // Optimization suggestions for block
    // Block tips (smaller bleed / cut marks) are part of the "every option"
    // list now; the cover keeps its own.
    setBlockSuggestions([]);

    // Optimization suggestions for cover
    if (coverEnabled && selectedPaper && sortedCover.length > 0) {
      const coverCalcDims = (b: number) => {
        const rt = calcSpineThickness(pdfInfo.pages, selectedPaper.thickness);
        const dims = calcCoverDimensions(pdfInfo, b, binding, rt, coverSettings);
        return { wr: dims.wr + 2 * lamination, hr: dims.hr + 2 * lamination };
      };
      setCoverSuggestions(calcOptimizationSuggestions(
        pdfInfo, bleed, cutMarks, binding, selectedDev, calcPapers, sortedCover[0], coverCalcDims, true
      ));
    } else {
      setCoverSuggestions([]);
    }
  };

  // No Calculate button (v3.0): the result follows every input, a beat after
  // the last change. The explicit run is still the one place results are made.
  useEffect(() => {
    if (!pdfInfo || !realBlock) return;
    const id = setTimeout(() => calculate(), 120);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfInfo, realBlock, realCover, bleed, binding, selectedPaperId, papers, devices, selectedDeviceIds,
      deviceMode, calcPapers, cutMarks, mixedOrientations, marginRelief, packing, coverEnabled, lamination, coverSettings, runSize]);


  // Profile UI dialog state (for rename).
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState('');

  const handleCreateProfile = () => {
    const name = window.prompt(t('newProfilePrompt'));
    if (!name) return;
    const ok = createProfile(name);
    if (!ok) window.alert(t('profileExists'));
  };
  const handleRenameProfile = () => {
    setRenameValue(activeProfile);
    setRenameOpen(true);
  };
  const handleDeleteProfile = () => {
    if (profiles.length <= 1) {
      window.alert(t('cannotDeleteLastProfile'));
      return;
    }
    if (window.confirm(t('deleteProfileConfirm'))) {
      deleteProfile(activeProfile);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="container max-w-7xl py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <img src={imposinatorLogo} alt="Tabakomath" className="h-10 w-auto" />
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-bold tracking-tight">BiroGraf <span className="text-primary">Tabakomath</span></h1>
                  <span
                    className="rounded-full border border-border bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                    title={`${t('appVersion')} · ${t('builtOn')} ${BUILD_STAMP}`}
                  >
                    v{APP_VERSION}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground italic">{t('tagline')}</p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              {/* Profile switcher */}
              <div className="flex items-center gap-1">
                <User className="h-4 w-4 text-muted-foreground" />
                <Select value={activeProfile} onValueChange={setActiveProfile}>
                  <SelectTrigger className="h-9 w-[140px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {profiles.map(p => (
                      <SelectItem key={p} value={p} className="text-xs">{p}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="h-9 px-2" aria-label={t('profile')}>
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={handleCreateProfile}>
                      <Plus className="mr-2 h-4 w-4" />{t('newProfile')}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={handleRenameProfile}>
                      <Pencil className="mr-2 h-4 w-4" />{t('renameProfile')}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={handleDeleteProfile}
                      disabled={profiles.length <= 1}
                      className="text-destructive focus:text-destructive"
                    >
                      <Trash2 className="mr-2 h-4 w-4" />{t('deleteProfile')}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <div className="flex items-center gap-1 rounded-full border bg-background px-1 py-1">
                <Globe className="h-3.5 w-3.5 text-muted-foreground ml-1.5" />
                <Button
                  size="sm"
                  variant={lang === 'en' ? 'default' : 'ghost'}
                  className="h-7 px-2.5 text-xs rounded-full"
                  onClick={() => setLang('en')}
                >
                  EN
                </Button>
                <Button
                  size="sm"
                  variant={lang === 'sr' ? 'default' : 'ghost'}
                  className="h-7 px-2.5 text-xs rounded-full"
                  onClick={() => setLang('sr')}
                >
                  SR
                </Button>
              </div>
              <DeviceSelector
                part="manage"
                devices={devices}
                onDevicesChange={setDevices}
                selectedIds={selectedDeviceIds}
                onSelectedChange={setSelectedDeviceIds}
                paperSizes={paperSizes}
                onPaperSizesChange={setPaperSizes}
              />
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 h-9"
                onClick={toggleTheme}
                title={theme === 'dark' ? t('themeToLight') : t('themeToDark')}
                data-testid="theme-toggle"
              >
                <span aria-hidden>{theme === 'dark' ? '☀' : '🌙'}</span>
                {theme === 'dark' ? t('themeLight') : t('themeDark')}
              </Button>
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-2 h-9">
                    <Info className="h-4 w-4" />
                    {t('howToUse')}
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-lg">
                  <DialogHeader>
                    <DialogTitle>{t('howToUseTitle')}</DialogTitle>
                  </DialogHeader>
                  <div className="text-sm text-muted-foreground whitespace-pre-line leading-relaxed">
                    {t('howToUseBody')}
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </div>
      </header>

      {/* Rename profile dialog */}
      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('renameProfile')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Label htmlFor="rename-profile" className="text-sm">{t('renameProfilePrompt')}</Label>
            <input
              id="rename-profile"
              className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              autoFocus
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setRenameOpen(false)}>Cancel</Button>
              <Button
                size="sm"
                onClick={() => {
                  const ok = renameProfile(activeProfile, renameValue);
                  if (!ok) {
                    window.alert(t('profileExists'));
                    return;
                  }
                  setRenameOpen(false);
                }}
              >OK</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <main className="container max-w-7xl py-6">
        <Tabs value={tab} onValueChange={v => { setTab(v); if (v === 'ink-coverage') setInkOpened(true); }} className="space-y-6">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="imposition" className="gap-2">
              <Calculator className="h-4 w-4" />
              {t('tabImposition')}
            </TabsTrigger>
            <TabsTrigger value="ink-coverage" className="gap-2">
              <Droplets className="h-4 w-4" />
              {t('colorWhisperer')}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="imposition" className="space-y-6">
        <JobBar
          fileName={pdfInfo?.fileName}
          trim={pdfInfo ? { w: pdfInfo.width, h: pdfInfo.height } : undefined}
          pages={pdfInfo?.pages}
          bindingLabel={t(BINDING_LABEL_KEYS[binding])}
          paperName={selectedPaper?.name}
          spine={pdfInfo && selectedPaper && binding !== 'cut-flat' ? calcSpineThickness(pdfInfo.pages, selectedPaper.thickness) : undefined}
          bleed={bleed}
          cutMarks={cutMarks}
          status={jobStatus}
          packing={packingSummary}
          canCalculate={!!canCalculate}
          onCalculate={calculate}
          onNewJob={newJob}
        />

        {/* Imposinator Easy (v3.0): the job on the left, the answer on the right.
            No Calculate button — results follow every change. */}
        <div className="grid gap-6 lg:grid-cols-[minmax(340px,420px)_minmax(0,1fr)] items-start">
          <aside className="space-y-5 lg:sticky lg:top-14 lg:max-h-[calc(100vh-4.5rem)] lg:overflow-y-auto lg:pr-2">
            <JobsPicker
              jobs={jobs}
              canSave={!!pdfInfo}
              defaultName={(pdfInfo?.fileName ?? '').replace(/\.pdf$/i, '')}
              onLoad={loadJob}
              onSave={name => { const snap = jobSnapshot(); if (snap) setJobs(saveJob(snap, name)); }}
              onDelete={id => setJobs(deleteJob(id))}
              onClear={pinned => setJobs(clearJobs(pinned))}
            />
            <section className="space-y-2">
              {!pdfInfo && <SectionLabel title={t('bookPdf')} />}
              <PdfImport pdfInfo={pdfInfo} onChange={setPdfInfo} onData={d => { setPdfData(d); setMarginRelief(null); }} />
              {bleedFromPdf !== null && (
                <div className="text-xs text-muted-foreground" data-testid="bleed-from-pdf">
                  {fillVars(t('bleedFromPdf'), { b: bleedFromPdf })}
                </div>
              )}
            </section>

            {pdfInfo && (
              <>
                <section className="space-y-2">
                  <SectionLabel title={t('bindingType')} />
                  <BindingSelector value={binding} onChange={setBinding} />
              {realBlock && (
                <div className="rounded-lg bg-muted/50 p-3 font-mono text-sm">
                  <span className="text-muted-foreground">{t('realBlock')} </span>
                  <span className="font-semibold">{realBlock.wr.toFixed(1)} × {realBlock.hr.toFixed(1)} mm</span>
                </div>
              )}
                </section>

                <section className="space-y-2">
                  <SectionLabel title={t('bookBlockPaper')} />
                  <PaperCatalogNotice
                papers={papers}
                shop={defaultPapers}
                onPapersChange={setPapers}
                storageKey={scopedKey(PAPER_CATALOG_BASE)}
              />
              <PaperSelector
                papers={papers}
                onPapersChange={setPapers}
                selectedPaperId={selectedPaperId}
                onSelectedPaperChange={setSelectedPaperId}
                devices={devices}
                selectedDeviceIds={selectedDeviceIds}
                onResetPapers={() => setPapers(defaultPapers)}
              />
                </section>

                {showSignature && selectedPaper && pdfInfo && (
              <section className="space-y-3">
                <SectionLabel title={t('signatureSets')} />
                <SignatureSection
                  pages={pdfInfo.pages}
                  paperThickness={selectedPaper.thickness}
                  overridePagesA={sigOverrideA}
                  overridePagesB={sigOverrideB}
                  onOverrideA={setSigOverrideA}
                  onOverrideB={setSigOverrideB}
                  maxThickness={offsetDevice?.maxSignatureThickness ?? 2}
                  sizesOverride={sigSizesOverride}
                  onSizesOverride={setSigSizesOverride}
                />
              </section>
            )}

                {binding !== 'cut-flat' && (
                <section className="space-y-2">
                  <SectionLabel title={t('coverCalculation')} />
                  <CoverSection
                enabled={coverEnabled}
                onEnabledChange={setCoverEnabled}
                lamination={lamination}
                onLaminationChange={setLamination}
                binding={binding}
                settings={coverSettings}
                onSettingsChange={setCoverSettings}
                pdfWidth={pdfInfo?.width}
              />
              {realCover && (
                <div className="rounded-lg bg-muted/50 p-3 font-mono text-sm space-y-1">
                  <div>
                    <span className="text-muted-foreground">{t('realCover')} </span>
                    <span className="font-semibold">{realCover.wr.toFixed(1)} × {realCover.hr.toFixed(1)} mm</span>
                    {selectedPaper && (() => {
                      const Rt = calcSpineThickness(pdfInfo.pages, selectedPaper.thickness);
                      let effective = Rt;
                      let breakdown = '';
                      if (binding === 'perfect') {
                        const extra = coverSettings.perfect?.spineExtra ?? DEFAULT_COVER_SETTINGS.perfect.spineExtra;
                        effective = Rt + extra;
                        if (extra !== 0) breakdown = `Rt ${Rt.toFixed(1)} + ${extra}`;
                      } else if (binding === 'perfect-sawing') {
                        const mult = coverSettings.perfectSawing?.spineMultiplier ?? DEFAULT_COVER_SETTINGS.perfectSawing.spineMultiplier;
                        const extra = coverSettings.perfectSawing?.spineExtra ?? DEFAULT_COVER_SETTINGS.perfectSawing.spineExtra;
                        effective = mult * Rt + extra;
                        if (mult !== 1 || extra !== 0) {
                          breakdown = `Rt ${Rt.toFixed(1)}${mult !== 1 ? ` × ${mult}` : ''}${extra !== 0 ? ` + ${extra}` : ''}`;
                        }
                      } else if (binding === 'hardcover') {
                        const mult = coverSettings.hardcover?.spineMultiplier ?? DEFAULT_COVER_SETTINGS.hardcover.spineMultiplier;
                        const allowance = hardcoverSpineAllowance(coverSettings);
                        effective = mult * Rt + allowance;
                        if (mult !== 1 || allowance !== 0) {
                          breakdown = `Rt ${Rt.toFixed(1)}${mult !== 1 ? ` × ${mult}` : ''}${allowance !== 0 ? ` + ${allowance}` : ''}`;
                        }
                      }
                      return (
                        <>
                          <span className="text-muted-foreground ml-4">{t('spine')} </span>
                          <span className="font-semibold">{effective.toFixed(1)} mm</span>
                          {breakdown && (
                            <span className="text-muted-foreground ml-2">({breakdown})</span>
                          )}
                        </>
                      );
                    })()}
                  </div>
                  {binding === 'spiral' && selectedPaper && (
                    <div>
                      <span className="text-muted-foreground">{t('spiralDiameter')} </span>
                      <span className="font-semibold">
                        {calcRecommendedSpiralDiameter(
                          calcSpineThickness(pdfInfo.pages, selectedPaper.thickness),
                          coverSettings
                        ).toFixed(1)} mm
                      </span>
                    </div>
                  )}
                  {lamination > 0 && (
                    <div>
                      <span className="text-muted-foreground">{t('withLamination')} </span>
                      <span className="font-semibold">{(realCover.wr + 2 * lamination).toFixed(1)} × {(realCover.hr + 2 * lamination).toFixed(1)} mm</span>
                    </div>
                  )}
                  {selectedPaper && (
                    <div className="mt-2 rounded-md border-2 border-warning/50 bg-warning/10 p-2 text-xs space-y-0.5">
                      <div className="font-sans font-semibold text-warning ">
                        {t('spineCalculatedFor')}
                      </div>
                      <div>
                        <span className="text-muted-foreground">{t('paperLabel')}: </span>
                        <span className="font-semibold">{selectedPaper.name}{selectedPaper.weight ? ` · ${selectedPaper.weight} gsm` : ''} · {selectedPaper.thickness} mm</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">{t('bindingLabel')}: </span>
                        <span className="font-semibold">{t(
                          binding === 'perfect-sawing' ? 'perfectSawing'
                          : binding === 'saddle-stitch' ? 'saddleStitch'
                          : binding === 'free-bind' ? 'freeBind'
                          : binding
                        )}</span>
                      </div>
                    </div>
                  )}
                  {selectedPaper && pdfInfo && (binding === 'perfect' || binding === 'perfect-sawing' || binding === 'hardcover') && (() => {
                    const Rt = calcSpineThickness(pdfInfo.pages, selectedPaper.thickness);
                    const bindParam = binding === 'hardcover'
                      ? (hardcoverSpine === 'round' ? 'hardcover_round' : 'hardcover_flat')
                      : 'perfect';
                    const bookName = (pdfInfo.fileName ?? '').replace(/\.pdf$/i, '');
                    const handleOpen = () => {
                      // CoverLab takes the block thickness as typed and adds its own
                      // cover allowance, so hand it the SEWN thickness (Rt × 1.15 for
                      // sawing/hardcover) — not the raw block, or its spine comes out short.
                      const params = new URLSearchParams({
                        book: bookName,
                        pages: String(pdfInfo.pages),
                        w: String(pdfInfo.width),
                        h: String(pdfInfo.height),
                        t: coverLabBlockThickness(Rt, binding, coverSettings).toFixed(2),
                        bind: bindParam,
                      });
                      if (binding === 'perfect' && coverSettings.perfect?.flapsEnabled) {
                        const flap = coverSettings.perfect.flapWidth ?? defaultFlapWidth(pdfInfo.width);
                        params.set('flaps', '1');
                        params.set('flap', String(flap));
                      }
                      window.open(`https://birograf-coverlab.lovable.app/?${params.toString()}`, '_blank', 'noopener,noreferrer');
                    };
                    return (
                      <div className="mt-2 rounded-md border-2 border-sky-500/50 bg-sky-500/10 p-2 text-xs space-y-2">
                        {binding === 'hardcover' && (
                          <div className="space-y-1">
                            <div className="font-sans font-semibold text-sky-700 dark:text-sky-300">
                              {t('hardcoverSpineType')}
                            </div>
                            <RadioGroup
                              value={hardcoverSpine}
                              onValueChange={(v) => setHardcoverSpine(v as 'flat' | 'round')}
                              className="flex gap-4"
                            >
                              <div className="flex items-center gap-1.5">
                                <RadioGroupItem value="flat" id="hc-flat" />
                                <Label htmlFor="hc-flat" className="font-sans cursor-pointer">{t('spineFlat')}</Label>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <RadioGroupItem value="round" id="hc-round" />
                                <Label htmlFor="hc-round" className="font-sans cursor-pointer">{t('spineRound')}</Label>
                              </div>
                            </RadioGroup>
                          </div>
                        )}
                        <Button type="button" size="sm" variant="outline" onClick={handleOpen} className="w-full">
                          {t('openInCoverLab')}
                        </Button>
                      </div>
                    );
                  })()}
                </div>
              )}
                </section>
                )}

                {/* Rarely changed: folded away, remembered per profile. */}
                <Collapsible open={settingsOpen} onOpenChange={setSettingsOpen} className="rounded-lg border bg-card">
                  <CollapsibleTrigger className="flex w-full items-center gap-2 px-3 py-2.5 text-left" data-testid="settings-toggle">
                    <SlidersHorizontal className="h-4 w-4 text-primary" />
                    <span className="font-semibold text-sm">{t('settingsTitle')}</span>
                    <span className="ml-auto truncate text-xs text-muted-foreground font-mono">{settingsSummary}</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${settingsOpen ? 'rotate-180' : ''}`} />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="space-y-5 border-t px-3 py-4">
                    <div className="grid grid-cols-2 gap-3">
                      <NumberInput value={bleed} onChange={setBleed} min={0} max={20} step={0.5} label={t('bleedSize')} />
                      <NumberInput value={cutMarks} onChange={setCutMarks} min={0} max={20} step={0.5} label={t('cutMarkDistance')} />
                    </div>
                    <NumberInput value={runSize} onChange={setRunSize} min={1} max={100000} step={50} label={t('runSizeCopies')} unit="" />
                    <div className="flex items-center gap-2 pt-1">
                <Checkbox
                  id="mixed-orientations"
                  checked={mixedOrientations}
                  onCheckedChange={(checked) => setMixedOrientations(checked === true)}
                />
                <label htmlFor="mixed-orientations" className="text-sm text-muted-foreground cursor-pointer">
                  {t('tryMixedOrientations')}
                </label>
              </div>
                    <div className="space-y-2">
                      <SectionLabel title={t('printingDevices')} />
                      <DeviceSelector
                devices={devices}
                onDevicesChange={setDevices}
                selectedIds={selectedDeviceIds}
                onSelectedChange={setSelectedDeviceIds}
                paperSizes={paperSizes}
                onPaperSizesChange={setPaperSizes}
                deviceMode={deviceMode}
                onDeviceModeChange={setDeviceMode}
              />
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              </>
            )}
          </aside>

          {/* Narrow screens stack the columns; with a job loaded the answer goes first. */}
          <div className={`space-y-6 min-w-0 ${pdfInfo ? 'order-first lg:order-none' : ''}`}>
            {!pdfInfo && (
              /* Not a drop target: solid frame, no dashes — the only place to drop is the PDF box. */
              <div className="flex items-center gap-6 rounded-lg border bg-card p-6" data-testid="empty-state">
                <div className="hidden sm:grid w-32 shrink-0 grid-cols-2 gap-1.5 rounded-sm border bg-secondary/60 p-2 aspect-[7/5]" aria-hidden="true">
                  {[0, 1, 2, 3].map(i => <div key={i} className="rounded-[2px] bg-muted-foreground/15" />)}
                </div>
                <div className="min-w-0">
                  <div className="text-lg font-semibold text-foreground">{t('emptyTitle')}</div>
                  <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted-foreground">{t('emptyLead')}</p>
                  <p className="mt-3 flex items-center gap-1.5 text-sm font-medium text-foreground">
                    <ArrowLeft className="hidden lg:block h-4 w-4" aria-hidden="true" />
                    <ArrowUp className="lg:hidden h-4 w-4" aria-hidden="true" />
                    {t('emptyPointer')}
                  </p>
                </div>
              </div>
            )}
            {pdfInfo && selectedDeviceIds.length === 0 && (
              <div className="rounded-lg border border-warning/50 bg-warning/5 p-4 text-sm">{t('noMachinesSelected')}</div>
            )}
            {pdfInfo && (
              <>
            {selectedDeviceIds.length > 0 && (
              <TrySheetSize size={trySize} trial={trial} noFit={!!trySize && blockResults.length === 0}
                onTry={changeTrySize} onBack={() => changeTrySize(null)} />
            )}
            {/* Results — the proof is the answer (v4.0) */}
            <ResultsSection
              proofHeader={
                <AnswerCard
                  best={blockResults[0] ?? null}
                  mixed={shownMixed}
                  mixedSingles={mixedIsSingles}
                  plainBest={bestMixed ? stripSheets.find(r => !r.mixed) ?? null : null}
                  fewer={packing ? null : fewerClicks(stripSheets, pdfInfo.pages, runSize, deviceMode === 'duplex' ? 2 : 1, binding)}
                  onPickSheet={pickSheet}
                  binding={binding}
                  pdfPages={pdfInfo.pages}
                  runSize={runSize}
                  deviceMode={deviceMode}
                  chosen={!!packing}
                  inkMode={inkMode}
                  onInkModeChange={setInkModePersist}
                  onCheckColours={colourTo ? checkColours : undefined}
                  checkColoursLabel={t(colourTo === 'colorzilla' ? 'sendToColorzilla' : 'checkColours')}
                  canCheckColours={!!pdfData}
                  reference={stripSheets[0] ?? null}
                  runnerUp={stripSheets.find(r => r !== stripSheets[0] && (r.device.id !== stripSheets[0].device.id || r.paper.id !== stripSheets[0].paper.id)) ?? null}
                  condition={[
                    packing && (packing.need.side > 0 || packing.need.headFoot > 0)
                      ? fillVars(t('proofNeeds'), { mm: Math.round(Math.max(packing.need.side, packing.need.headFoot) * 10) / 10 }) : '',
                    packing?.mixedBleed !== undefined ? fillVars(t('proofNeedsBleed'), { mm: packing.mixedBleed, now: bleed }) : '',
                  ].filter(Boolean).join(' ') || null}
                />
              }
              proofStrip={
                <ProofStrip
                  sheets={stripSheets}
                  options={advice?.better ?? []}
                  active={packing}
                  pdf={pdfInfo}
                  bleed={bleed}
                  binding={binding}
                  cutMarks={packing ? packing.prev.cutMarks : cutMarks}
                  runSize={runSize}
                  sides={deviceMode === 'duplex' ? 2 : 1}
                  devices={devices}
                  papers={calcPapers}
                  onPick={applyChoice}
                  onBack={undoPacking}
                />
              }
              hideAdvisor
              blockResults={blockResults}
              coverResults={coverResults}
              wrBlock={(mixedBlockDims ?? layoutBlock ?? realBlock)?.wr || 0}
              hrBlock={(mixedBlockDims ?? layoutBlock ?? realBlock)?.hr || 0}
              layoutBinding={layoutBlock ? 'free-bind' : binding}
              pairsBestPages={bestIsSingles ? bestPairsPages : undefined}
              pdfInfo={pdfInfo}
              packing={packing}
              packingNote={packingSummary}
              packingNeeds={packing && (packing.need.side > 0 || packing.need.headFoot > 0)
                ? [packing.need.side > 0 ? `≥ ${mmTxt(packing.need.side)} ${t('packAcross')}` : '', packing.need.headFoot > 0 ? `≥ ${mmTxt(packing.need.headFoot)} ${t('packDown')}` : ''].filter(Boolean).join(', ')
                : null}
              onUseOption={applyChoice}
              scanState={scanState}
              optionsOpen={optionsOpen}
              onOptionsOpenChange={setOptionsOpen}
              wrCover={realCover ? realCover.wr + 2 * lamination : undefined}
              hrCover={realCover ? realCover.hr + 2 * lamination : undefined}
              wpdf={pdfInfo.width}
              hpdf={pdfInfo.height}
              blockSuggestions={blockSuggestions}
              coverSuggestions={coverSuggestions}
              pdfPages={pdfInfo.pages}
              bleed={bleed}
              binding={binding}
              paper={safePaper}
              cutMarks={cutMarks}
              coverEnabled={coverEnabled}
              lamination={lamination}
              spineThickness={selectedPaper && binding !== 'cut-flat' ? calcSpineThickness(pdfInfo.pages, selectedPaper.thickness) : undefined}
              signatureSplit={signaturePlan?.split}
              signatureSizes={signaturePlan?.spread.sizes}
              pdfFileName={pdfInfo.fileName}
              singleCheckBlock={singleCheckResults?.blockResult}
              singleCheckCover={singleCheckResults?.coverResult}
              singleCheckDeviceName={singleCheckResults?.deviceName}
              singleCheckPaperName={singleCheckResults?.paperName}
              singleCheckBlockDims={singleCheckResults?.blockDims}
              singlesAlt={singlesAlt}
              pdfData={pdfData}
              marginRelief={marginRelief}
              onApplyRelief={setMarginRelief}
              mixedBlockResult={bestMixed?.mixed ?? mixedBlockResult}
              bestIsMixed={!!bestMixed}
              mixedDims={(bestMixed && (mixedIsSingles ? singlesBlock : realBlock)) || undefined}
              mixedCoverResult={mixedCoverResult}
              coverSettings={coverSettings}
              offsetDevice={offsetDevice}
              offsetHardErrors={offsetValidation.hardErrors}
              offsetWarnings={offsetValidation.warnings}
              runSize={runSize}
              nextPow2Tip={nextPow2Tip}
              onApplyNextPow2={(tip) => {
                setBleed(b => Math.max(0, b + tip.deltaBleed));
                setCutMarks(c => Math.max(0, c + tip.deltaCutMarks));
              }}
              calculatedWith={lastCalcParams}
              advice={advice}
              currentInputs={{ bleed, cutMarks, paperId: selectedPaperId, binding, pdfWidth: pdfInfo.width, pdfHeight: pdfInfo.height, pdfPages: pdfInfo.pages, deviceIds: [...selectedDeviceIds].sort() }}
            />
    
            {allBlockResults.length > 0 && (
              <Tabs defaultValue="sheets" className="space-y-3" data-testid="proof-details">
                <TabsList>
                  <TabsTrigger value="sheets">{t('proofTabSheets')}</TabsTrigger>
                  <TabsTrigger value="options">{t('proofTabOptions')}{advice?.better.length ? ` (${advice.better.length})` : ''}</TabsTrigger>
                </TabsList>
                <TabsContent value="sheets">
                  <CompareTable
                    results={allBlockResults}
                    binding={binding}
                    pdfPages={pdfInfo.pages}
                    runSize={runSize}
                    deviceMode={deviceMode}
                    onSelect={pickSheetFromTable}
                    inkMode={inkMode}
                    selectedKey={packing && !packing.gaps && !packing.relief ? `${packing.deviceId}|${packing.paperId}` : null}
                  />
                </TabsContent>
                <TabsContent value="options">
                  <PackingAdvisor
                    advice={advice}
                    pdf={pdfInfo}
                    bleed={bleed}
                    binding={binding}
                    cutMarks={packing ? packing.prev.cutMarks : cutMarks}
                    scanState={scanState}
                    active={packing}
                    onUse={applyChoice}
                  />
                </TabsContent>
              </Tabs>
            )}
              </>
            )}
          </div>
        </div>
          </TabsContent>

          {/* Kept mounted once opened (dk, 2026-12-07): switching tabs must not
              throw the colour analysis away. "New job" remounts it via the key. */}
          <TabsContent value="ink-coverage" forceMount={inkOpened ? true : undefined} className="data-[state=inactive]:hidden">
            {inkOpened && <Suspense fallback={<div className="py-12 text-center text-muted-foreground">{t('loading')}</div>}>
              <InkCoveragePage
                key={inkKey}
                onNewJob={() => { setHandoff(null); setInkKey(k => k + 1); }}
                incoming={handoff}
                imposition={coverageImposition ?? handoff?.imposition}
                job={coverageImposition ? coverageJob : handoff?.job ?? coverageJob}
                paperSizes={paperSizes}
                trialPapers={trial?.papers}
                devices={devices}
                selectedDeviceIds={selectedDeviceIds}
              />
            </Suspense>}
          </TabsContent>
        </Tabs>
      </main>
      <footer className="border-t bg-card mt-8">
        <div className="container max-w-7xl py-6 flex items-center justify-center">
          <img src={birografLogo} alt="BiroGraf" className="h-10 w-auto" />
        </div>
      </footer>
    </div>
  );
};

const SectionLabel = ({ title }: { title: string }) => (
  <h2 className="text-sm font-semibold text-foreground">{title}</h2>
);


export default Index;
