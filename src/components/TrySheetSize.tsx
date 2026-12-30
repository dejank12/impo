import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useLanguage } from '@/contexts/LanguageContext';
import { fillVars } from '@/lib/exportGuard';
import type { SheetDims, TrialSheets } from '@/lib/trySize';

interface Props {
  /** The size in use, or null while the saved sizes count. */
  size: SheetDims | null;
  trial: TrialSheets | null;
  /** The job does not fit on the typed size on any machine. */
  noFit: boolean;
  onTry: (s: SheetDims) => void;
  onBack: () => void;
}

const MIN = 50;
const MAX = 2000;
const read = (s: string) => parseFloat(s.replace(',', '.'));
const valid = (n: number) => Number.isFinite(n) && n >= MIN && n <= MAX;

/** Type a sheet size and see what the job gives on it, without adding it to a machine (dk, 2026-12-30). */
const TrySheetSize = ({ size, trial, noFit, onTry, onBack }: Props) => {
  const { t } = useLanguage();
  const [w, setW] = useState('');
  const [h, setH] = useState('');
  const [bad, setBad] = useState(false);
  useEffect(() => {
    setW(size ? String(size.width) : '');
    setH(size ? String(size.height) : '');
    setBad(false);
  }, [size]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const s = { width: read(w), height: read(h) };
    if (!valid(s.width) || !valid(s.height)) { setBad(true); return; }
    setBad(false);
    onTry(s);
  };

  const field = (id: string, label: string, value: string, set: (v: string) => void) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs text-muted-foreground">{label}</label>
      <Input id={id} inputMode="decimal" autoComplete="off" className="h-11 w-24 text-base tabular-nums"
        value={value} aria-invalid={bad} onChange={e => { set(e.target.value); setBad(false); }} />
    </div>
  );

  return (
    <section className={`rounded-lg border p-4 space-y-3 ${size ? 'border-primary bg-primary/5' : 'bg-card'}`} data-testid="try-size">
      <div>
        <h3 className="text-sm font-semibold">{t('tryTitle')}</h3>
        <p className="mt-1 max-w-prose text-sm text-muted-foreground">{t('tryLead')}</p>
      </div>
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2" noValidate>
        {field('try-w', `${t('width')} (mm)`, w, setW)}
        {field('try-h', `${t('height')} (mm)`, h, setH)}
        <Button type="submit" variant="outline" className="h-11" data-testid="try-size-go">{t('tryGo')}</Button>
        {size && (
          <Button type="button" variant="outline" className="h-11" onClick={onBack} data-testid="try-size-back">{t('tryBack')}</Button>
        )}
      </form>
      {bad && <Note text={fillVars(t('tryBad'), { min: MIN, max: MAX })} />}
      {size && (
        <div className="space-y-1 text-sm" role="status" data-testid="try-size-status">
          <p className="font-medium">{fillVars(t('tryActive'), { w: size.width, h: size.height })}</p>
          {!!trial?.cut.length && <p className="text-muted-foreground" data-testid="try-cut">{fillVars(t('tryCut'), { devs: trial.cut.map(d => d.name).join(', ') })}</p>}
          {trial?.beyondAll
            ? <Note text={t('tryBeyondAll')} />
            : !!trial?.tooBig.length && <p className="text-muted-foreground">{fillVars(t('tryTooBig'), { devs: trial.tooBig.map(d => d.name).join(', ') })}</p>}
          {noFit && <Note text={t('tryNoFit')} />}
        </div>
      )}
    </section>
  );
};

const Note = ({ text }: { text: string }) => (
  <p className="flex items-start gap-2 text-sm" role="alert">
    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />{text}
  </p>
);

export default TrySheetSize;
