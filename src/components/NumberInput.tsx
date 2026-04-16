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
}

const NumberInput = ({ value, onChange, min = 0, max = 100, step = 1, label, unit }: NumberInputProps) => {
  const u = unit ?? 'mm';
  const dec = () => onChange(Math.max(min, value - step));
  const inc = () => onChange(Math.min(max, value + step));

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
            className="h-9 w-20 text-center font-mono pr-8"
            value={value}
            min={min}
            max={max}
            step={step}
            onChange={e => {
              const v = parseFloat(e.target.value);
              if (!isNaN(v)) onChange(Math.max(min, Math.min(max, v)));
            }}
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
