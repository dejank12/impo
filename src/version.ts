// Single source of truth for the app version — the same arrangement ImpoZilla
// uses. Bump it on every meaningful change and add a matching CHANGELOG.md
// entry. It drives (a) the badge in the app header and (b) the versioned
// portable build on the Desktop (Imposinator_v<APP_VERSION>.html).
export const APP_VERSION = '1.01';

/**
 * When this bundle was built, and from which commit. Injected by both Vite
 * configs; 'dev' while the dev server is running. The version alone cannot
 * answer "is the file on my Desktop the newest one" — a stale portable build
 * carries the same version number as a fresh one.
 */
export const BUILD_STAMP: string =
  typeof __BUILD_STAMP__ === 'string' ? __BUILD_STAMP__ : 'dev';
