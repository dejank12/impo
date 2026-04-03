import { BindingType } from '@/lib/types';

interface BindingSelectorProps {
  value: BindingType;
  onChange: (v: BindingType) => void;
}

const bindings: { value: BindingType; label: string; desc: string }[] = [
  { value: 'perfect', label: 'Perfect binding', desc: 'Standard glued spine' },
  { value: 'perfect-sawing', label: 'Perfect binding + sawing', desc: 'Glued spine with sawing' },
  { value: 'hardcover', label: 'Hardcover', desc: 'Case binding' },
  { value: 'saddle-stitch', label: 'Saddle stitch', desc: 'Stapled at fold' },
  { value: 'free-bind', label: 'Open binding', desc: 'Loose sheets with cover' },
];

const BindingSelector = ({ value, onChange }: BindingSelectorProps) => (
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
        <div className="font-medium text-sm">{b.label}</div>
        <div className="text-xs text-muted-foreground mt-1">{b.desc}</div>
      </button>
    ))}
  </div>
);

export default BindingSelector;
