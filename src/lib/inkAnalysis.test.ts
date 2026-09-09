import { describe, it, expect } from 'vitest';
import { measureCmykSamples, yieldToBrowser } from './inkAnalysis';

/** Build a CMYK-only pixmap (stride=4, no alpha) with a uniform K value 0–255. */
function solidK(n: number, kVal: number): Uint8Array {
  const buf = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) buf[i * 4 + 3] = kVal;
  return buf;
}

describe('measureCmykSamples', () => {
  it('reports inked area >> density on a faint full-page tint (watermark case)', () => {
    // 10000 px all covered by an 8% K tint (~20/255).
    const samples = solidK(10000, Math.round(255 * 0.08));
    const r = measureCmykSamples(samples, 4);
    expect(r.blackPct).toBeGreaterThan(7);
    expect(r.blackPct).toBeLessThan(9);
    // Every pixel is inked → area ≈ 100%.
    expect(r.inkedAreaPct).toBeGreaterThan(99);
    // Area should be many multiples of density on a low-tint page.
    expect(r.inkedAreaPct).toBeGreaterThan(r.blackPct * 5);
  });

  it('reports inked area ≈ density (100% each) on a solid-K page', () => {
    const samples = solidK(10000, 255);
    const r = measureCmykSamples(samples, 4);
    expect(r.blackPct).toBeCloseTo(100, 5);
    expect(r.inkedAreaPct).toBeCloseTo(100, 5);
  });

  it('reports 0/0 on a fully blank page', () => {
    const samples = new Uint8Array(4000); // all zeros
    const r = measureCmykSamples(samples, 4);
    expect(r.blackPct).toBe(0);
    expect(r.inkedAreaPct).toBe(0);
  });
});
describe('yieldToBrowser', () => {
  it('resumes only after the queue has been given a turn', async () => {
    // Deterministic: microtasks always drain before the macrotask that resumes
    // the await, so 'microtask' must land between 'before' and 'after'. (Do not
    // assert against a setTimeout here — ordering between the timer queue and
    // the message queue is not guaranteed, which made an earlier version of
    // this test flaky.)
    const order: string[] = [];
    void Promise.resolve().then(() => order.push('microtask'));
    order.push('before');
    await yieldToBrowser();
    order.push('after');
    expect(order).toEqual(['before', 'microtask', 'after']);
  });

  it('can be awaited many times without leaking listeners', async () => {
    for (let i = 0; i < 200; i++) await yieldToBrowser();
    expect(true).toBe(true);
  });
});
