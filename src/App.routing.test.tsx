// @vitest-environment jsdom
// @vitest-environment-options { "url": "file:///D:/My-Claude-Apps/birograf/imposinator-builds/Imposinator_latest.html" }
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { BrowserRouter, HashRouter, Route, Routes } from 'react-router-dom';
import { pickRouter } from './App';

// The portable single-file build is opened from disk. That gave the shop a
// "404 — Oops! Page not found" on launch: BrowserRouter read the pathname
// (/C:/Users/.../Imposinator_latest.html) and matched only "*". This pins the
// failure and the fix, with jsdom placed at exactly such a URL.
const routes = (
  <Routes>
    <Route path="/" element={<main>HOME</main>} />
    <Route path="*" element={<main>404</main>} />
  </Routes>
);

describe('router choice on file://', () => {
  it('jsdom really is at a file:// path', () => {
    expect(window.location.protocol).toBe('file:');
    expect(window.location.pathname).toMatch(/Imposinator_latest\.html$/);
  });

  it('BrowserRouter lands on the 404 route there (the bug)', () => {
    expect(renderToString(<BrowserRouter>{routes}</BrowserRouter>)).toContain('404');
  });

  it('HashRouter lands on the home route (the fix)', () => {
    expect(renderToString(<HashRouter>{routes}</HashRouter>)).toContain('HOME');
  });

  it('App picks HashRouter for file:// and BrowserRouter otherwise', () => {
    expect(pickRouter('file:')).toBe(HashRouter);
    expect(pickRouter('https:')).toBe(BrowserRouter);
    expect(pickRouter('http:')).toBe(BrowserRouter);
  });
});
