import { useEffect, useState, type KeyboardEvent } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface NumberInputProps {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
  unit?: string;
  /** Typed values go to the nearest step as well (whole folded sheets, for one). */
  snap?: boolean;
}

const NumberInput = ({ value, onChange, min = 0, max = 100, step = 1, label, unit = 'mm', snap = false }: NumberInputProps) => {
  // Keep a local string draft so users can clear the field, type "0.", or type
  // decimals mid-entry without every keystroke being clamped/parsed.
  const [draft, setDraft] = useState<string>(String(value));
  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const clamp = (v: number) => Math.max(min, Math.min(max, snap ? Math.round(v / step) * step : v));
  const dec = () => {
    const next = clamp(value - step);
    setDraft(String(next));
    onChange(next);
  };
  const inc = () => {
    const next = clamp(value + step);
    setDraft(String(next));
    onChange(next);
  };

  const commit = () => {
    const parsed = parseFloat(draft);
    if (Number.isFinite(parsed)) {
      const next = clamp(parsed);
      setDraft(String(next));
      if (next !== value) onChange(next);
    } else {
      // Invalid / empty draft: revert to the last committed value.
      setDraft(String(value));
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commit();
      (e.target as HTMLInputElement).blur();
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      {label && <label className="text-sm font-medium text-foreground">{label}</label>}
      <div className="flex items-center gap-1">
        <Button variant="outline" size="icon" className="h-9 w-9 shrink-0" onClick={dec}>
          <Minus className="h-3.5 w-3.5" />
        </Button>
        <div className="relative">
          <Input
            type="number"
            className="h-9 w-24 text-center font-mono pr-8"
            value={draft}
            min={min}
            max={max}
            step={step}
            onChange={e => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={onKeyDown}
          />
          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-mono">{unit}</span>
        </div>
        <Button variant="outline" size="icon" className="h-9 w-9 shrink-0" onClick={inc}>
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
};

export default NumberInput;
