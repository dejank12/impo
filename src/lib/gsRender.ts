/**
 * Ghostscript-WASM wrapper for K coverage. Returns per-page K only — CMY is
 * provided by the upstream MuPDF pipeline.
 *
 * v4: True Press K. K = real K-plate coverage after CMYK separation, measured
 * by Ghostscript's `inkcov` device with GCR-suppression flags. This is what a
 * Fiery/RIP densitometer reports — what the K toner/ink will actually deposit
 * on press. Will read ~0.5–1% higher on average than APFill's luminance-based
 * "visual K" on RGB-sourced content; that delta is correct, not a bug.
 *
 * History: v3 used `pgmraw` grayscale luminance to chase APFill parity; that
 * had two opposing errors (text under-reported by ~13%, color over-reported by
 * ~30%) that only canceled by chance per document. Rejected — we picked the
 * physically defensible model instead.
 *
 * The worker keeps Ghostscript off the main thread (16 MB WASM, multi-second
 * runs on long PDFs) and is instantiated lazily on first call.
 */

const RENDER_DPI = 150;

export interface GsInkResult {
  pageNumber: number;
  /** K coverage in percent (0–100). Negative = render failed. */
  blackPct: number;
  /** Per-channel coverage in percent (0–100), kept for future use. */
  cyanPct?: number;
  magentaPct?: number;
  yellowPct?: number;
}

let workerPromise: Promise<Worker> | null = null;
let workerInstance: Worker | null = null;

function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      // Classic worker: imports `/wasm/gs.js` via importScripts and fetches
      // `/wasm/gs.wasm` itself. Both files live in `public/wasm/`.
      const w = new Worker('/wasm/gs-worker.js');
      workerInstance = w;
      return w;
    })();
  }
  return workerPromise;
}

/** Terminate the cached Ghostscript worker so the next call spins up a fresh
 *  one. Ghostscript's WASM heap does not always recover cleanly from an
 *  aborted run — a failed job can leave the cached singleton wedged. */
function resetWorker() {
  if (workerInstance) {
    try { workerInstance.terminate(); } catch { /* ignore */ }
  }
  workerInstance = null;
  workerPromise = null;
}

/**
 * Run Ghostscript's `inkcov` on the given PDF and return per-page CMYK
 * coverage. The whole document is processed in a single Ghostscript run —
 * the worker only posts back when the full result text is parsed.
 *
 * `onProgress` is called once at start (0/total) and once at end (total/total)
 * because we don't get per-page progress from Ghostscript without parsing
 * its non-quiet stderr stream. Good enough — typical 100-page run is ~10s.
 */
export async function analyzePdfKCoverage(
  data: ArrayBuffer,
  onProgress?: (current: number, total: number) => void
): Promise<GsInkResult[]> {
  const worker = await getWorker();
  // Defensive: estimate page count from the worker's reply, but signal
  // "in progress" up-front so the UI bar moves.
  onProgress?.(0, 1);

  return new Promise<GsInkResult[]>((resolve, reject) => {
    const onMessage = (ev: MessageEvent) => {
      const msg = ev.data;
      if (msg.type === 'result') {
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
        const results: GsInkResult[] = msg.perPage.map(
          (p: { C: number; M: number; Y: number; K: number }, idx: number) => ({
            pageNumber: idx + 1,
            blackPct: p.K * 100,
            cyanPct: p.C * 100,
            magentaPct: p.M * 100,
            yellowPct: p.Y * 100,
          })
        );
        onProgress?.(results.length, results.length);
        resolve(results);
      } else if (msg.type === 'error') {
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
        resetWorker();
        reject(new Error('Ghostscript worker: ' + msg.message));
      }
    };
    const onError = (e: ErrorEvent) => {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
      resetWorker();
      reject(new Error('Ghostscript worker error: ' + e.message));
    };
    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
    // Transfer the PDF buffer to avoid a copy.
    const buf = new Uint8Array(data.slice(0));
    worker.postMessage(
      { type: 'analyze', pdf: buf, dpi: RENDER_DPI },
      [buf.buffer]
    );
  });
}