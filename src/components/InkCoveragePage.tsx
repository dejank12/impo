import { useState, useRef, useMemo, useCallback } from 'react';
import { Upload, FileText, AlertTriangle, CheckCircle, Info, Droplets, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import BindingSelector from '@/components/BindingSelector';
import NumberInput from '@/components/NumberInput';
import SignatureSection from '@/components/SignatureSection';
import PaperSelector from '@/components/PaperSelector';
import { BindingType, PaperType, PageColorResult, SheetColorResult, DetectedColorSpace } from '@/lib/types';
import { detectColorSpace, analyzePdfColors, composeSheets } from '@/lib/inkAnalysis';
import { calcSignatureSplit } from '@/lib/calculations';
import { defaultPapers } from '@/lib/defaultData';

const InkCoveragePage = () => {
  const [pdfData, setPdfData] = useState<ArrayBuffer | null>(null);
  const [pdfFileName, setPdfFileName] = useState<string>('');
  const [pdfPages, setPdfPages] = useState(0);
  const [colorSpace, setColorSpace] = useState<DetectedColorSpace | null>(null);
  const [binding, setBinding] = useState<BindingType>('perfect');
  const [papers, setPapers] = useState<PaperType[]>(defaultPapers);
  const [selectedPaperId, setSelectedPaperId] = useState(defaultPapers[0].id);
  const [sigOverrideA, setSigOverrideA] = useState<number | null>(null);
  const [sigOverrideB, setSigOverrideB] = useState<number | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [pageResults, setPageResults] = useState<PageColorResult[] | null>(null);
  const [sheetResults, setSheetResults] = useState<SheetColorResult[] | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualPages, setManualPages] = useState(100);
  const fileRef = useRef<HTMLInputElement>(null);

  const selectedPaper = papers.find(p => p.id === selectedPaperId);
  const showSignature = binding === 'perfect-sawing' || binding === 'hardcover';

  const sigSplit = useMemo(() => {
    if (!showSignature || !selectedPaper || pdfPages === 0) return null;
    if (sigOverrideA !== null || sigOverrideB !== null) {
      const base = calcSignatureSplit(pdfPages, selectedPaper.thickness);
      const pA = sigOverrideA ?? base.pagesA;
      const pB = sigOverrideB ?? base.pagesB;
      // recalc with overrides
      const totalPages = Math.ceil(pdfPages / 4) * 4;
      // Try solve
      const maxB = Math.floor(totalPages / pB);
      for (let nb = 0; nb <= maxB; nb++) {
        const rem = totalPages - nb * pB;
        if (rem >= 0 && rem % pA === 0) {
          return { pagesA: pA, setsA: rem / pA, pagesB: pB, setsB: nb };
        }
      }
      return { pagesA: pA, setsA: 0, pagesB: pB, setsB: 0 };
    }
    const split = calcSignatureSplit(pdfPages, selectedPaper.thickness);
    return { pagesA: split.pagesA, setsA: split.setsA, pagesB: split.pagesB, setsB: split.setsB };
  }, [pdfPages, selectedPaper, showSignature, sigOverrideA, sigOverrideB]);

  const handleFile = async (file: File) => {
    const arrayBuffer = await file.arrayBuffer();
    const cs = detectColorSpace(arrayBuffer.slice(0));
    setColorSpace(cs);
    const storedCopy = arrayBuffer.slice(0);
    setPdfData(storedCopy);
    setPdfFileName(file.name);
    setPageResults(null);
    setSheetResults(null);

    // Get page count via pdfjs
    const pdfjsLib = await import('pdfjs-dist');
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
    const doc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    setPdfPages(doc.numPages);
  };

  const handleAnalyze = async () => {
    if (!pdfData) return;
    setAnalyzing(true);
    setProgress({ current: 0, total: pdfPages });
    try {
      const results = await analyzePdfColors(pdfData, (current, total) => {
        setProgress({ current, total });
      });
      setPageResults(results);

      const sheets = composeSheets(
        results,
        binding,
        showSignature && sigSplit ? sigSplit : undefined
      );
      setSheetResults(sheets);
    } catch (err) {
      console.error('Analysis error:', err);
    } finally {
      setAnalyzing(false);
    }
  };

  const colorSheets = sheetResults?.filter(s => s.isColor) ?? [];
  const kSheets = sheetResults?.filter(s => !s.isColor) ?? [];

  const formatRanges = (sheets: SheetColorResult[]): string => {
    if (sheets.length === 0) return '—';
    const nums = sheets.map(s => s.sheetNumber).sort((a, b) => a - b);
    const ranges: string[] = [];
    let start = nums[0], end = nums[0];
    for (let i = 1; i < nums.length; i++) {
      if (nums[i] === end + 1) {
        end = nums[i];
      } else {
        ranges.push(start === end ? `${start}` : `${start}-${end}`);
        start = end = nums[i];
      }
    }
    ranges.push(start === end ? `${start}` : `${start}-${end}`);
    return ranges.join(', ');
  };

  let step = 1;

  return (
    <div className="space-y-8">
      {/* Step — PDF Upload */}
      <section className="space-y-3">
        <StepHeader number={step++} title="Upload PDF" />
        <div className="flex flex-wrap gap-3">
          <input
            ref={fileRef}
            type="file"
            accept=".pdf"
            className="hidden"
            onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])}
          />
          <Button onClick={() => fileRef.current?.click()} className="gap-2">
            <Upload className="h-4 w-4" />
            Import PDF
          </Button>
        </div>

        {pdfData && (
          <div className="space-y-3">
            <div className="flex items-center gap-3 rounded-lg border bg-card p-4">
              <FileText className="h-8 w-8 text-primary shrink-0" />
              <div className="flex-1">
                <div className="font-medium text-sm">{pdfFileName}</div>
                <div className="text-xs text-muted-foreground">{pdfPages} pages</div>
              </div>
              {colorSpace && (
                <ColorSpaceBadge colorSpace={colorSpace} />
              )}
            </div>

            {colorSpace === 'RGB' && (
              <Alert className="border-orange-500/50 bg-orange-500/5">
                <AlertTriangle className="h-4 w-4 text-orange-500" />
                <AlertDescription className="text-sm">
                  This PDF is in <strong>RGB</strong> color space. For accurate ink analysis, upload a CMYK PDF. 
                  You can still analyze, but results may differ from actual print output.
                </AlertDescription>
              </Alert>
            )}

            {colorSpace === 'Gray' && (
              <Alert className="border-blue-500/50 bg-blue-500/5">
                <Info className="h-4 w-4 text-blue-500" />
                <AlertDescription className="text-sm">
                  This PDF is <strong>grayscale</strong> — all pages will be classified as K-only.
                </AlertDescription>
              </Alert>
            )}
          </div>
        )}
      </section>

      {pdfData && pdfPages > 0 && (
        <>
          {/* Step — Binding */}
          <section className="space-y-3">
            <StepHeader number={step++} title="Binding type" />
            <BindingSelector value={binding} onChange={b => { setBinding(b); setPageResults(null); setSheetResults(null); }} />
          </section>

          {/* Step — Paper (for sawing/hardcover) */}
          {showSignature && (
            <>
              <section className="space-y-3">
                <StepHeader number={step++} title="Book block paper" />
                <PaperSelector
                  papers={papers}
                  onPapersChange={setPapers}
                  selectedPaperId={selectedPaperId}
                  onSelectedPaperChange={setSelectedPaperId}
                />
              </section>

              {selectedPaper && (
                <section className="space-y-3">
                  <StepHeader number={step++} title="Signature sets" />
                  <SignatureSection
                    pages={pdfPages}
                    paperThickness={selectedPaper.thickness}
                    overridePagesA={sigOverrideA}
                    overridePagesB={sigOverrideB}
                    onOverrideA={setSigOverrideA}
                    onOverrideB={setSigOverrideB}
                  />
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
              disabled={analyzing}
            >
              {analyzing ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Analyzing page {progress.current} of {progress.total}…
                </>
              ) : (
                <>
                  <Droplets className="h-5 w-5" />
                  Analyze ink coverage
                </>
              )}
            </Button>
            {analyzing && (
              <Progress value={(progress.current / Math.max(progress.total, 1)) * 100} className="mt-3" />
            )}
          </div>

          {/* Results */}
          {pageResults && sheetResults && (
            <section className="space-y-6">
              <StepHeader number={step++} title="Results" />

              {/* Summary */}
              <div className="grid grid-cols-3 gap-4">
                <SummaryCard label="Color sheets" value={colorSheets} className="border-orange-500/30 bg-orange-500/5" />
                <SummaryCard label="K-only sheets" value={kSheets} className="border-emerald-500/30 bg-emerald-500/5" />
                <SummaryCard label="Total sheets" value={sheetResults.length} className="" />
              </div>

              {/* Page grid */}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">Page-level analysis</h3>
                <div className="flex flex-wrap gap-1">
                  {pageResults.map(p => (
                    <div
                      key={p.pageNumber}
                      className={`w-9 h-9 flex items-center justify-center rounded text-xs font-mono font-medium border ${
                        p.isColor
                          ? 'bg-orange-500/15 border-orange-500/30 text-orange-700 dark:text-orange-400'
                          : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                      }`}
                      title={`Page ${p.pageNumber}: ${p.isColor ? 'Color' : 'K'} (${p.colorPixelRatio}%)`}
                    >
                      {p.pageNumber}
                    </div>
                  ))}
                </div>
                <div className="flex gap-4 text-xs text-muted-foreground pt-1">
                  <div className="flex items-center gap-1.5">
                    <div className="w-3 h-3 rounded bg-emerald-500/20 border border-emerald-500/30" />
                    K-only
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-3 h-3 rounded bg-orange-500/20 border border-orange-500/30" />
                    Color
                  </div>
                </div>
              </div>

              {/* Sheet composition table */}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">Sheet composition</h3>
                <div className="rounded-lg border overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-muted/50 border-b">
                        <th className="text-left px-3 py-2 font-medium">Sheet</th>
                        <th className="text-left px-3 py-2 font-medium">Pages</th>
                        <th className="text-left px-3 py-2 font-medium">Type</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sheetResults.map(s => (
                        <tr key={s.sheetNumber} className="border-b last:border-0">
                          <td className="px-3 py-2 font-mono">{s.sheetNumber}</td>
                          <td className="px-3 py-2 font-mono text-muted-foreground">
                            {s.pages.join(', ')}
                          </td>
                          <td className="px-3 py-2">
                            <Badge
                              variant={s.isColor ? 'default' : 'secondary'}
                              className={s.isColor
                                ? 'bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-500/30 hover:bg-orange-500/20'
                                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
                              }
                            >
                              {s.isColor ? 'Color' : 'K'}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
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
      <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20 gap-1">
        <CheckCircle className="h-3 w-3" /> CMYK
      </Badge>
    );
  }
  if (colorSpace === 'RGB') {
    return (
      <Badge className="bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-500/30 hover:bg-orange-500/20 gap-1">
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

export default InkCoveragePage;
