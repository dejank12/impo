import { Calculator, FilePlus2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';
import { fillVars } from '@/lib/exportGuard';
import { useState } from 'react';
import ConfirmDialog from '@/components/ConfirmDialog';

interface Props {
  fileName?: string;
  trim?: { w: number; h: number };
  pages?: number;
  bindingLabel: string;
  paperName?: string;
  spine?: number;
  bleed: number;
  cutMarks: number;
  status: 'none' | 'current' | 'stale';
  /** One line describing an applied packing option, if any. */
  packing?: string | null;
  canCalculate: boolean;
  onCalculate: () => void;
  /** Clears the PDF and the results; the settings stay. */
  onNewJob: () => void;
}

/**
 * The job's title (Imposinator Proof, v4.0): the file name set large, one
 * plain sentence of what it is under it. It used to be a strip of separate
 * chips repeating the file card and the settings; now it is said once, here.
 * Results follow every change, so "stale" only shows when a run is missing.
 */
const JobBar = ({ fileName, trim, pages, bindingLabel, paperName, spine, bleed, cutMarks, status, canCalculate, onCalculate, onNewJob }: Props) => {
  const [askNew, setAskNew] = useState(false);
  const { t } = useLanguage();
  if (!trim) return null;
  const title = (fileName || t('jobNoFile')).replace(/\.pdf$/i, '');
  const extra = [
    paperName,
    spine !== undefined ? `${t('jobSpine')} ${spine.toFixed(2)} mm` : '',
    `${t('bleed').toLowerCase()} ${bleed} mm`,
    `${t('outsideCutMarks').toLowerCase()} ${cutMarks} mm`,
  ].filter(Boolean).join(', ');

  return (
    <header className="flex flex-wrap items-end gap-x-6 gap-y-2" data-testid="job-bar">
      <ConfirmDialog open={askNew} title={t('newJob')} body={t('newJobQ')} yes={t('newJob')} onYes={onNewJob} onClose={() => setAskNew(false)} />
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-2xl font-semibold leading-tight" title={fileName}>{title}</h2>
        <p className="text-sm text-muted-foreground">
          <span className="font-mono text-foreground">{fillVars(t('jobMeta'), { w: trim.w, h: trim.h, pages: pages ?? 0, binding: bindingLabel.toLowerCase() })}</span>
          {extra && <>, {extra}</>}
        </p>
      </div>
      {status === 'stale' && (
        <Button size="sm" className="gap-1.5" disabled={!canCalculate} onClick={onCalculate} data-testid="job-status">
          {canCalculate ? <RefreshCw className="h-3.5 w-3.5" /> : <Calculator className="h-3.5 w-3.5" />}{t('calculateImposition')}
        </Button>
      )}
      <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setAskNew(true)} data-testid="new-job">
        <FilePlus2 className="h-3.5 w-3.5" />{t('newJob')}
      </Button>
    </header>
  );
};

export default JobBar;
