import { Checkbox } from '@/components/ui/checkbox';

interface CoverSectionProps {
  enabled: boolean;
  onEnabledChange: (v: boolean) => void;
}

const CoverSection = ({ enabled, onEnabledChange }: CoverSectionProps) => {
  return (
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
  );
};

export default CoverSection;
