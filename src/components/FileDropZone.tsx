import { useRef, useState, type ReactNode } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';

interface FileDropZoneProps {
  /** Called with the dropped or picked file. May be async — pass `busy` while it runs. */
  onFile: (file: File) => void | Promise<void>;
  /** `accept` for the hidden input, e.g. '.pdf' or '.pdf,.xls,.xlsx'. */
  accept: string;
  /** Extensions accepted, lower case and without the dot — used to reject drops. */
  extensions: string[];
  /** Show the working state (the caller owns the actual work). */
  busy?: boolean;
  /** What is happening, e.g. "Reading PDF…". */
  busyLabel?: string;
  title: string;
  hint?: string;
  /** Buttons or badges rendered under the prompt. */
  children?: ReactNode;
}

const formatSize = (bytes: number) => {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} kB`;
  return `${bytes} B`;
};

/**
 * Drop target that doubles as the file picker, with a working state — a big PDF
 * takes seconds to parse and the app used to look frozen while it did.
 */
const FileDropZone = ({
  onFile,
  accept,
  extensions,
  busy = false,
  busyLabel,
  title,
  hint,
  children,
}: FileDropZoneProps) => {
  const { t } = useLanguage();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<{ name: string; size: number } | null>(null);

  const accepted = (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    return extensions.includes(ext);
  };

  const take = (file: File | undefined) => {
    if (!file) return;
    if (!accepted(file)) {
      setError(t('dropWrongType').replace('{types}', extensions.map(e => `.${e}`).join(', ')));
      return;
    }
    setError('');
    setPending({ name: file.name, size: file.size });
    void onFile(file);
  };

  return (
    <div className="space-y-2">
      <div
        role="button"
        tabIndex={0}
        aria-busy={busy}
        onClick={() => !busy && inputRef.current?.click()}
        onKeyDown={e => {
          if (busy) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        // dragover must be prevented too, or the browser just opens the file
        onDragOver={e => {
          e.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragLeave={e => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={e => {
          e.preventDefault();
          setDragging(false);
          if (!busy) take(e.dataTransfer.files?.[0]);
        }}
        className={`relative flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-6 py-7 text-center transition-colors ${
          busy
            ? 'cursor-progress border-primary/40 bg-primary/5'
            : dragging
              ? 'cursor-copy border-primary bg-primary/10'
              : 'cursor-pointer border-border bg-muted/30 hover:border-primary/60 hover:bg-muted/50'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          onChange={e => {
            take(e.target.files?.[0]);
            // let the same file be picked again after a failed read
            e.target.value = '';
          }}
        />

        {busy ? (
          <>
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <div className="text-sm font-medium">{busyLabel ?? t('working')}</div>
            {pending && (
              <div className="font-mono text-xs text-muted-foreground">
                {pending.name} · {formatSize(pending.size)}
              </div>
            )}
            <div className="text-xs text-muted-foreground">{t('workingHint')}</div>
          </>
        ) : (
          <>
            <Upload className={`h-6 w-6 ${dragging ? 'text-primary' : 'text-muted-foreground'}`} />
            <div className="text-sm font-medium">{dragging ? t('dropRelease') : title}</div>
            {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
            {children && (
              <div
                className="mt-1 flex flex-wrap items-center justify-center gap-3"
                // the buttons inside have their own actions
                onClick={e => e.stopPropagation()}
              >
                {children}
              </div>
            )}
          </>
        )}
      </div>

      {error && <div className="text-xs text-destructive">{error}</div>}
    </div>
  );
};

export default FileDropZone;
