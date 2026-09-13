// pdfjs-dist ships no types for its worker entry; the portable build imports it
// to run pdf.js on the main thread (see pdfWorker.local.ts).
declare module 'pdfjs-dist/build/pdf.worker.min.mjs' {
  export const WorkerMessageHandler: unknown;
}
