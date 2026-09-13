/**
 * Portable-build variant of pdfWorker.ts (swapped in by vite.config.local.ts).
 *
 * No Web Worker at all. The first portable build started the worker from a
 * Blob URL and handed it to pdf.js as `workerPort`; opened from disk the worker
 * never answered, and because pdf.js only falls back to its main-thread path
 * for a worker IT created, `getDocument()` waited forever — the drop zone sat on
 * "Reading the PDF…" for a 144 kB file.
 *
 * pdf.js has a documented escape hatch for exactly this: if
 * `globalThis.pdfjsWorker.WorkerMessageHandler` exists, it runs the worker code
 * on the main thread ("Setting up fake worker" in the console) and never
 * touches `workerSrc`/`workerPort`. The worker module is bundled inline like
 * everything else, so nothing is fetched and nothing depends on the origin.
 * Imposinator only asks pdf.js for page counts and page boxes — MuPDF does the
 * heavy rendering — so the main thread is a fine place for it.
 */
import type * as PdfjsLib from 'pdfjs-dist';
import * as pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs';

export async function configurePdfjsWorker(_pdfjsLib: typeof PdfjsLib): Promise<void> {
  const g = globalThis as { pdfjsWorker?: unknown };
  if (!g.pdfjsWorker) g.pdfjsWorker = pdfjsWorker;
}
