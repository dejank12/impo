// Light / dark, the same pair as ImpoZilla (its App.tsx readTheme/applyTheme):
// dark = shadcn/Tailwind zinc, light = Fluent 2. The tokens live in index.css.
export type Theme = 'dark' | 'light';
const THEME_KEY = 'imposinator-theme';

export function readTheme(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

/** Synchronous, so the SVG sheet drawings already read the new tokens on the next render. */
export function applyTheme(t: Theme) {
  if (typeof document === 'undefined') return;
  const el = document.documentElement;
  el.classList.toggle('dark', t === 'dark');
  el.dataset.theme = t;
}

export function saveTheme(t: Theme) {
  try {
    localStorage.setItem(THEME_KEY, t);
  } catch {
    /* private mode: the choice lives for the session */
  }
}
