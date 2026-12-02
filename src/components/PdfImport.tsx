import { useRef, useState } from 'react';
import { FileText, Edit3, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { PdfInfo } from '@/lib/types';
import { extractPageBox, extractAllBoxes } from '@/lib/pdfBoxParser';
import { useLanguage } from '@/contexts/LanguageContext';
import FileDropZone from './FileDropZone';
import { configurePdfjsWorker } from '@/lib/pdfWorker';

interface PdfImportProps {
  pdfInfo: PdfInfo | null;
  onChange: (info: PdfInfo) => void;
  /** The bytes, kept so the white-margin scan can render the pages later. */
  onData?: (data: ArrayBuffer | null) => void;
}

const PdfImport = ({ pdfInfo, onChange, onData }: PdfImportProps) => {
  const { t } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manual, setManual] = useState<PdfInfo>({ width: 176, height: 250, pages: 100 });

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
      await configurePdfjsWorker(pdfjsLib);

      const arrayBuffer = await file.arrayBuffer();
      // Keep a copy: pdf.js detaches the buffer it is given (see CLAUDE.md).
      onData?.(arrayBuffer.slice(0));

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

  // Once a file is in, the drop zone shrinks to a chip (v4.0): the file, its
  // trim and pages, and Replace — the big zone only invites the first file.
  const replaceRef = useRef<HTMLInputElement>(null);
  if (pdfInfo) {
    const isTrim = pdfInfo.boxSource === 'TrimBox';
    const mb = pdfInfo.mediaBox;
    const showMb = mb && (Math.abs(mb.width - pdfInfo.width) > 0.1 || Math.abs(mb.height - pdfInfo.height) > 0.1);
    return (
      <div className="rounded-md border bg-card px-3 py-2" data-testid="file-chip">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <FileText className="h-5 w-5 shrink-0 text-primary" />
          <div className="min-w-[9rem] flex-1">
            <div className="truncate text-sm font-medium" title={pdfInfo.fileName}>{pdfInfo.fileName || t('enterBookDimensions')}</div>
            <div className="font-mono text-sm text-muted-foreground">{pdfInfo.width} × {pdfInfo.height} mm, {pdfInfo.pages} {t('jobPages')}</div>
          </div>
          <input ref={replaceRef} type="file" accept=".pdf" className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ''; }} />
          <Button variant="outline" size="sm" className="h-8 gap-1.5" disabled={loading} onClick={() => replaceRef.current?.click()} data-testid="file-replace">
            <Upload className="h-3.5 w-3.5" />{loading ? t('readingPdfBusy') : t('fileReplace')}
          </Button>
            <Dialog open={manualOpen} onOpenChange={setManualOpen}>
          <Button variant="ghost" size="sm" className="h-8 gap-1.5" onClick={openManual}>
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
        {pdfInfo.boxSource && (
          <div className={`mt-1.5 text-xs ${isTrim ? 'text-muted-foreground' : 'text-warning'}`}>
            {t('pdfBoxFrom')} {pdfInfo.boxSource}{isTrim ? '' : `, ${t('pdfBoxFallback')}`}
            {showMb && <span className="text-muted-foreground">. {t('pdfMediaBoxLabel')} {mb!.width} × {mb!.height} mm</span>}
          </div>
        )}
      </div>
    );
  }

  return (
    <FileDropZone
      onFile={handleFile}
      accept=".pdf"
      extensions={['pdf']}
      busy={loading}
      busyLabel={t('readingPdfBusy')}
      title={t('dropPdfTitle')}
      hint={t('dropPdfHint')}
    >
        <Dialog open={manualOpen} onOpenChange={setManualOpen}>
          <Button variant="outline" size="sm" className="gap-2" onClick={openManual}>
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
    </FileDropZone>
  );
};

export default PdfImport;
