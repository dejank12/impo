import { BindingType } from '@/lib/types';
import { useLanguage } from '@/contexts/LanguageContext';
import { TranslationKey } from '@/lib/translations';

interface BindingSelectorProps {
  value: BindingType;
  onChange: (v: BindingType) => void;
  /** One row of buttons, the description as a tooltip (Colorzilla, v4.11). */
  compact?: boolean;
}

const bindings: { value: BindingType; labelKey: TranslationKey; descKey: TranslationKey }[] = [
  { value: 'perfect', labelKey: 'perfect', descKey: 'perfectDesc' },
  { value: 'perfect-sawing', labelKey: 'perfectSawing', descKey: 'perfectSawingDesc' },
  { value: 'hardcover', labelKey: 'hardcover', descKey: 'hardcoverDesc' },
  { value: 'saddle-stitch', labelKey: 'saddleStitch', descKey: 'saddleStitchDesc' },
  { value: 'free-bind', labelKey: 'freeBind', descKey: 'freeBindDesc' },
  { value: 'spiral', labelKey: 'spiral', descKey: 'spiralDesc' },
  { value: 'cut-flat', labelKey: 'cutFlat', descKey: 'cutFlatDesc' },
];

const BindingSelector = ({ value, onChange, compact = false }: BindingSelectorProps) => {
  const { t } = useLanguage();
  if (compact) return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('bindingType')} data-testid="binding-row">
      {bindings.map(b => (
        <button
          key={b.value}
          type="button"
          role="radio"
          aria-checked={value === b.value}
          title={t(b.descKey)}
          onClick={() => onChange(b.value)}
          className={`h-10 rounded-md border px-4 text-sm font-medium transition-colors ${
            value === b.value
              ? 'border-primary bg-primary/10 text-foreground'
              : 'border-border text-muted-foreground hover:border-muted-foreground/40 hover:text-foreground'
          }`}
        >
          {t(b.labelKey)}
        </button>
      ))}
    </div>
  );
  return (
    <div className="grid grid-cols-2 gap-3">
      {bindings.map(b => (
        <button
          key={b.value}
          onClick={() => onChange(b.value)}
          className={`rounded-lg border-2 p-4 text-left transition-all ${
            value === b.value
              ? 'border-primary bg-primary/5'
              : 'border-border hover:border-muted-foreground/30'
          }`}
        >
          <div className="font-medium text-sm">{t(b.labelKey)}</div>
          <div className="text-xs text-muted-foreground mt-1">{t(b.descKey)}</div>
        </button>
      ))}
    </div>
  );
};

export default BindingSelector;
