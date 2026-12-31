import { useMemo, useState } from 'react';
import { ArrowDownUp, Table2 } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { fillVars } from '@/lib/exportGuard';
import { pagesPerProduction } from '@/lib/calculations';
import type { BindingType, DeviceMode, ImpositionResult } from '@/lib/types';
import type { TranslationKey } from '@/lib/translations';
import InfoTip from './InfoTip';
import { bestPerSheet, bigSheets, clicksForRun, countsInRounds, runSheets, wasteOfBigSheet, type InkMode } from '@/lib/calculations';

interface Props {
  /** Every result from the last Calculate (all devices × sheets × orientations). */
  results: ImpositionResult[];
  /** Binding the layout was counted with (singles = 'free-bind'). */
  binding: BindingType;
  pdfPages: number;
  runSize: number;
  deviceMode: DeviceMode;
  /** Click a row to open that machine × sheet below (v3.0, replaces the dropdowns). */
  onSelect?: (deviceId: string, paperId: string) => void;
  selectedKey?: string | null;
  /** Colour mode the clicks are counted in. */
  inkMode?: InkMode;
}

type Col = 'machine' | 'sheet' | 'perSheet' | 'big' | 'sheets' | 'clicks' | 'waste';

interface Row {
  r: ImpositionResult;
  perSheet: number;
  sheets: number;
  /** Big sheets the run takes when this one is a piece of one (v4.30). */
  big: number;
  waste: number;
  clicks: number;
}

/**
 * Pages per sheet always crowns the biggest sheet (B1 carries more than SRA3),
 * so it cannot pick a press on its own. This table puts the run beside it:
 * sheets = ⌈pages ÷ pages per sheet⌉ × copies, clicks = sheets × sides — the
 * numbers the job is costed on. One row per machine × sheet, its best layout.
 */
