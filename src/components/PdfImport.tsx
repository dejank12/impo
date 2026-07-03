import { useState, useRef } from 'react';
import { Upload, FileText, Edit3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { PdfInfo } from '@/lib/types';
import { extractPageBox, extractAllBoxes } from '@/lib/pdfBoxParser';
import { useLanguage } from '@/contexts/LanguageContext';

interface PdfImportProps {
  pdfInfo: PdfInfo | null;
  onChange: (info: PdfInfo) => void;
}

const PdfImport = ({ pdfInfo, onChange }: PdfImportProps) => {
  const { t } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manual, setManual] = useState<PdfInfo>({ width: 176, height: 250, pages: 100 });
  const fileRef = useRef<HTMLInputElement>(null);

  const isSaneSide = (v: number) => Number.isFinite(v) && v >= 5 && v <= 5000;
  const clampSide = (raw: unknown, fallback: number) => {
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) return fallback;
    return Math.min(5000, Math.max(1, n));
  };
  const clampPages = (raw: unknown, fallback: number) => {
    const n = Number(raw);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(100000, Math.max(1, Math.round(n)));
  };

  const handleFile = async (file: File) => {
    setLoading(true);
    try {
      const pdfjsLib = await import('pdfjs-dist');
      const workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

      const arrayBuffer = await file.arrayBuffer();

      // 1) Try raw byte parsing for TrimBox → CropBox → MediaBox
      const rawBox = extractPageBox(arrayBuffer);
      const allBoxes = extractAllBoxes(arrayBuffer);
      const ptToMm = 0.352778;
      const round1 = (n: number) => Math.round(n * 10) / 10;
      let mediaBox: { width: number; height: number } | undefined;
      if (allBoxes.MediaBox) {
        const v = allBoxes.MediaBox;
        mediaBox = {
          width: round1(Math.abs(v[2] - v[0]) * ptToMm),
          height: round1(Math.abs(v[3] - v[1]) * ptToMm),
        };
      }

      let width: number;
      let height: number;
      let numPages: number;
      let boxSource: 'TrimBox' | 'CropBox' | 'MediaBox' | 'page.view';

      if (rawBox) {
        console.log(`PDF box used (raw parse): ${rawBox.type}`, rawBox.values);
        width = Math.abs(rawBox.values[2] - rawBox.values[0]);
        height = Math.abs(rawBox.values[3] - rawBox.values[1]);
        boxSource = rawBox.type;
        // Still need pdfjs for page count
        const doc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        numPages = doc.numPages;
      } else {
        // 2) Fallback: use pdfjs page.view
        const doc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        const page = await doc.getPage(1);
        const view = (page as any).view as number[];
        console.log('PDF box used: page.view (fallback)', view);
        width = Math.abs(view[2] - view[0]);
        height = Math.abs(view[3] - view[1]);
        numPages = doc.numPages;
        boxSource = 'page.view';
      }

      // Convert from points to mm (1 point = 0.352778 mm)
      width = round1(width * ptToMm);
      height = round1(height * ptToMm);

      if (!isSaneSide(width) || !isSaneSide(height) || !Number.isFinite(numPages) || numPages < 1) {
        console.warn('PDF dimensions failed sanity check', { width, height, numPages });
        setManual({
          width: isSaneSide(width) ? width : 176,
          height: isSaneSide(height) ? height : 250,
          pages: Number.isFinite(numPages) && numPages >= 1 ? Math.round(numPages) : 100,
        });
        setManualOpen(true);
      } else {
        onChange({ width, height, pages: Math.round(numPages), fileName: file.name, boxSource, mediaBox });
      }
    } catch (err) {
      console.error('PDF parsing error:', err);
      setManualOpen(true);
    } finally {
      setLoading(false);
    }
  };

  const openManual = () => {
    if (pdfInfo) {
      setManual({ width: pdfInfo.width, height: pdfInfo.height, pages: pdfInfo.pages });
    } else {
      setManual({ width: 176, height: 250, pages: 100 });
    }
    setManualOpen(true);
  };

  const applyManual = () => {
    onChange({
      width: clampSide(manual.width, 176),
      height: clampSide(manual.height, 250),
      pages: clampPages(manual.pages, 100),
    });
    setManualOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <input
          ref={fileRef}
          type="file"
          accept=".pdf"
          className="hidden"
          onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])}
        />
        <Button onClick={() => fileRef.current?.click()} disabled={loading} className="gap-2">
          <Upload className="h-4 w-4" />
          {loading ? t('readingPdf') : t('importPdf')}
        </Button>

        <Dialog open={manualOpen} onOpenChange={setManualOpen}>
          <Button variant="outline" className="gap-2" onClick={openManual}>
            <Edit3 className="h-4 w-4" />
            {t('enterManually')}
          </Button>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('enterBookDimensions')}</DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-3 gap-4 pt-2">
              <div>
                <label className="text-sm font-medium">{t('widthMm')}</label>
                <Input type="number" value={manual.width} onChange={e => setManual(p => ({ ...p, width: +e.target.value }))} />
              </div>
              <div>
                <label className="text-sm font-medium">{t('heightMm')}</label>
                <Input type="number" value={manual.height} onChange={e => setManual(p => ({ ...p, height: +e.target.value }))} />
              </div>
              <div>
                <label className="text-sm font-medium">{t('pagesLabel')}</label>
                <Input type="number" value={manual.pages} onChange={e => setManual(p => ({ ...p, pages: +e.target.value }))} />
              </div>
            </div>
            <Button onClick={applyManual} className="mt-4">{t('apply')}</Button>
          </DialogContent>
        </Dialog>
      </div>

      {pdfInfo && (
        <div className="rounded-lg border bg-card p-4">
          <div className="flex items-center gap-3">
            <FileText className="h-8 w-8 text-primary shrink-0" />
            <div className="grid grid-cols-3 gap-4 font-mono text-sm">
              <div>
                <span className="text-muted-foreground text-xs block">{t('width')}</span>
                <span className="font-semibold">{pdfInfo.width} mm</span>
              </div>
              <div>
                <span className="text-muted-foreground text-xs block">{t('height')}</span>
                <span className="font-semibold">{pdfInfo.height} mm</span>
              </div>
              <div>
                <span className="text-muted-foreground text-xs block">{t('pagesLabel')}</span>
                <span className="font-semibold">{pdfInfo.pages}</span>
              </div>
            </div>
          </div>
          {pdfInfo.boxSource && (() => {
            const isTrim = pdfInfo.boxSource === 'TrimBox';
            const mb = pdfInfo.mediaBox;
            const showMb = mb && (Math.abs(mb.width - pdfInfo.width) > 0.1 || Math.abs(mb.height - pdfInfo.height) > 0.1);
            return (
              <div className={`mt-3 pt-2 border-t text-xs font-mono ${isTrim ? 'text-muted-foreground' : 'text-amber-600 dark:text-amber-400'}`}>
                <div>
                  {t('pdfBoxFrom')}{' '}
                  <span className="font-semibold">{pdfInfo.boxSource}</span>
                  {isTrim ? ` · ${t('pdfBoxTrimRecommended')}` : ` · ${t('pdfBoxFallback')}`}
                </div>
                {showMb && (
                  <div className="text-muted-foreground">
                    {t('pdfMediaBoxLabel')}: {mb!.width} × {mb!.height} mm
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};

export default PdfImport;
