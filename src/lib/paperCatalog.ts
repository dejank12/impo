// The paper list is persisted per profile in localStorage, so a paper dk adds
// or re-measures in defaultData.ts (often from Lovable) never reached anyone
// who had already saved a list: loadPapers returns the saved copy as-is.
//
// The fix is a FINGERPRINT of the shipped catalogue, computed at runtime — no
// version number to remember to bump in Lovable. Each profile remembers the
// fingerprint it last reconciled against; when the shipped one differs, the
// app shows what changed and the operator ticks what to take over. Nothing is
// overwritten silently: a thickness the operator measured themselves is theirs
// until they say otherwise (the unanswered question in the v1.06 handoff).
import type { PaperType } from './types';

const norm = (p: PaperType) => ({
  name: p.name,
  manufacturer: p.manufacturer ?? '',
  weight: p.weight,
  thickness: p.thickness,
  deviceIds: [...(p.deviceIds ?? [])].sort(),
});

/** Stable short hash (FNV-1a) of the catalogue's content, order-sensitive by id. */
export function catalogFingerprint(papers: PaperType[]): string {
  const s = JSON.stringify(papers.map(p => [p.id, norm(p)]));
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export type PaperField = 'name' | 'manufacturer' | 'weight' | 'thickness' | 'deviceIds';

export interface PaperChange {
  mine: PaperType;
  shop: PaperType;
  fields: PaperField[];
}

export interface CatalogDiff {
  /** Shop papers whose id is not in the saved list. */
  added: PaperType[];
  /** Same id, different content. */
  changed: PaperChange[];
}

export function diffCatalog(mine: PaperType[], shop: PaperType[]): CatalogDiff {
  const byId = new Map(mine.map(p => [p.id, p]));
  const added: PaperType[] = [];
  const changed: PaperChange[] = [];
  for (const s of shop) {
    const m = byId.get(s.id);
    if (!m) { added.push(s); continue; }
    const a = norm(m), b = norm(s);
    const fields = (Object.keys(a) as PaperField[]).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
    if (fields.length) changed.push({ mine: m, shop: s, fields });
  }
  return { added, changed };
}

export const isEmptyDiff = (d: CatalogDiff) => d.added.length === 0 && d.changed.length === 0;

/**
 * Take over the ticked shop papers: a changed one is replaced IN PLACE (so the
 * list order and the selection survive), an added one is appended in shop
 * order. Papers the operator created, and anything not ticked, are untouched.
 */
export function applyCatalog(mine: PaperType[], shop: PaperType[], acceptIds: Set<string>): PaperType[] {
  const shopById = new Map(shop.map(p => [p.id, p]));
  const out = mine.map(p => (acceptIds.has(p.id) && shopById.has(p.id) ? { ...shopById.get(p.id)! } : p));
  const have = new Set(mine.map(p => p.id));
  for (const s of shop) if (acceptIds.has(s.id) && !have.has(s.id)) out.push({ ...s });
  return out;
}
