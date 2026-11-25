import { useMemo, useState } from 'react';
import { ArrowDownUp, Table2 } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { fillVars } from '@/lib/exportGuard';
import { pagesPerProduction } from '@/lib/calculations';
import type { BindingType, DeviceMode, ImpositionResult } from '@/lib/types';
import type { TranslationKey } from '@/lib/translations';
import InfoTip from './InfoTip';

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
}

type Col = 'machine' | 'sheet' | 'perSheet' | 'sheets' | 'clicks' | 'waste';

interface Row {
  r: ImpositionResult;
  perSheet: number;
  sheets: number;
  clicks: number;
}

/**
 * Pages per sheet always crowns the biggest sheet (B1 carries more than SRA3),
 * so it cannot pick a press on its own. This table puts the run beside it:
 * sheets = ⌈pages ÷ pages per sheet⌉ × copies, clicks = sheets × sides — the
 * numbers the job is costed on. One row per machine × sheet, its best layout.
 */
const CompareTable = ({ results, binding, pdfPages, runSize, deviceMode, onSelect, selectedKey = null }: Props) => {
  const { t } = useLanguage();
  const [sort, setSort] = useState<{ col: Col; asc: boolean }>({ col: 'sheets', asc: true });
  const sides = deviceMode === 'duplex' ? 2 : 1;

  const rows = useMemo<Row[]>(() => {
    const best = new Map<string, ImpositionResult>();
    for (const r of results) {
      const k = `${r.device.id}|${r.paper.id}`;
      const cur = best.get(k);
      if (!cur || r.totalPagesPerSheet > cur.totalPagesPerSheet || (r.totalPagesPerSheet === cur.totalPagesPerSheet && r.waste < cur.waste)) best.set(k, r);
    }
    const ppp = pagesPerProduction(binding);
    return [...best.values()].map(r => {
      const perSheet = r.totalPagesPerSheet * (r.pagesPerProduction ?? ppp) * sides;
      // Whole sheets per copy (a copy's half-empty last sheet is still a sheet).
      const sheets = perSheet > 0 ? Math.ceil(pdfPages / perSheet) * runSize : Infinity;
      return { r, perSheet, sheets, clicks: sheets * sides };
    });
  }, [results, binding, pdfPages, runSize, sides]);

  const sorted = useMemo(() => {
    const key = (x: Row): number | string => {
      switch (sort.col) {
        case 'machine': return x.r.device.name;
        case 'sheet': return x.r.paper.width * x.r.paper.height;
        case 'perSheet': return x.perSheet;
        case 'sheets': return x.sheets;
        case 'clicks': return x.clicks;
        case 'waste': return x.r.waste;
      }
    };
    return [...rows].sort((a, b) => {
      const ka = key(a), kb = key(b);
      const c = typeof ka === 'string' ? ka.localeCompare(kb as string) : (ka as number) - (kb as number);
      return sort.asc ? c : -c;
    });
  }, [rows, sort]);

  if (rows.length === 0) return null;
  const fewest = Math.min(...rows.map(r => r.sheets));

  const head = (col: Col, label: TranslationKey, right = false) => (
    <th className={`px-2 py-1.5 font-medium ${right ? 'text-right' : 'text-left'}`}>
      <button
        type="button"
        className="inline-flex items-center gap-1 hover:text-foreground"
        onClick={() => setSort(s => ({ col, asc: s.col === col ? !s.asc : col !== 'perSheet' }))}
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
              {head('sheets', 'cmpSheets', true)}
              {head('clicks', 'cmpClicks', true)}
              {head('waste', 'cmpWaste', true)}
            </tr>
          </thead>
          <tbody className="font-mono">
            {sorted.map(({ r, perSheet, sheets, clicks }) => (
              <tr
                key={`${r.device.id}|${r.paper.id}`}
                onClick={onSelect ? () => onSelect(r.device.id, r.paper.id) : undefined}
                title={onSelect ? t('cmpClickRow') : undefined}
                data-testid="cmp-row"
                className={`border-b last:border-0 ${onSelect ? 'cursor-pointer hover:bg-muted/60' : ''} ${selectedKey === `${r.device.id}|${r.paper.id}` ? 'ring-2 ring-inset ring-primary bg-primary/10' : sheets === fewest ? 'bg-primary/5 font-semibold' : ''}`}
              >
                <td className="px-2 py-1 font-sans">{r.device.name}{sheets === fewest && <span className="ml-1.5 text-primary">· {t('cmpBest')}</span>}</td>
                <td className="px-2 py-1">{r.paper.name}</td>
                <td className="px-2 py-1">{r.cols} × {r.rows}{r.singles ? ` · ${t('packSingles')}` : ''}</td>
                <td className="px-2 py-1 text-right">{perSheet}</td>
                <td className="px-2 py-1 text-right">{sheets.toLocaleString()}</td>
                <td className="px-2 py-1 text-right">{clicks.toLocaleString()}</td>
                <td className="px-2 py-1 text-right">{r.waste}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default CompareTable;
