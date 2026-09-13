/**
 * Portable-build variant of mupdfLoader.ts (swapped in by vite.config.local.ts).
 *
 * The 10 MB `mupdf-wasm.wasm` is embedded as base64 in an inline <head> script
 * that the build injects (embedBinaries in vite.config.local.ts). That script
 * sets `globalThis["$libmupdf_wasm_Module"] = { wasmBinary }` — the hook MuPDF's
 * own wrapper passes verbatim to the Emscripten factory — BEFORE the module
 * bundle runs. It has to be that early: in a single-file build every dynamic
 * import is inlined, so mupdf.js's top-level `await` executes at page load,
 * not when Color Whisperer first needs it. A `wasmBinary` there short-circuits
 * the fetch that `file://` would refuse.
 */
export type MupdfModule = typeof import('mupdf');

let promise: Promise<MupdfModule> | null = null;

export function loadMupdf(): Promise<MupdfModule> {
  if (!promise) {
    if (!(globalThis as Record<string, unknown>)['$libmupdf_wasm_Module']) {
      return Promise.reject(new Error(
        'Portable build without the embedded MuPDF prelude — was index.html produced by vite.config.local.ts?'
      ));
    }
    promise = import('mupdf');
  }
  return promise;
}
