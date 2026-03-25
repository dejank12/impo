import { Checkbox } from '@/components/ui/checkbox';
import NumberInput from '@/components/NumberInput';

interface CoverSectionProps {
  enabled: boolean;
  onEnabledChange: (v: boolean) => void;
  lamination: number;
  onLaminationChange: (v: number) => void;
}

const CoverSection = ({ enabled, onEnabledChange, lamination, onLaminationChange }: CoverSectionProps) => {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <Checkbox
          id="cover-calc"
          checked={enabled}
          onCheckedChange={v => onEnabledChange(!!v)}
        />
        <label htmlFor="cover-calc" className="text-sm font-medium cursor-pointer">
          Calculate cover dimensions
        </label>
      </div>
      {enabled && (
        <NumberInput
          value={lamination}
          onChange={onLaminationChange}
          min={0}
          max={30}
          step={0.5}
          label="Lamination margin"
        />
      )}
    </div>
  );
};

export default CoverSection;
