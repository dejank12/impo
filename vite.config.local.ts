import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import { viteSingleFile } from "vite-plugin-singlefile";
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import path from "path";
import { APP_VERSION } from "./src/version";

/**
 * Portable build — ONE self-contained HTML file the shop can copy anywhere and
 * open by double-click, the way ImpoZilla_latest.html works. `npm run build:local`.
 *
 * `file://` refuses fetch/XHR and cannot load a sibling worker file, so
 * everything the app would normally fetch is embedded here:
 *   - MuPDF's 10 MB WASM as base64  → inline <head> script (see embedBinaries)
 *   - pdf.js runs on the main thread  → pdfWorker.local.ts (no worker at all)
 *   - every image                    → data: URL (assetsInlineLimit)
 * and the loaders that consume them are swapped for their `.local.ts` twins.
 * The default `vite.config.ts` (dev server, Lovable) is untouched by this file.
 *
 * Expect ~16 MB: the WASM alone is 13 MB once base64-encoded.
 */

// Date + commit the bundle was built from, so a portable file can say which
// build it is. Never fail the build over a missing git.
function buildStamp(): string {
  let sha = "nogit";
  try {
    sha = execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    // A build from a dirty tree is NOT the commit it names — say so, or the
    // stamp quietly lies about what is in the file.
    //
    // `git status --porcelain` is the wrong check here: with core.autocrlf=true
    // it reports every freshly-rewritten file as modified until something
    // refreshes the stat cache, so a build straight after a commit was stamped
    // dirty when the tree was clean. Refresh first, then ask about tracked
    // files only (an untracked scratch file is not in the bundle).
    try { execSync("git update-index -q --refresh", { stdio: "ignore" }); } catch { /* nothing to refresh */ }
    try {
      execSync("git diff-index --quiet HEAD --", { stdio: "ignore" });
    } catch {
      sha += "+"; // diff-index exits non-zero when tracked files differ
    }
  } catch { /* not a checkout (Lovable's container, a ZIP download) */ }
  return `${new Date().toISOString().slice(0, 10)} ${sha}`;
}

const embedBinaries = (): Plugin => {
  return {
    name: "imposinator-embed-binaries",
    // The WASM cannot travel inside the module bundle: with every dynamic
    // import inlined into one chunk, `import('mupdf')` is no longer lazy and
    // mupdf.js's top-level `await libmupdf_wasm(globalThis.$libmupdf_wasm_Module)`
    // runs at page load — before any app code could set that global. So a
    // classic inline <script> in <head> (which always runs before the deferred
    // module script) decodes the bytes and sets it first.
    transformIndexHtml: {
      order: "pre",
      handler() {
        const b64 = readFileSync(path.join(process.cwd(), "node_modules/mupdf/dist/mupdf-wasm.wasm")).toString("base64");
        const js =
          `(function(){var b=atob(${JSON.stringify(b64)});var u=new Uint8Array(b.length);` +
          `for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);` +
          `globalThis.$libmupdf_wasm_Module={wasmBinary:u.buffer};})();`;
        return [{ tag: "script", attrs: { "data-imposinator": "mupdf-wasm" }, children: js, injectTo: "head-prepend" }];
      },
    },
  };
};

// Mirror the finished file to the sibling ..\imposinator-fork3-builds folder (the fork's own — never the original's)
// (D:\My-Claude-Apps\birograf\imposinator-fork3-builds) — a stable "_latest"
// alias plus a dated, sha-stamped copy per build. Copy failure never fails the build.
const copyToDesktop = (): Plugin => ({
  name: "imposinator-copy-to-desktop",
  closeBundle() {
    const src = path.join(process.cwd(), "dist-local", "index.html");
    const appDir = path.resolve(__dirname, "..", "imposinator-fork3-builds");
    const versionsDir = path.join(appDir, "ImposinatorProof_versions");
    const targets = [
      path.join(appDir, "ImposinatorProof_latest.html"),
      path.join(versionsDir, `ImposinatorProof_v${APP_VERSION}.html`),
    ];
    try { mkdirSync(versionsDir, { recursive: true }); } catch (e) { console.warn("Could not create versions folder:", e); }
    for (const dst of targets) {
      try { copyFileSync(src, dst); console.log(`\n  → copied to ${dst}`); }
      catch (e) { console.warn(`Desktop copy failed (${dst}):`, e); }
    }
    console.log("");
  },
});

export default defineConfig({
  define: { __BUILD_STAMP__: JSON.stringify(buildStamp()) },
  base: "./",
  plugins: [react(), embedBinaries(), // useRecommendedBuildConfig would force assetsInlineLimit back to "everything"
    // (that is what embedded the WASM twice); its other settings are set below.
    viteSingleFile({ removeViteModuleLoader: true, useRecommendedBuildConfig: false }), copyToDesktop()],
  resolve: {
    alias: [
      // Swap the fetch-based loaders for the embedded ones. Regex so both
      // `./mupdfLoader` and `@/lib/mupdfLoader` spellings are caught; the
      // replacement is absolute because Vite applies aliases only once, so a
      // rewritten `@/...` would never see the `@` alias below.
      { find: /^(.*)\/mupdfLoader$/, replacement: path.resolve(__dirname, "src/lib/mupdfLoader.local.ts") },
      { find: /^(.*)\/pdfWorker$/, replacement: path.resolve(__dirname, "src/lib/pdfWorker.local.ts") },
      { find: "@", replacement: path.resolve(__dirname, "./src") },
    ],
  },
  optimizeDeps: { exclude: ["mupdf"] },
  worker: { format: "es" },
  build: {
    outDir: "dist-local",
    target: "esnext",
    // Inline every asset — there is no "next to the file" on file://. Except
    // the .wasm: it is embedded by the <head> prelude above and handed to
    // Emscripten as wasmBinary, so the copy the glue's own
    // `new URL("mupdf-wasm.wasm")` refers to is never fetched. Inlining it too
    // put 13 MB of dead base64 in the file (31 MB instead of 18).
    assetsInlineLimit: (file) => !file.endsWith(".wasm"),
    cssCodeSplit: false,
    chunkSizeWarningLimit: 40000,
    rollupOptions: {
      external: ["fs", "node:fs"],
      output: { inlineDynamicImports: true },
    },
  },
  esbuild: { target: "esnext" },
});
