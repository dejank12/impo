/* Classic Web Worker hosting Ghostscript-WASM.
 * Receives PDF bytes, returns per-page K coverage via the `inkcov` device.
 *
 * Protocol:
 *   in:  { type: 'analyze', pdf: Uint8Array, dpi: number }
 *   out: { type: 'result', perPage: Array<{C,M,Y,K}> }     // values 0..1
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
      // Suppress GCR/UCR so RGB greys don't get pumped into the K plate.
      // Without these flags, GS uses its default sRGB->SWOP CMYK conversion
      // which adds substantial K under any darker RGB pixel — over-reporting
      // K vs APFill's luminance model on RGB-encoded "BW" scans.
      '-dColorConversionStrategy=/CMYK',
      '-dProcessColorModel=/DeviceCMYK',
      '-sColorConversionStrategyForImages=/LeaveColorUnchanged',
      '-dKPreserve=0',
      '-dBlackPtComp=0',
      '-dRenderIntent=1',
      '-sDEVICE=inkcov',
      '-sOutputFile=/cov.txt',
      '/in.pdf',
    ]);
    if (exit !== 0) {
      throw new Error('gs exited ' + exit + ' — stderr: ' + err.join('\n'));
    }
    const txt = mod.FS.readFile('/cov.txt', { encoding: 'utf8' });
    // Each page: " 0.00000  0.00000  0.00000  0.00118 CMYK OK"
    const perPage = [];
    for (const line of txt.split('\n')) {
      const m = line.match(/\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+CMYK/);
      if (m) {
        perPage.push({
          C: parseFloat(m[1]),
          M: parseFloat(m[2]),
          Y: parseFloat(m[3]),
          K: parseFloat(m[4]),
        });
      }
    }
    self.postMessage({ type: 'result', perPage });
  } catch (e) {
    self.postMessage({ type: 'error', message: String((e && e.message) || e) });
  }
};
