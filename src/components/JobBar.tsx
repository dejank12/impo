import { Calculator, CircleDot, FileText, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';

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
}

/**
 * Always visible while scrolling: what the numbers on screen are FOR. The
 * staleness used to live in a banner under the Calculate button, which is
 * exactly where nobody looks after scrolling down to the results.
 */
const JobBar = ({ fileName, trim, pages, bindingLabel, paperName, spine, bleed, cutMarks, status, packing, canCalculate, onCalculate }: Props) => {
  const { t } = useLanguage();
  const tone = status === 'stale'
    ? 'text-destructive'
    : status === 'current' ? 'text-success' : 'text-muted-foreground';
  const statusText = status === 'stale' ? t('jobStale') : status === 'current' ? t('jobCurrent') : t('jobNotCalculated');

  return (
    <div className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75" data-testid="job-bar">
      <div className="container max-w-4xl py-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        {!trim ? (
          <span className="text-muted-foreground">{t('jobNoFile')}</span>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5 font-medium max-w-[16rem] truncate" title={fileName}>
              <FileText className="h-3.5 w-3.5 text-primary shrink-0" />{fileName || '—'}
            </span>
            <span className="font-mono">{trim.w} × {trim.h} mm · {pages} {t('jobPages')}</span>
            <span>{bindingLabel}</span>
            {paperName && <span className="text-muted-foreground">{paperName}</span>}
            {spine !== undefined && <span className="font-mono text-muted-foreground">{t('jobSpine')} {spine.toFixed(2)} mm</span>}
            <span className="font-mono text-muted-foreground">{t('bleed').toLowerCase()} {bleed} · {t('outsideCutMarks').toLowerCase()} {cutMarks} mm</span>
            {packing && (
              <span className="inline-flex items-center gap-1 text-primary max-w-[20rem] truncate" title={packing}>
                <Sparkles className="h-3.5 w-3.5 shrink-0" />{packing}
              </span>
            )}
          </>
        )}
        <span className={`ml-auto inline-flex items-center gap-1.5 font-medium ${tone}`} data-testid="job-status">
          <CircleDot className="h-3.5 w-3.5" />{statusText}
        </span>
        {status === 'stale' && (
          <Button size="sm" className="h-7 gap-1.5" disabled={!canCalculate} onClick={onCalculate}>
            <Calculator className="h-3.5 w-3.5" />{t('calculateImposition')}
          </Button>
        )}
      </div>
    </div>
  );
};

export default JobBar;
