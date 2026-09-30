import { useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { useLanguage } from '@/contexts/useLanguage';
import { fillVars } from '@/lib/exportGuard';
import { applyCatalog, catalogFingerprint, diffCatalog, isEmptyDiff, type PaperField } from '@/lib/paperCatalog';
import type { PaperType } from '@/lib/types';

interface Props {
  papers: PaperType[];
  shop: PaperType[];
  onPapersChange: (p: PaperType[]) => void;
  /** Per-profile key holding the fingerprint this profile last reconciled against. */
  storageKey: string;
}

const readLS = (k: string) => { try { return window.localStorage.getItem(k); } catch { return null; } };
const writeLS = (k: string, v: string) => { try { window.localStorage.setItem(k, v); } catch { /* ignore */ } };

const show = (p: PaperType, f: PaperField): string => {
  const v = p[f];
  return Array.isArray(v) ? [...v].sort().join(' ') : String(v ?? '—');
};

/**
 * Shows up only when the catalogue shipped with this build differs from the
 * one this profile last reconciled with AND the saved list actually differs.
 * The operator ticks what to take over; see src/lib/paperCatalog.ts.
 */
const PaperCatalogNotice = ({ papers, shop, onPapersChange, storageKey }: Props) => {
  const { t } = useLanguage();
  const shopPrint = useMemo(() => catalogFingerprint(shop), [shop]);
  const [seen, setSeen] = useState<string | null>(() => readLS(storageKey));
  useEffect(() => setSeen(readLS(storageKey)), [storageKey]);

  const diff = useMemo(() => diffCatalog(papers, shop), [papers, shop]);
  const empty = isEmptyDiff(diff);

  // A list that already equals the catalogue needs no conversation.
  useEffect(() => {
    if (seen !== shopPrint && empty) { writeLS(storageKey, shopPrint); setSeen(shopPrint); }
  }, [seen, shopPrint, empty, storageKey]);

  const [open, setOpen] = useState(false);
  const allIds = useMemo(() => [...diff.changed.map(c => c.shop.id), ...diff.added.map(p => p.id)], [diff]);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  useEffect(() => { if (open) setTicked(new Set(allIds)); }, [open, allIds]);

  if (seen === shopPrint || empty) return null;

  const settle = () => { writeLS(storageKey, shopPrint); setSeen(shopPrint); setOpen(false); };
  const toggle = (id: string) => setTicked(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 rounded-md border border-sky-500/40 bg-sky-500/5 px-3 py-2 text-sm" data-testid="catalog-banner">
        <RefreshCw className="h-4 w-4 text-sky-600 shrink-0" />
        <span className="flex-1">{fillVars(t('catalogBanner'), { added: diff.added.length, changed: diff.changed.length })}</span>
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}>{t('catalogShow')}</Button>
        <Button size="sm" variant="ghost" onClick={settle}>{t('catalogKeep')}</Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t('catalogTitle')}</DialogTitle>
            <DialogDescription>{t('catalogIntro')}</DialogDescription>
          </DialogHeader>
          {diff.changed.length > 0 && (
            <div className="space-y-1">
              <div className="text-sm font-semibold">{t('catalogChanged')} ({diff.changed.length})</div>
              {diff.changed.map(c => (
                <label key={c.shop.id} className="flex items-start gap-2 rounded border px-2 py-1.5 text-sm cursor-pointer">
                  <Checkbox checked={ticked.has(c.shop.id)} onCheckedChange={() => toggle(c.shop.id)} className="mt-0.5" />
                  <div className="flex-1">
                    <div className="font-medium">{c.shop.name}</div>
                    {c.fields.map(f => (
                      <div key={f} className="font-mono text-xs text-muted-foreground">
                        {f}: {t('catalogYours')} {show(c.mine, f)} → {t('catalogShop')} {show(c.shop, f)}
                      </div>
                    ))}
                  </div>
                </label>
              ))}
            </div>
          )}
          {diff.added.length > 0 && (
            <div className="space-y-1">
              <div className="text-sm font-semibold">{t('catalogAdded')} ({diff.added.length})</div>
              {diff.added.map(p => (
                <label key={p.id} className="flex items-center gap-2 rounded border px-2 py-1.5 text-sm cursor-pointer">
                  <Checkbox checked={ticked.has(p.id)} onCheckedChange={() => toggle(p.id)} />
                  <span className="flex-1">{p.name}</span>
                  <span className="font-mono text-xs text-muted-foreground">{p.weight} g · {p.thickness} mm</span>
                </label>
              ))}
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={settle}>{t('catalogKeep')}</Button>
            <Button onClick={() => { onPapersChange(applyCatalog(papers, shop, ticked)); settle(); }} disabled={ticked.size === 0}>
              {fillVars(t('catalogApply'), { n: ticked.size })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default PaperCatalogNotice;
