import { useState } from 'react';
import { FolderOpen, Save, Star, Clock, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useLanguage } from '@/contexts/LanguageContext';
import type { SavedJob } from '@/lib/savedJobs';
import { fillVars } from '@/lib/exportGuard';
import ConfirmDialog from '@/components/ConfirmDialog';

interface Props {
  jobs: SavedJob[];
  canSave: boolean;
  defaultName: string;
  onLoad: (job: SavedJob) => void;
  onSave: (name: string) => void;
  onDelete: (id: string) => void;
  onClear: (pinned: boolean) => void;
}

/** Saved and recent jobs, one click to reopen (v3.0). */
type Ask = { title: string; body: string; yes: string; run: () => void } | null;

const JobsPicker = ({ jobs, canSave, defaultName, onLoad, onSave, onDelete, onClear }: Props) => {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [name, setName] = useState('');
  const [ask, setAsk] = useState<Ask>(null);
  const saved = jobs.filter(j => j.pinned);
  const recent = jobs.filter(j => !j.pinned);

  const row = (j: SavedJob) => (
    <div key={j.id} className="group flex items-center gap-1">
      <button
        type="button"
        className="flex-1 min-w-0 rounded-md px-2 py-1.5 text-left hover:bg-muted"
        onClick={() => { onLoad(j); setOpen(false); }}
        data-testid="job-item"
      >
        <div className="truncate text-sm font-medium">{j.name}</div>
        <div className="truncate text-xs text-muted-foreground font-mono">
          {j.pdf.width} × {j.pdf.height} · {j.pdf.pages} {t('jobPages')} · {t(BINDING_KEY[j.binding])}
        </div>
      </button>
      <Button variant="ghost" size="icon" className="h-7 w-7 opacity-40 group-hover:opacity-100 focus-visible:opacity-100" title={t('jobsDelete')}
        aria-label={`${t('jobsDelete')}: ${j.name}`} data-testid="job-delete"
        onClick={() => setAsk({ title: t('jobsDelete'), body: fillVars(t('jobsDeleteQ'), { name: j.name }), yes: t('jobsDelete'), run: () => onDelete(j.id) })}>
        <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
      </Button>
    </div>
  );

  return (
    <div className="flex gap-2">
      <ConfirmDialog open={!!ask} title={ask?.title ?? ''} body={ask?.body ?? ''} yes={ask?.yes ?? ''} onYes={() => ask?.run()} onClose={() => setAsk(null)} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="flex-1 justify-start gap-2" data-testid="jobs-open">
            <FolderOpen className="h-4 w-4" />
            {t('jobsOpen')}
            {jobs.length > 0 && <span className="ml-auto text-xs text-muted-foreground">{jobs.length}</span>}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-80 p-2 max-h-[70vh] overflow-y-auto">
          {jobs.length === 0 && <div className="p-2 text-sm text-muted-foreground">{t('jobsEmpty')}</div>}
          {saved.length > 0 && (
            <>
              <div className="flex items-center gap-1.5 px-2 pt-1 pb-1 text-xs font-semibold text-muted-foreground"><Star className="h-3 w-3" />{t('jobsSaved')}
                <button type="button" className="ml-auto font-normal underline hover:text-foreground" data-testid="jobs-clear-saved"
                  onClick={() => setAsk({ title: t('jobsClearSavedT'), body: fillVars(t('jobsClearSavedQ'), { n: saved.length }), yes: t('jobsClear'), run: () => onClear(true) })}>{t('jobsClear')}</button></div>
              {saved.map(row)}
            </>
          )}
          {recent.length > 0 && (
            <>
              <div className="flex items-center gap-1.5 px-2 pt-2 pb-1 text-xs font-semibold text-muted-foreground"><Clock className="h-3 w-3" />{t('jobsRecent')}
                <button type="button" className="ml-auto font-normal underline hover:text-foreground" data-testid="jobs-clear-recent"
                  onClick={() => setAsk({ title: t('jobsClearRecentT'), body: fillVars(t('jobsClearRecentQ'), { n: recent.length }), yes: t('jobsClear'), run: () => onClear(false) })}>{t('jobsClear')}</button></div>
              {recent.map(row)}
            </>
          )}
        </PopoverContent>
      </Popover>

      <Popover open={saveOpen} onOpenChange={o => { setSaveOpen(o); if (o) setName(defaultName); }}>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="gap-2" disabled={!canSave} data-testid="jobs-save">
            <Save className="h-4 w-4" />
            {t('jobsSave')}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72 space-y-2">
          <div className="text-sm font-medium">{t('jobsSaveAs')}</div>
          <Input value={name} onChange={e => setName(e.target.value)} autoFocus
            onKeyDown={e => { if (e.key === 'Enter' && name.trim()) { onSave(name.trim()); setSaveOpen(false); } }}
            data-testid="jobs-name" />
          <Button size="sm" className="w-full" disabled={!name.trim()} onClick={() => { onSave(name.trim()); setSaveOpen(false); }} data-testid="jobs-save-confirm">
            {t('jobsSave')}
          </Button>
        </PopoverContent>
      </Popover>
    </div>
  );
};

const BINDING_KEY = {
  'perfect': 'perfect', 'perfect-sawing': 'perfectSawing', 'hardcover': 'hardcover',
  'saddle-stitch': 'saddleStitch', 'free-bind': 'freeBind', 'spiral': 'spiral', 'cut-flat': 'cutFlat',
} as const;

export default JobsPicker;
