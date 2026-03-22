import { useState, useMemo } from 'react';
import { BookOpen, Calculator } from 'lucide-react';
import { Button } from '@/components/ui/button';
import PdfImport from '@/components/PdfImport';
import NumberInput from '@/components/NumberInput';
import BindingSelector from '@/components/BindingSelector';
import CoverSection from '@/components/CoverSection';
import SignatureSection from '@/components/SignatureSection';
import DeviceSelector from '@/components/DeviceSelector';
import ResultsSection from '@/components/ResultsSection';
import { PdfInfo, BindingType, PaperType, PrintDevice, PaperSize, ImpositionResult } from '@/lib/types';
import { calcRealDimensions, calcCoverDimensions, calcSpineThickness, calcImposition, getBestResults } from '@/lib/calculations';
import { defaultPapers, defaultDevices, defaultPaperSizes } from '@/lib/defaultData';

const Index = () => {
  // Step 1
  const [pdfInfo, setPdfInfo] = useState<PdfInfo | null>(null);
  // Step 2
  const [bleed, setBleed] = useState(3);
  // Step 3
  const [binding, setBinding] = useState<BindingType>('perfect');
  // Step 4
  const [coverEnabled, setCoverEnabled] = useState(false);
  const [papers, setPapers] = useState<PaperType[]>(defaultPapers);
  const [selectedPaperId, setSelectedPaperId] = useState(defaultPapers[0].id);
  // Step 5
  const [devices, setDevices] = useState<PrintDevice[]>(defaultDevices);
  const [selectedDeviceIds, setSelectedDeviceIds] = useState<string[]>([]);
  const [paperSizes, setPaperSizes] = useState<PaperSize[]>(defaultPaperSizes);
  // Step 7
  const [cutMarks, setCutMarks] = useState(3);
  // Signature overrides
  const [sigOverrideA, setSigOverrideA] = useState<number | null>(null);
  const [sigOverrideB, setSigOverrideB] = useState<number | null>(null);
  // Results
  const [blockResults, setBlockResults] = useState<ImpositionResult[]>([]);
  const [coverResults, setCoverResults] = useState<ImpositionResult[]>([]);

  // Computed real dimensions
  const realBlock = useMemo(() => {
    if (!pdfInfo) return null;
    return calcRealDimensions(pdfInfo, bleed, binding);
  }, [pdfInfo, bleed, binding]);

  const selectedPaper = papers.find(p => p.id === selectedPaperId);

  const realCover = useMemo(() => {
    if (!pdfInfo || !coverEnabled || !selectedPaper) return null;
    const rt = calcSpineThickness(pdfInfo.pages, selectedPaper.thickness);
    return calcCoverDimensions(pdfInfo, bleed, binding, rt);
  }, [pdfInfo, coverEnabled, selectedPaper, bleed, binding]);

  const canCalculate = pdfInfo && realBlock && selectedDeviceIds.length > 0;

  const calculate = () => {
    if (!pdfInfo || !realBlock) return;

    const selectedDev = devices.filter(d => selectedDeviceIds.includes(d.id));
    const allBlockResults: ImpositionResult[] = [];
    const allCoverResults: ImpositionResult[] = [];

    for (const dev of selectedDev) {
      const devPapers = paperSizes.filter(p => p.deviceId === dev.id);
      for (const paper of devPapers) {
        const results = calcImposition(realBlock.wr, realBlock.hr, dev, paper, cutMarks);
        allBlockResults.push(...results);

        if (coverEnabled && realCover) {
          const cResults = calcImposition(realCover.wr, realCover.hr, dev, paper, cutMarks);
          allCoverResults.push(...cResults);
        }
      }
    }

    setBlockResults(getBestResults(allBlockResults));
    setCoverResults(getBestResults(allCoverResults));
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-card">
        <div className="container max-w-4xl py-6">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-primary text-primary-foreground">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">Imposition Calculator</h1>
              <p className="text-sm text-muted-foreground">Calculate optimal page layout to minimize paper waste</p>
            </div>
          </div>
        </div>
      </header>

      <main className="container max-w-4xl py-8 space-y-8">
        {/* Step 1 — PDF Import */}
        <section className="space-y-3">
          <StepHeader number={1} title="Book PDF" />
          <PdfImport pdfInfo={pdfInfo} onChange={setPdfInfo} />
        </section>

        {pdfInfo && (
          <>
            {/* Step 2 — Bleed */}
            <section className="space-y-3">
              <StepHeader number={2} title="Bleed" />
              <NumberInput value={bleed} onChange={setBleed} min={0} max={20} step={0.5} label="Bleed size" />
            </section>

            {/* Step 3 — Binding */}
            <section className="space-y-3">
              <StepHeader number={3} title="Binding type" />
              <BindingSelector value={binding} onChange={setBinding} />
              {realBlock && (
                <div className="rounded-lg bg-muted/50 p-3 font-mono text-sm">
                  <span className="text-muted-foreground">Real block: </span>
                  <span className="font-semibold">{realBlock.wr.toFixed(1)} × {realBlock.hr.toFixed(1)} mm</span>
                </div>
              )}
            </section>

            {/* Signature split — only for perfect-sawing and hardcover */}
            {(binding === 'perfect-sawing' || binding === 'hardcover') && selectedPaper && (
              <section className="space-y-3">
                <StepHeader number={4} title="Signature sets" />
                <SignatureSection
                  pages={pdfInfo.pages}
                  paperThickness={selectedPaper.thickness}
                  overridePagesA={sigOverrideA}
                  overridePagesB={sigOverrideB}
                  onOverrideA={setSigOverrideA}
                  onOverrideB={setSigOverrideB}
                />
              </section>
            )}

            {/* Step — Cover */}
            <section className="space-y-3">
              <StepHeader number={(binding === 'perfect-sawing' || binding === 'hardcover') ? 5 : 4} title="Cover calculation" />
              <CoverSection
                enabled={coverEnabled}
                onEnabledChange={setCoverEnabled}
                papers={papers}
                onPapersChange={setPapers}
                selectedPaperId={selectedPaperId}
                onSelectedPaperChange={setSelectedPaperId}
              />
              {realCover && (
                <div className="rounded-lg bg-muted/50 p-3 font-mono text-sm">
                  <span className="text-muted-foreground">Real cover: </span>
                  <span className="font-semibold">{realCover.wr.toFixed(1)} × {realCover.hr.toFixed(1)} mm</span>
                  {selectedPaper && (
                    <>
                      <span className="text-muted-foreground ml-4">Spine: </span>
                      <span className="font-semibold">{calcSpineThickness(pdfInfo.pages, selectedPaper.thickness).toFixed(1)} mm</span>
                    </>
                  )}
                </div>
              )}
            </section>

            {/* Step — Devices */}
            <section className="space-y-3">
              <StepHeader number={(binding === 'perfect-sawing' || binding === 'hardcover') ? 6 : 5} title="Printing devices" />
              <DeviceSelector
                devices={devices}
                onDevicesChange={setDevices}
                selectedIds={selectedDeviceIds}
                onSelectedChange={setSelectedDeviceIds}
                paperSizes={paperSizes}
                onPaperSizesChange={setPaperSizes}
              />
            </section>

            {/* Step — Cut marks */}
            <section className="space-y-3">
              <StepHeader number={(binding === 'perfect-sawing' || binding === 'hardcover') ? 7 : 6} title="Outside cut marks" />
              <NumberInput value={cutMarks} onChange={setCutMarks} min={0} max={20} step={0.5} label="Cut mark distance" />
            </section>

            {/* Calculate button */}
            <div className="pt-2">
              <Button
                size="lg"
                className="w-full gap-2 text-base"
                disabled={!canCalculate}
                onClick={calculate}
              >
                <Calculator className="h-5 w-5" />
                Calculate imposition
              </Button>
            </div>

            {/* Results */}
            <ResultsSection
              blockResults={blockResults}
              coverResults={coverResults}
              wrBlock={realBlock?.wr || 0}
              hrBlock={realBlock?.hr || 0}
              wrCover={realCover?.wr}
              hrCover={realCover?.hr}
              wpdf={pdfInfo.width}
              hpdf={pdfInfo.height}
            />
          </>
        )}
      </main>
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

export default Index;
