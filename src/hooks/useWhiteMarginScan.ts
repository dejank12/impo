import { useCallback, useEffect, useRef, useState } from 'react';
import { scanWhiteMargins, WhiteMarginScan } from '@/lib/whiteMargins';

export interface WhiteMarginScanState {
  scan: WhiteMarginScan | null;
  scanning: boolean;
  progress: { current: number; total: number };
  error: string;
  run: () => Promise<void>;
  canScan: boolean;
}

/**
 * One scan per PDF, shared by everything that asks "is this page white at its
 * edges" — the machine-margin offer and the packing advisor. It used to live
 * inside the margin offer, which meant a second panel would scan the same book
 * again. The result is dropped when the file, the trim or the bleed changes:
 * margins are measured FROM THE TRIM, and a trim+bleed page box is offset by the
 * bleed, so a scan made under other settings would be off by exactly that.
 */
export function useWhiteMarginScan(
  pdfData: ArrayBuffer | null,
  trimW: number,
  trimH: number,
  bleed: number,
): WhiteMarginScanState {
  const [scan, setScan] = useState<WhiteMarginScan | null>(null);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [error, setError] = useState('');
  const gen = useRef(0);

  useEffect(() => {
    gen.current++;
    setScan(null);
    setError('');
  }, [pdfData, trimW, trimH, bleed]);

  const run = useCallback(async () => {
    if (!pdfData) return;
    const mine = ++gen.current;
    setScanning(true);
    setError('');
    try {
      const result = await scanWhiteMargins(
        pdfData.slice(0), trimW, trimH, bleed,
        (current, total) => setProgress({ current, total }),
      );
      if (mine === gen.current) setScan(result);
    } catch (e) {
      console.error('White margin scan failed:', e);
      if (mine === gen.current) setError(String((e as Error).message ?? e));
    } finally {
      setScanning(false);
    }
  }, [pdfData, trimW, trimH, bleed]);

  return { scan, scanning, progress, error, run, canScan: !!pdfData };
}
