// Sewn work: the operator picks or confirms the set sizes before anything is counted by them
// (dk, 2026-12-30). The sets decide which pages share a sheet, so a suggested split is not an answer.
import { AlertTriangle, CheckCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';
import { fillVars } from '@/lib/exportGuard';
import { setPicks, summarizeSizes } from '@/lib/signatureSpread';

interface Props {
  sizes: number[];
  pages: number;
  paperThickness: number;
  confirmed: boolean;
  /** The typed sets are not usable, so there is nothing to confirm yet. */
  blocked: boolean;
  onConfirm: (sizes: number[]) => void;
}

const SetsConfirm = ({ sizes, pages, paperThickness, confirmed, blocked, onConfirm }: Props) => {
  const { t } = useLanguage();
  const now = sizes.join(',');
  const picks = setPicks(pages, paperThickness).filter(p => p.join(',') !== now);
  if (confirmed) return (
    <p className="flex items-center gap-2 text-sm" data-testid="sets-confirmed">
      <CheckCircle className="h-4 w-4 shrink-0 text-success" />
      {fillVars(t('setsConfirmed'), { sets: summarizeSizes(sizes) })}
    </p>
  );
  return (
    <div className="space-y-3 rounded-lg border border-warning/40 bg-warning/5 p-4" data-testid="sets-confirm">
      <p className="flex items-start gap-2 text-sm">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
        <span>{t(blocked ? 'setsFixFirst' : 'setsAsk')}</span>
      </p>
      {!blocked && (
        <Button onClick={() => onConfirm(sizes)} data-testid="sets-confirm-btn">
          {fillVars(t('setsConfirmBtn'), { sets: summarizeSizes(sizes) })}
        </Button>
      )}
      {picks.length > 0 && (
        <div className="space-y-2">
          <div className="text-sm text-muted-foreground">{t('setsOther')}</div>
          <div className="flex flex-wrap gap-2">
            {picks.map(p => (
              <Button key={p.join(',')} variant="outline" onClick={() => onConfirm(p)} data-testid="sets-pick">{summarizeSizes(p)}</Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default SetsConfirm;
