/* Classic Web Worker hosting Ghostscript-WASM.
 * v4: True Press K. Receives PDF bytes, returns per-page K coverage via the
 * `inkcov` device — the actual K-plate coverage after CMYK separation, the
 * same number a Fiery/RIP densitometer reports. We deliberately do NOT chase
 * APFill's luminance-based "visual K" estimate here; that approach was a
 * cat-and-mouse with errors that only canceled by chance per document.
 *
 * GCR-suppression flags keep RGB images from getting an inflated K plate via
 * aggressive black generation during separation.
 *
 * Protocol:
 *   in:  { type: 'analyze', pdf: Uint8Array, dpi: number }
 *   out: { type: 'result', perPage: Array<{C,M,Y,K}> }     // values 0..1
 *        // C,M,Y are 0 (use MuPDF upstream); K is true plate coverage from inkcov.
 *        { type: 'error', message: string }
 */

self.importScripts('/wasm/gs.js'); // defines `var Module = ...` (a factory)

let modulePromise = null;

function loadModule() {
  if (modulePromise) return modulePromise;
  modulePromise = (async () => {
    // Fetch the .wasm ourselves so Emscripten doesn't try to use a relative URL.
    const wasmResp = await fetch('/wasm/gs.wasm');
    if (!wasmResp.ok) throw new Error('Failed to fetch gs.wasm: ' + wasmResp.status);
    const wasmBinary = new Uint8Array(await wasmResp.arrayBuffer());
    return wasmBinary;
  })();
  return modulePromise;
}

async function makeInstance(captureOut, captureErr) {
  const wasmBinary = await loadModule();
  // `Module` is the factory installed by gs.js
  // eslint-disable-next-line no-undef
  return await Module({
    noInitialRun: true,
    print: captureOut,
    printErr: captureErr,
    instantiateWasm(imports, cb) {
      WebAssembly.instantiate(wasmBinary, imports).then(({ instance }) => cb(instance));
      return {};
    },
  });
}

self.onmessage = async (ev) => {
  const msg = ev.data;
  if (msg.type !== 'analyze') return;
  try {
    const dpi = msg.dpi || 150;
    const out = []; const err = [];
    const mod = await makeInstance(
      (s) => out.push(s),
      (s) => err.push(s)
    );
    mod.FS.writeFile('/in.pdf', msg.pdf);
    const exit = mod.callMain([
      '-dNOPAUSE', '-dBATCH', '-dSAFER', '-dQUIET',
      '-r' + dpi,
      // True Press K: measure per-plate coverage after CMYK separation.
      // GCR-suppression flags keep RGB images from getting an inflated K plate
      // via aggressive black-generation during separation.
      '-sDEVICE=inkcov',
      '-dColorConversionStrategy=/CMYK',
      '-dProcessColorModel=/DeviceCMYK',
      '-sColorConversionStrategyForImages=/LeaveColorUnchanged',
      '-dKPreserve=0',
      '-o', '/cov.txt',
      '/in.pdf',
    ]);
    if (exit !== 0) {
      throw new Error('gs exited ' + exit + ' — stderr: ' + err.join('\n'));
    }
    // Parse inkcov output. Each per-page line:
    //   "  0.00000  0.00000  0.00000  0.00118 CMYK OK"
    // Sometimes inkcov writes to stdout (captured via `print`) instead of the
    // -o file under WASM; check both.
    let covText = '';
    try {
      const bytes = mod.FS.readFile('/cov.txt');
      covText = new TextDecoder('latin1').decode(bytes);
    } catch { /* fall back to stdout */ }
    if (!covText.trim()) covText = out.join('\n');
    const perPage = [];
    const lineRe = /([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+CMYK\s+OK/g;
    let m;
    while ((m = lineRe.exec(covText)) !== null) {
      perPage.push({
        C: parseFloat(m[1]),
        M: parseFloat(m[2]),
        Y: parseFloat(m[3]),
        K: parseFloat(m[4]),
      });
    }
    if (perPage.length === 0) {
      throw new Error('inkcov produced no per-page rows. stdout: ' + out.join('\n').slice(0, 500));
    }
    self.postMessage({ type: 'result', perPage });
  } catch (e) {
    self.postMessage({ type: 'error', message: String((e && e.message) || e) });
  }
};
