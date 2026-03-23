import { useState, useRef } from 'react';
import { Upload, FileText, Edit3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { PdfInfo } from '@/lib/types';
import { extractPageBox } from '@/lib/pdfBoxParser';

interface PdfImportProps {
  pdfInfo: PdfInfo | null;
  onChange: (info: PdfInfo) => void;
}

const PdfImport = ({ pdfInfo, onChange }: PdfImportProps) => {
  const [loading, setLoading] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manual, setManual] = useState<PdfInfo>({ width: 148, height: 210, pages: 100 });
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setLoading(true);
    try {
      const pdfjsLib = await import('pdfjs-dist');
      pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

      const arrayBuffer = await file.arrayBuffer();
      const doc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const page = await doc.getPage(1);

      // Try TrimBox first, then CropBox, then MediaBox
      let box: number[] | null = null;
      try {
        const pageDict = (page as any).pageDict;
        const xref = (page as any)._xref || (page as any).xref;

        if (pageDict) {
          for (const key of ['TrimBox', 'CropBox', 'MediaBox']) {
            try {
              // Method 1: getArray (resolves refs in some versions)
              let val = pageDict.getArray(key);

              // Method 2: get + manual resolve
              if (!val || !Array.isArray(val)) {
                val = pageDict.get(key);
                if (val && xref && typeof val === 'object' && !Array.isArray(val)) {
                  val = xref.fetch(val);
                }
              }

              if (val && Array.isArray(val) && val.length === 4) {
                // Resolve individual elements if they're refs
                const resolved = val.map((v: any) => {
                  if (typeof v === 'number') return v;
                  if (xref && typeof v === 'object') {
                    try { return xref.fetch(v); } catch { return v; }
                  }
                  return typeof v === 'string' ? parseFloat(v) : v;
                });

                if (resolved.every((v: any) => typeof v === 'number' && !isNaN(v))) {
                  box = resolved;
                  console.log(`PDF box used: ${key}`, box);
                  break;
                }
              }
            } catch { /* key not found, try next */ }
          }
        }
      } catch (e) {
        console.warn('Could not read page dictionary:', e);
      }

      if (!box) {
        box = (page as any).view;
        console.log('PDF box used: page.view (fallback)', box);
      }

      let width = Math.abs(box![2] - box![0]);
      let height = Math.abs(box![3] - box![1]);

      // Convert from points to mm (1 point = 0.352778 mm)
      const ptToMm = 0.352778;
      width = Math.round(width * ptToMm * 10) / 10;
      height = Math.round(height * ptToMm * 10) / 10;

      onChange({ width, height, pages: doc.numPages });
    } catch (err) {
      console.error('PDF parsing error:', err);
      setManualOpen(true);
    } finally {
      setLoading(false);
    }
  };

  const applyManual = () => {
    onChange(manual);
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
          {loading ? 'Reading PDF…' : 'Import PDF'}
        </Button>

        <Dialog open={manualOpen} onOpenChange={setManualOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" className="gap-2">
              <Edit3 className="h-4 w-4" />
              Enter manually
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Enter book dimensions</DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-3 gap-4 pt-2">
              <div>
                <label className="text-sm font-medium">Width (mm)</label>
                <Input type="number" value={manual.width} onChange={e => setManual(p => ({ ...p, width: +e.target.value }))} />
              </div>
              <div>
                <label className="text-sm font-medium">Height (mm)</label>
                <Input type="number" value={manual.height} onChange={e => setManual(p => ({ ...p, height: +e.target.value }))} />
              </div>
              <div>
                <label className="text-sm font-medium">Pages</label>
                <Input type="number" value={manual.pages} onChange={e => setManual(p => ({ ...p, pages: +e.target.value }))} />
              </div>
            </div>
            <Button onClick={applyManual} className="mt-4">Apply</Button>
          </DialogContent>
        </Dialog>
      </div>

      {pdfInfo && (
        <div className="flex items-center gap-3 rounded-lg border bg-card p-4">
          <FileText className="h-8 w-8 text-primary shrink-0" />
          <div className="grid grid-cols-3 gap-4 font-mono text-sm">
            <div>
              <span className="text-muted-foreground text-xs block">Width</span>
              <span className="font-semibold">{pdfInfo.width} mm</span>
            </div>
            <div>
              <span className="text-muted-foreground text-xs block">Height</span>
              <span className="font-semibold">{pdfInfo.height} mm</span>
            </div>
            <div>
              <span className="text-muted-foreground text-xs block">Pages</span>
              <span className="font-semibold">{pdfInfo.pages}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PdfImport;
