import { Lightbulb } from 'lucide-react';
import { OptimizationSuggestion } from '@/lib/calculations';
import { useLanguage } from '@/contexts/LanguageContext';
import { TranslationKey } from '@/lib/translations';

interface SuggestionsListProps {
  suggestions: OptimizationSuggestion[];
}

const SuggestionsList = ({ suggestions }: SuggestionsListProps) => {
  const { t } = useLanguage();
  if (suggestions.length === 0) return null;
  const formatSug = (s: OptimizationSuggestion) => {
    const totalDelta = Math.max(Math.abs(s.bleedDelta), Math.abs(s.cutMarksDelta));
    const prefixKey: TranslationKey =
      s.kind === 'both' ? 'sugReducingBoth' :
      s.kind === 'bleed' ? 'sugReducingBleed' : 'sugReducingCutMarks';
    const base = `${t(prefixKey)} ${totalDelta} ${t('sugMm')} ${t('sugOn')} ${s.deviceName} / ${s.paperName}`;
    return s.layout === 'mixed' ? `${base} ${t('sugMixedSuffix')}` : base;
  };
  return (
    <div className="rounded-lg border border-dashed border-primary/30 bg-primary/5 p-3 space-y-1.5">
      <div className="flex items-center gap-1.5 text-sm font-medium text-primary">
        <Lightbulb className="h-4 w-4" />
        {t('optimizationTips')}
      </div>
      {suggestions.map((s, i) => (
        <p key={i} className="text-sm text-muted-foreground">
          {formatSug(s)} → <span className="font-semibold text-foreground">{s.pagesPerSheet} {t('perSheet')}</span> ({s.waste}% {t('waste')})
        </p>
      ))}
    </div>
  );
};

export default SuggestionsList;
