// Saved and recent jobs (Imposinator Easy, v3.0). A job is the settings that
// answer "how do I print this", not the PDF itself — the file's bytes are
// never stored, only its size and page count, so a reopened job calculates
// at once and the PDF can be dropped again for the white-margin check.
import type { BindingType, DeviceMode } from './types';

export interface SavedJob {
  id: string;
  name: string;
  savedAt: number;
  /** true = kept by the user; false = remembered automatically (recent). */
  pinned: boolean;
  pdf: { width: number; height: number; pages: number; fileName?: string };
  binding: BindingType;
  paperId: string;
  bleed: number;
  cutMarks: number;
  deviceIds: string[];
  deviceMode: DeviceMode;
  runSize: number;
  coverEnabled: boolean;
  lamination: number;
  mixed: boolean;
}

const KEY = 'easy-jobs';
export const MAX_RECENT = 8;

export function readJobs(): SavedJob[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}

function writeJobs(jobs: SavedJob[]) {
  try { localStorage.setItem(KEY, JSON.stringify(jobs)); } catch { /* private mode */ }
}

/** Same file and size = the same job; a recent entry is updated, not duplicated. */
const sameJob = (a: SavedJob['pdf'], b: SavedJob['pdf']) =>
  a.width === b.width && a.height === b.height && a.pages === b.pages && (a.fileName ?? '') === (b.fileName ?? '');

/** Pure: the list after remembering `job` as recent (pinned jobs are left alone). */
export function withRecent(jobs: SavedJob[], job: Omit<SavedJob, 'id' | 'savedAt' | 'pinned' | 'name'>, now = Date.now()): SavedJob[] {
  const rest = jobs.filter(j => j.pinned || !sameJob(j.pdf, job.pdf));
  const name = job.pdf.fileName?.replace(/\.pdf$/i, '') || `${job.pdf.width} × ${job.pdf.height}, ${job.pdf.pages} pp`;
  const recent: SavedJob = { ...job, id: `r-${now}`, savedAt: now, pinned: false, name };
  const recents = [recent, ...rest.filter(j => !j.pinned)].slice(0, MAX_RECENT);
  return [...rest.filter(j => j.pinned), ...recents];
}

/** Pure: the list after keeping `job` under `name` (replaces a saved job of the same name). */
export function withSaved(jobs: SavedJob[], job: Omit<SavedJob, 'id' | 'savedAt' | 'pinned' | 'name'>, name: string, now = Date.now()): SavedJob[] {
  const kept: SavedJob = { ...job, id: `s-${now}`, savedAt: now, pinned: true, name };
  return [kept, ...jobs.filter(j => !(j.pinned && j.name === name))];
}

export const withoutJob = (jobs: SavedJob[], id: string) => jobs.filter(j => j.id !== id);

export function rememberRecent(job: Omit<SavedJob, 'id' | 'savedAt' | 'pinned' | 'name'>) {
  const next = withRecent(readJobs(), job);
  writeJobs(next);
  return next;
}
export function saveJob(job: Omit<SavedJob, 'id' | 'savedAt' | 'pinned' | 'name'>, name: string) {
  const next = withSaved(readJobs(), job, name);
  writeJobs(next);
  return next;
}
/** Clear one section: the saved jobs (pinned) or the recent ones. */
export const withoutSection = (jobs: SavedJob[], pinned: boolean) => jobs.filter(j => j.pinned !== pinned);
export function clearJobs(pinned: boolean) {
  const next = withoutSection(readJobs(), pinned);
  writeJobs(next);
  return next;
}
export function deleteJob(id: string) {
  const next = withoutJob(readJobs(), id);
  writeJobs(next);
  return next;
}
