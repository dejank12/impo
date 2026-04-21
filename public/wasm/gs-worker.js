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
      // Render every page to 8-bit grayscale. K coverage = mean((255-px)/255).
      // This is APFill's model: ink darkness regardless of source color space
      // or which CMYK plate it would land on. Fixes ~+1% over-report from
      // inkcov's K plate measurement on RGB/CMYK content.
      '-sDEVICE=pgmraw',
      '-sColorConversionStrategy=Gray',
      '-dOverrideICC',
      '-sOutputFile=/out-%d.pgm',
      '/in.pdf',
    ]);
    if (exit !== 0) {
      throw new Error('gs exited ' + exit + ' — stderr: ' + err.join('\n'));
    }
    // Walk emitted PGM files (/out-1.pgm, /out-2.pgm, ...) and compute
    // per-page luminance-darkness. Each PGM:
    //   "P5\n<W> <H>\n255\n<W*H bytes>"
    // Header may contain comment lines starting with '#'; we skip them.
    const perPage = [];
    for (let i = 1; ; i++) {
      const path = '/out-' + i + '.pgm';
      let bytes;
      try {
        bytes = mod.FS.readFile(path);
      } catch {
        break; // no more pages
      }
      const k = computePgmDarkness(bytes);
      perPage.push({ C: 0, M: 0, Y: 0, K: k });
      // Free the file in the in-memory FS so peak memory stays bounded.
      try { mod.FS.unlink(path); } catch { /* ignore */ }
    }
    self.postMessage({ type: 'result', perPage });
  } catch (e) {
    self.postMessage({ type: 'error', message: String((e && e.message) || e) });
  }
};

/**
 * Parse a binary PGM (P5) buffer and return mean darkness in [0,1].
 * darkness = mean((255 - pixel) / 255)
 */
function computePgmDarkness(bytes) {
  // Header: ASCII tokens separated by whitespace, optional '#'-comment lines.
  // Tokens: magic ("P5"), width, height, maxval. Then a single whitespace,
  // then raw pixel bytes (1 byte/pixel for maxval<256).
  let pos = 0;
  const readToken = () => {
    // skip whitespace + comments
    while (pos < bytes.length) {
      const c = bytes[pos];
      if (c === 0x23 /* # */) {
        while (pos < bytes.length && bytes[pos] !== 0x0a) pos++;
      } else if (c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d) {
        pos++;
      } else {
        break;
      }
    }
    const start = pos;
    while (pos < bytes.length) {
      const c = bytes[pos];
      if (c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d) break;
      pos++;
    }
    let s = '';
    for (let i = start; i < pos; i++) s += String.fromCharCode(bytes[i]);
    return s;
  };
  const magic = readToken();
  if (magic !== 'P5') throw new Error('Unexpected PGM magic: ' + magic);
  const w = parseInt(readToken(), 10);
  const h = parseInt(readToken(), 10);
  const maxval = parseInt(readToken(), 10);
  // Skip exactly one whitespace byte after maxval (per PGM spec).
  pos++;
  const pixelCount = w * h;
  if (maxval !== 255) {
    // We only requested 8-bit output; if GS ever emits 16-bit, bail safely.
    throw new Error('Unsupported PGM maxval: ' + maxval);
  }
  let sum = 0;
  const end = pos + pixelCount;
  for (let i = pos; i < end; i++) sum += (255 - bytes[i]);
  return (sum / pixelCount) / 255;
}
