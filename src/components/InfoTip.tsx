import { Info } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/**
 * An explanation on hover instead of a paragraph on screen (v3.0): the
 * headline stays readable, the reasoning is one hover away.
 */
const InfoTip = ({ text }: { text: string }) => (
  <Tooltip delayDuration={150}>
    <TooltipTrigger asChild>
      <button type="button" className="inline-flex text-muted-foreground hover:text-foreground align-middle" aria-label={text}>
        <Info className="h-3.5 w-3.5" />
      </button>
    </TooltipTrigger>
    <TooltipContent className="max-w-sm text-xs leading-relaxed">{text}</TooltipContent>
  </Tooltip>
);

export default InfoTip;