const CompareTable = ({ results, binding, pdfPages, runSize, deviceMode, onSelect, selectedKey = null, inkMode = 'cmyk' }: Props) => {
  const { t } = useLanguage();
  const [sorting, setSort] = useState<{ col: Col; asc: boolean } | null>(null);
  const sides = deviceMode === 'duplex' ? 2 : 1;

  const rows = useMemo<Row[]>(() => {
    // One layout per sheet: the cheapest for this run, the strip's own rule (v4.18).
    const ppp = pagesPerProduction(binding);
    return bestPerSheet(results, pdfPages, runSize, sides, binding).map(r => {
      const perSheet = r.totalPagesPerSheet * (r.pagesPerProduction ?? ppp) * sides;
      // Whole sheets per copy, or rounds of the set for single pages (`runSheets`).
      const sheets = runSheets(r.totalPagesPerSheet, r.pagesPerProduction ?? ppp, pdfPages, runSize, sides, countsInRounds(binding, r.device.kind === 'offset')).sheets;
      return { r, perSheet, sheets, big: bigSheets(r.paper, sheets), waste: wasteOfBigSheet(r), clicks: clicksForRun(sheets, sides, inkMode, r.device.kind === 'offset') };
    });
  }, [results, binding, pdfPages, runSize, sides, inkMode]);

  // Sizes cut from a typed one: the big sheets are what is bought, so they come first.
  const hasCuts = rows.some(x => x.r.paper.cut);
  const sort = useMemo(() => sorting ?? { col: (hasCuts ? 'big' : 'sheets') as Col, asc: true }, [sorting, hasCuts]);
  const sorted = useMemo(() => {
    // Until a column is clicked, cut sizes stay in the order they are judged in, the best on top.
    if (hasCuts && !sorting) return rows;
    const key = (x: Row): number | string => {
      switch (sort.col) {
        case 'machine': return x.r.device.name;
        case 'sheet': return x.r.paper.width * x.r.paper.height;
        case 'perSheet': return x.perSheet;
        case 'big': return x.big;
        case 'sheets': return x.sheets;
        case 'clicks': return x.clicks;
        case 'waste': return x.waste;
      }
    };
    return [...rows].sort((a, b) => {
      const ka = key(a), kb = key(b);
      const c = typeof ka === 'string' ? ka.localeCompare(kb as string) : (ka as number) - (kb as number);
      if (c !== 0) return sort.asc ? c : -c;
      // Ties (the same number of sheets on several sizes): less waste first.
      return (sort.col === 'big' ? a.sheets - b.sheets : 0) || a.waste - b.waste;
    });
  }, [rows, sort, sorting, hasCuts]);

  if (rows.length === 0) return null;
  // ONE best row: fewest sheets, then least waste, then the smaller sheet. An 18-page
  // book fits whole on seven Indigo sizes — all 500 sheets — and every one of
  // them used to say "best".
  // `bestPerSheet` returns them in that order.
  const best = rows[0];
  const bestKey = best ? `${best.r.device.id}|${best.r.paper.id}` : null;

  const head = (col: Col, label: TranslationKey, right = false) => (
    <th className={`px-2 py-1.5 font-medium ${right ? 'text-right' : 'text-left'}`}>
      <button
        type="button"
        className="inline-flex items-center gap-1 hover:text-foreground"
        onClick={() => setSort({ col, asc: sort.col === col ? !sort.asc : col !== 'perSheet' })}
      >
        {t(label)}
        <ArrowDownUp className={`h-3 w-3 ${sort.col === col ? 'text-primary' : 'opacity-40'}`} />
      </button>
    </th>
  );

  return (
    <div className="rounded-lg border bg-card p-4 space-y-2 text-sm" data-testid="compare-table">
      <div className="flex items-center gap-2 font-semibold"><Table2 className="h-4 w-4 text-primary" />{t('cmpTitle')}<InfoTip text={t('cmpLead')} /></div>
      {onSelect && <div className="text-xs text-primary">{t('cmpClickRow')}</div>}
      <div className="text-xs font-mono text-muted-foreground">
        {fillVars(t('cmpRun'), { run: runSize, pages: pdfPages, sides: t(sides === 2 ? 'cmpDuplex' : 'cmpSimplex') })}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="text-muted-foreground border-b">
            <tr>
              {head('machine', 'cmpMachine')}
              {head('sheet', 'cmpSheet')}
              <th className="px-2 py-1.5 font-medium text-left">{t('cmpLayout')}</th>
              {head('perSheet', 'cmpPerSheet', true)}
              {hasCuts && head('big', 'cmpBig', true)}
              {head('sheets', hasCuts ? 'cmpSheetsMachine' : 'cmpSheets', true)}
              {head('clicks', 'cmpClicks', true)}
              {head('waste', 'cmpWaste', true)}
            </tr>
          </thead>
          <tbody className="font-mono">
            {sorted.map(({ r, perSheet, sheets, big, waste, clicks }) => (
              <tr
                key={`${r.device.id}|${r.paper.id}`}
                onClick={onSelect ? () => onSelect(r.device.id, r.paper.id) : undefined}
                title={onSelect ? t('cmpClickRow') : undefined}
                data-testid="cmp-row"
                className={`border-b last:border-0 ${onSelect ? 'cursor-pointer hover:bg-muted/60' : ''} ${selectedKey === `${r.device.id}|${r.paper.id}` ? 'ring-2 ring-inset ring-primary bg-primary/10' : `${r.device.id}|${r.paper.id}` === bestKey ? 'bg-primary/5 font-semibold' : ''}`}
              >
                <td className="px-2 py-1 font-sans">{r.device.name}{`${r.device.id}|${r.paper.id}` === bestKey && <span className="ml-1.5 text-primary">· {t('cmpBest')}</span>}</td>
                <td className="px-2 py-1">{r.paper.name}</td>
                <td className="px-2 py-1">{r.mixed ? `${r.mixed.zoneA.cols} × ${r.mixed.zoneA.rows} + ${r.mixed.zoneB.cols} × ${r.mixed.zoneB.rows}, ${t('packMixed')}` : `${r.cols} × ${r.rows}`}{r.singles ? ` · ${t('packSingles')}` : ''}</td>
                <td className="px-2 py-1 text-right">{perSheet}</td>
                {hasCuts && <td className="px-2 py-1 text-right">{big.toLocaleString()}</td>}
                <td className="px-2 py-1 text-right">{sheets.toLocaleString()}</td>
                <td className="px-2 py-1 text-right">{clicks.toLocaleString()}</td>
                <td className="px-2 py-1 text-right">{waste}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default CompareTable;
