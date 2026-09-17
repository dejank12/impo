import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { execSync } from "node:child_process";
import { componentTagger } from "lovable-tagger";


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

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  define: { __BUILD_STAMP__: JSON.stringify(buildStamp()) },
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  optimizeDeps: {
    exclude: ["mupdf"],
  },
  build: {
    target: "esnext",
    rollupOptions: {
      external: ["fs", "node:fs"],
    },
  },
  esbuild: {
    target: "esnext",
  },
}));
