/**
 * Portable-build variant of pdfWorker.ts (swapped in by vite.config.local.ts).
 *
 * The worker's source is embedded by the build (`virtual:pdfjs-worker-source`)
 * and started from a Blob URL, which a `file://` page is allowed to do. pdf.js
 * then talks to it through `workerPort` instead of loading `workerSrc`.
 */
import type * as PdfjsLib from 'pdfjs-dist';
import workerSource from 'virtual:pdfjs-worker-source';

export async function configurePdfjsWorker(pdfjsLib: typeof PdfjsLib): Promise<void> {
  if (pdfjsLib.GlobalWorkerOptions.workerPort) return;
  const blob = new Blob([workerSource], { type: 'text/javascript' });
  pdfjsLib.GlobalWorkerOptions.workerPort = new Worker(URL.createObjectURL(blob), { type: 'module' });
}
