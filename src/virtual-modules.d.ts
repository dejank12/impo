// Provided only by vite.config.local.ts (the portable single-file build).
// The `.local.ts` loader that imports it is never reached by the normal build,
// but it still has to typecheck.
declare module 'virtual:pdfjs-worker-source' {
  const source: string;
  export default source;
}
