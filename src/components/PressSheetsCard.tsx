// Press sheets by number of colours, 4/4 · 4/1 · 1/1 … (dk, 2026-12-29). See lib/pressSheets.ts.
import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useLanguage } from '@/contexts/LanguageContext';
import { fillVars } from '@/lib/exportGuard';
import { pitstopRanges } from '@/lib/pageLists';
import type { PressPlan, SheetFill } from '@/lib/pressSheets';
import type { TranslationKey } from '@/lib/translations';

export const FILL_KEY: Record<SheetFill, TranslationKey> = { same: 'fillSame', stack: 'fillStack', order: 'fillOrder' };

interface Props {
  /** Null while something is missing; `children` then says what. */
  plan: PressPlan | null;
  /** "KBA Rapida 105, 1000 × 700, 8 pages a side". */
  layout: string;
  machines: { id: string; name: string }[];
  /** 'auto' = the best layout over the selected machines. */
  machineId: string;
  bestMachine?: string;
  /** 'auto' is the layout from the Imposition tab, which the operator may have picked. */
  fromLayout?: boolean;
  onMachine: (id: string) => void;
  fills: SheetFill[];
  onFill: (f: SheetFill) => void;
  runSize: number;
  children?: ReactNode;
}

const PressSheetsCard = ({ plan, layout, machines, machineId, bestMachine, fromLayout, onMachine, fills, onFill, runSize, children }: Props) => {
  const { t } = useLanguage();
  const n = (v: number) => v.toLocaleString('en-US');
  const list = (p: number[]) => (p.length ? pitstopRanges(p).replace(/,/g, ', ') : '—');
  return (
    <div className="space-y-4 rounded-lg border bg-card p-4" data-testid="press-sheets">
      <div className="space-y-1">
        <h3 className="text-base font-semibold">{t('pressSheetsTitle')}</h3>
        <p className="max-w-[75ch] text-sm text-muted-foreground">{t('pressSheetsLead')}</p>
      </div>
      <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="press-machine" className="text-sm">{t('pressMachine')}</Label>
          <Select value={machineId} onValueChange={onMachine}>
            <SelectTrigger id="press-machine" className="h-11"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">{bestMachine ? fillVars(t(fromLayout ? 'pressMachineLayout' : 'pressMachineBest'), { dev: bestMachine }) : t('pressMachineAuto')}</SelectItem>
              {machines.map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {plan && (
          <div className="space-y-1">
            <Label htmlFor="press-fill" className="text-sm">{t('fillLabel')}</Label>
            <Select value={plan.fill} onValueChange={v => onFill(v as SheetFill)}>
              <SelectTrigger id="press-fill" className="h-11"><SelectValue /></SelectTrigger>
              <SelectContent>{fills.map(f => <SelectItem key={f} value={f}>{t(FILL_KEY[f])}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        )}
      </div>
      <p className="text-sm" data-testid="press-layout">{layout}</p>
      {children}
      {plan && (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 pr-4 font-medium">{t('pressColColours')}</th>
                  <th className="px-4 py-2 text-right font-medium">{t('pressColDifferent')}</th>
                  <th className="px-4 py-2 text-right font-medium">{fillVars(t('pressColRun'), { n: n(runSize) })}</th>
                  <th className="px-4 py-2 font-medium">{t('pressColInks')}</th>
                  <th className="py-2 pl-4 font-medium">{t('pressColWhich')}</th>
                </tr>
              </thead>
              <tbody>
                {plan.groups.map(g => (
                  <tr key={g.label} className="border-b align-baseline" data-testid="press-row" data-label={g.label}>
                    <td className="py-2 pr-4 text-lg font-semibold tabular-nums">{g.label}</td>
                    <td className="px-4 py-2 text-right text-lg font-semibold tabular-nums">{n(g.sheets.length)}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{n(g.run)}</td>
                    <td className="px-4 py-2">{g.inks.join(', ')}</td>
                    <td className="py-2 pl-4 tabular-nums text-muted-foreground">{list(g.sheets.map(s => s.no))}</td>
                  </tr>
                ))}
                <tr data-testid="press-total">
                  <td className="py-2 pr-4 font-medium">{t('total')}</td>
                  <td className="px-4 py-2 text-right font-medium tabular-nums">{n(plan.sheets.length)}</td>
                  <td className="px-4 py-2 text-right font-medium tabular-nums">{n(plan.sheets.length * plan.repeats)}</td>
                  <td colSpan={2} className="px-4 py-2 text-muted-foreground tabular-nums">
                    {`${n(plan.sheets.length)} × ${n(plan.repeats)} = ${n(plan.sheets.length * plan.repeats)}`}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <Collapsible>
            <CollapsibleTrigger className="group flex min-h-11 items-center gap-1 text-sm text-primary underline underline-offset-4" data-testid="press-pages">
              <ChevronRight className="h-4 w-4 transition-transform group-data-[state=open]:rotate-90" />{t('pressShowPages')}
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="max-h-80 overflow-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-card">
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="px-3 py-2 text-right font-medium">{t('pressSheetNo')}</th>
                      <th className="px-3 py-2 font-medium">{t('pressColColours')}</th>
                      <th className="px-3 py-2 font-medium">{t('pressFront')}</th>
                      <th className="px-3 py-2 font-medium">{t('pressBack')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plan.sheets.map(s => (
                      <tr key={s.no} className="border-b align-baseline last:border-0">
                        <td className="px-3 py-1 text-right tabular-nums">{s.no}</td>
                        <td className="px-3 py-1 font-medium tabular-nums">{s.label}</td>
                        <td className="px-3 py-1 tabular-nums">{list(s.front)} <span className="text-muted-foreground">({s.frontInks.join('') || '–'})</span></td>
                        <td className="px-3 py-1 tabular-nums">{list(s.back)} <span className="text-muted-foreground">({s.backInks.join('') || '–'})</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CollapsibleContent>
          </Collapsible>
        </>
      )}
    </div>
  );
};

export default PressSheetsCard;
