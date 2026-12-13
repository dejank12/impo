import { describe, it, expect } from 'vitest';
import { withRecent, withSaved, withoutJob, withoutSection, MAX_RECENT, type SavedJob } from './savedJobs';

const job = (name: string, pages = 100) => ({
  pdf: { width: 176, height: 250, pages, fileName: `${name}.pdf` },
  binding: 'perfect' as const, paperId: '1', bleed: 3, cutMarks: 3, deviceIds: ['d1'],
  deviceMode: 'duplex' as const, runSize: 500, coverEnabled: false, lamination: 5, mixed: false,
});

describe('saved jobs', () => {
  it('remembers recent jobs newest first, without duplicates, capped', () => {
    let list: SavedJob[] = [];
    list = withRecent(list, job('a'), 1);
    list = withRecent(list, job('b'), 2);
    list = withRecent(list, job('a'), 3);          // reopened: moves to the top, not duplicated
    expect(list.map(j => j.name)).toEqual(['a', 'b']);
    for (let i = 0; i < 20; i++) list = withRecent(list, job(`x${i}`), 10 + i);
    expect(list.length).toBe(MAX_RECENT);
  });

  it('keeps saved jobs apart from the recent list, and replaces one of the same name', () => {
    let list = withRecent([], job('a'), 1);
    list = withSaved(list, job('a'), 'GAMA meki povez', 2);
    list = withSaved(list, job('a', 120), 'GAMA meki povez', 3);
    const saved = list.filter(j => j.pinned);
    expect(saved).toHaveLength(1);
    expect(saved[0].pdf.pages).toBe(120);
    for (let i = 0; i < 20; i++) list = withRecent(list, job(`x${i}`), 10 + i);
    expect(list.filter(j => j.pinned)).toHaveLength(1);   // recent churn never drops a saved job
  });

  it('deletes by id', () => {
    const list = withSaved([], job('a'), 'A', 1);
    expect(withoutJob(list, list[0].id)).toEqual([]);
  });

  it('clears one section and leaves the other', () => {
    let list = withSaved([], job('a'), 'A', 1);
    list = withRecent(list, job('b'), 2);
    list = withRecent(list, job('c'), 3);
    expect(withoutSection(list, false).map(j => j.name)).toEqual(['A']);           // recent cleared, saved stays
    expect(withoutSection(list, true).every(j => !j.pinned)).toBe(true);           // saved cleared, recent stay
    expect(withoutSection(list, true)).toHaveLength(2);
  });
});
