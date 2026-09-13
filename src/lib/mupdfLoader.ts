/**
 * Loads MuPDF the ordinary way: the Emscripten glue fetches `mupdf-wasm.wasm`
 * from next to the bundle. Fine on a server (dev, Lovable).
 *
 * The portable single-file build (`npm run build:local`) cannot fetch anything
 * — `file://` blocks it — so vite.config.local.ts swaps this module for
 * `mupdfLoader.local.ts`, which carries the WASM inline. Keep the two exports
 * identical.
 */
export type MupdfModule = typeof import('mupdf');

let promise: Promise<MupdfModule> | null = null;

export function loadMupdf(): Promise<MupdfModule> {
  if (!promise) promise = import('mupdf');
  return promise;
}
