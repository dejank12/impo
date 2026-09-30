import { useCallback, useRef, useState } from 'react';
import { AlertTriangle, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useLanguage } from '@/contexts/LanguageContext';
import { fillVars, type GuardIssue } from '@/lib/exportGuard';

/**
 * The gate in front of every download. `guard(issues, go, okDetail)`:
 * no issues → run `go` straight away and say what was checked; otherwise show
 * the issues and run `go` only on "Export anyway". Returns true if `go` ran
 * (or was allowed to run), so a caller can chain a post-write check.
 */
export function useExportGuard() {
  const { t } = useLanguage();
  const [issues, setIssues] = useState<GuardIssue[] | null>(null);
  const pending = useRef<{ go: () => void | Promise<void>; resolve: (ran: boolean) => void } | null>(null);

  const guard = useCallback((found: GuardIssue[], go: () => void | Promise<void>, okDetail?: string): Promise<boolean> => {
    if (found.length === 0) {
      return Promise.resolve(go()).then(() => {
        if (okDetail) toast.success(fillVars(t('guardOk'), { detail: okDetail }));
        return true;
      });
    }
    return new Promise<boolean>(resolve => {
      pending.current = { go, resolve };
      setIssues(found);
    });
  }, [t]);

  const close = (run: boolean) => {
    const p = pending.current;
    pending.current = null;
    setIssues(null);
    if (!p) return;
    if (run) Promise.resolve(p.go()).then(() => p.resolve(true));
    else p.resolve(false);
  };

  const errors = issues?.filter(i => i.level === 'error') ?? [];
  const warns = issues?.filter(i => i.level === 'warn') ?? [];
  const line = (i: GuardIssue, k: number) => (
    <li key={k} className="text-sm leading-snug">{fillVars(t(i.key), i.vars)}</li>
  );

  const dialog = (
    <AlertDialog open={issues !== null} onOpenChange={o => { if (!o) close(false); }}>
      <AlertDialogContent className="max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle>{t('guardTitle')}</AlertDialogTitle>
          <AlertDialogDescription>{t('guardIntro')}</AlertDialogDescription>
        </AlertDialogHeader>
        {errors.length > 0 && (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3" data-guard="errors">
            <div className="flex items-center gap-2 text-sm font-semibold text-destructive mb-1">
              <XCircle className="h-4 w-4" /> {t('guardErrors')} ({errors.length})
            </div>
            <ul className="list-disc pl-5 space-y-1">{errors.map(line)}</ul>
          </div>
        )}
        {warns.length > 0 && (
          <div className="rounded-md border border-amber-500/40 bg-amber-500/5 p-3" data-guard="warnings">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-600 mb-1">
              <AlertTriangle className="h-4 w-4" /> {t('guardWarnings')} ({warns.length})
            </div>
            <ul className="list-disc pl-5 space-y-1">{warns.map(line)}</ul>
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => close(false)}>{t('guardCancel')}</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => close(true)}
            className={errors.length ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90' : undefined}
          >
            {t('guardExportAnyway')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return { guard, dialog };
}
