/**
 * Points pdf.js at its worker the ordinary way — a separate file served next
 * to the bundle. The portable single-file build swaps this module for
 * `pdfWorker.local.ts` (see vite.config.local.ts), where the worker source is
 * embedded and started from a Blob, since `file://` cannot load a sibling file.
 * Keep the two exports identical.
 */
import type * as PdfjsLib from 'pdfjs-dist';

export async function configurePdfjsWorker(pdfjsLib: typeof PdfjsLib): Promise<void> {
  if (pdfjsLib.GlobalWorkerOptions.workerSrc || pdfjsLib.GlobalWorkerOptions.workerPort) return;
  const workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;
}
