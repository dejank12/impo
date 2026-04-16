import { Checkbox } from '@/components/ui/checkbox';
import NumberInput from '@/components/NumberInput';
import { useLanguage } from '@/contexts/LanguageContext';

interface CoverSectionProps {
  enabled: boolean;
  onEnabledChange: (v: boolean) => void;
  lamination: number;
  onLaminationChange: (v: number) => void;
}

const CoverSection = ({ enabled, onEnabledChange, lamination, onLaminationChange }: CoverSectionProps) => {
  const { t } = useLanguage();
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <Checkbox
          id="cover-calc"
          checked={enabled}
          onCheckedChange={v => onEnabledChange(!!v)}
        />
        <label htmlFor="cover-calc" className="text-sm font-medium cursor-pointer">
          {t('calculateCoverDimensions')}
        </label>
      </div>
      {enabled && (
        <NumberInput
          value={lamination}
          onChange={onLaminationChange}
          min={0}
          max={30}
          step={0.5}
          label={t('laminationMargin')}
        />
      )}
    </div>
  );
};

export default CoverSection;
