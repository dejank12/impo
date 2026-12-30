import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyText, newId } from './plainHttp';

afterEach(() => vi.unstubAllGlobals());

describe('plain http (Mars): no crypto.randomUUID, no clipboard', () => {
  it('still makes unique v4 ids', () => {
    const real = globalThis.crypto;
    vi.stubGlobal('crypto', { getRandomValues: (a: Uint8Array) => real.getRandomValues(a) });
    const ids = Array.from({ length: 200 }, newId);
    expect(new Set(ids).size).toBe(200);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('copies the old way, and says so when it could not', async () => {
    vi.stubGlobal('navigator', {});
    const doc = document as unknown as { execCommand?: (c: string) => boolean };
    doc.execCommand = () => true;
    expect(await copyText('1-2,5')).toBe(true);
    doc.execCommand = () => false;
    expect(await copyText('1-2,5')).toBe(false);
    expect(document.querySelector('textarea')).toBeNull();
    delete doc.execCommand;
  });
});
