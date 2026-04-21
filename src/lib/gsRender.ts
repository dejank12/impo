/**
 * Ghostscript-WASM wrapper for K (and CMY) coverage measurement via the
 * `inkcov` device. Ghostscript computes ink coverage on its own at the chosen
 * DPI, so we don't render pixmaps in JS — we just parse the per-page output:
 *
 *     " 0.00000  0.00000  0.00000  0.00118 CMYK OK"
 *
 * The worker keeps Ghostscript off the main thread (16 MB WASM, multi-second
 * runs on long PDFs) and is instantiated lazily on first call.
 *
 * v2: GCR/UCR suppression flags added to the worker invocation to stop
 * Ghostscript from pumping RGB greys into the K plate during default
 * sRGB->SWOP CMYK conversion. See public/wasm/gs-worker.js for flag list.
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

function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      // Classic worker: imports `/wasm/gs.js` via importScripts and fetches
      // `/wasm/gs.wasm` itself. Both files live in `public/wasm/`.
      const w = new Worker('/wasm/gs-worker.js');
      return w;
    })();
  }
  return workerPromise;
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
        reject(new Error('Ghostscript worker: ' + msg.message));
      }
    };
    const onError = (e: ErrorEvent) => {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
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