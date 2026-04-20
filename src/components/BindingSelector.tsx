import { BindingType } from '@/lib/types';
import { useLanguage } from '@/contexts/LanguageContext';
import { TranslationKey } from '@/lib/translations';

interface BindingSelectorProps {
  value: BindingType;
  onChange: (v: BindingType) => void;
}

const bindings: { value: BindingType; labelKey: TranslationKey; descKey: TranslationKey }[] = [
  { value: 'perfect', labelKey: 'perfect', descKey: 'perfectDesc' },
  { value: 'perfect-sawing', labelKey: 'perfectSawing', descKey: 'perfectSawingDesc' },
  { value: 'hardcover', labelKey: 'hardcover', descKey: 'hardcoverDesc' },
  { value: 'saddle-stitch', labelKey: 'saddleStitch', descKey: 'saddleStitchDesc' },
  { value: 'free-bind', labelKey: 'freeBind', descKey: 'freeBindDesc' },
  { value: 'spiral', labelKey: 'spiral', descKey: 'spiralDesc' },
];

const BindingSelector = ({ value, onChange }: BindingSelectorProps) => {
  const { t } = useLanguage();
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
