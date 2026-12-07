// Coverage on the printed sheet (dk, 2026-12-07): the PDF page, the operator's
// sheet with n pages on it, and HP Indigo's own reference sheet (750 × 530),
// each in CMYK and in EPM (CMY only). The imposition does not matter: only how
// many pages land on the sheet.
import { AlertTriangle } from 'lucide-react';
import NumberInput from '@/components/NumberInput';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useLanguage } from '@/contexts/LanguageContext';
import { fillVars } from '@/lib/exportGuard';
import type { Cmyk } from '@/lib/coverageSummary';
import type { PaperSize } from '@/lib/types';
import { HP_MAX_SHEET, OVERFULL_RATIO, type SheetCoverage, type CoverageImposition } from '@/lib/sheetCoverage';

export interface SheetCoverageCardProps {
  page: Cmyk;
  pageW: number;
  pageH: number;
  papers: PaperSize[];
  sheetId: string;
  onSheetId: (id: string) => void;
  /** The Imposition tab's best layout, offered as the sheet 'imposition'. */
  imposition?: CoverageImposition | null;
  customW: number;
  customH: number;
  onCustomW: (v: number) => void;
  onCustomH: (v: number) => void;
  sheetW: number;
  sheetH: number;
  n: number;
  /** Pages on HP's 750 x 530 (what the Indigo gets there). */
  hpN: number;
  autoN: number;
  onN: (n: number) => void;
  onAutoN: () => void;
  onSheet: SheetCoverage | null;
  onHp: SheetCoverage | null;
}

const f = (v: number) => v.toFixed(2);
const mm = (v: number) => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };

export default function SheetCoverageCard(p: SheetCoverageCardProps) {
  const { t } = useLanguage();
  const rows: { key: string; label: string; cov: Cmyk; lead?: boolean; ratio?: number }[] = [
    { key: 'page', label: `${t('sheetCovRowPage')} ${mm(p.pageW)} × ${mm(p.pageH)}`, cov: p.page },
  ];
  const fromImpo = p.sheetId === 'imposition' && !!p.imposition;
  const sheetLabel = fromImpo
    ? fillVars(t('sheetCovRowImpo'), { dev: p.imposition!.deviceName, w: mm(p.sheetW), h: mm(p.sheetH), n: p.n })
    : fillVars(t('sheetCovRowSheet'), { w: mm(p.sheetW), h: mm(p.sheetH), n: p.n });
  // Always three rows (dk): the page, the imposition's sheet, HP's 750 x 530 —
  // even when the imposition is on 750 x 530 and the last two agree.
  const onSheet = p.onSheet;
  if (onSheet) rows.push({ key: 'sheet', label: sheetLabel, cov: onSheet.cov, ratio: onSheet.ratio });
  if (p.onHp) rows.push({
    key: 'hp',
    label: fillVars(t('sheetCovRowHp'), { w: HP_MAX_SHEET.w, h: HP_MAX_SHEET.h, n: p.hpN }),
    cov: p.onHp.cov, ratio: p.onHp.ratio, lead: true,
  });
  const over = [onSheet, p.onHp].some(s => s && s.ratio > OVERFULL_RATIO);
  const num = 'py-2 px-2 text-right tabular-nums';

  return (
    <div className="rounded-lg border p-4 space-y-4" data-testid="sheet-coverage">
      <div>
        <div className="text-sm font-semibold">{t('sheetCovTitle')}</div>
        <p className="text-xs text-muted-foreground mt-1 max-w-prose">{t('sheetCovLead')}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="flex flex-col gap-2">
          <Label className="text-xs text-muted-foreground">{t('sheetCovSheet')}</Label>
          <Select value={p.sheetId} onValueChange={p.onSheetId}>
            <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
            <SelectContent>
              {p.imposition && (
                <SelectItem value="imposition">
                  {fillVars(t('sheetCovImpoOption'), { dev: p.imposition.deviceName, w: mm(p.imposition.sheetW), h: mm(p.imposition.sheetH), n: p.imposition.pages })}
                </SelectItem>
              )}
              {p.papers.map(s => (
                <SelectItem key={s.id} value={s.id}>{s.name} — {s.width} × {s.height} mm</SelectItem>
              ))}
              <SelectItem value="custom">{t('customSize')}…</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <NumberInput label={t('sheetCovPages')} value={p.n} onChange={p.onN} min={1} max={500} step={1} unit="" />
          <div className="text-xs text-muted-foreground mt-1">
            {fillVars(t(fromImpo ? 'sheetCovAutoImpo' : 'sheetCovAuto'), { n: p.autoN })}
            {p.n !== p.autoN && p.autoN > 0 && (
              <> · <button type="button" className="underline text-foreground" onClick={p.onAutoN}>{t('apfillHpReset')}</button></>
            )}
          </div>
        </div>
      </div>

      {p.sheetId === 'custom' && (
        <div className="grid grid-cols-2 gap-4">
          <NumberInput label={t('width')} value={p.customW} onChange={p.onCustomW} min={1} max={2000} step={1} unit="mm" />
          <NumberInput label={t('height')} value={p.customH} onChange={p.onCustomH} min={1} max={2000} step={1} unit="mm" />
        </div>
      )}

      <div className="overflow-x-auto rounded-md border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/30 text-xs text-muted-foreground">
              <th className="py-2 px-2 text-left font-medium" />
              <th className="py-2 px-2 text-right font-medium">C</th>
              <th className="py-2 px-2 text-right font-medium">M</th>
              <th className="py-2 px-2 text-right font-medium">Y</th>
              <th className="py-2 px-2 text-right font-medium">K</th>
              <th className="py-2 px-2 text-right font-semibold text-foreground">CMYK</th>
              <th className="py-2 px-2 text-right font-medium border-l">C</th>
              <th className="py-2 px-2 text-right font-medium">M</th>
              <th className="py-2 px-2 text-right font-medium">Y</th>
              <th className="py-2 px-2 text-right font-semibold text-foreground">EPM</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.key} className={`border-b last:border-0 ${r.lead ? 'bg-primary/5' : ''}`}>
                <td className="py-2 px-2 text-left">
                  <div className={r.lead ? 'font-semibold' : ''}>{r.label}</div>
                  {r.ratio !== undefined && (
                    r.ratio > OVERFULL_RATIO ? (
                      <div className="flex items-center gap-1 text-xs text-warning tabular-nums">
                        <AlertTriangle className="h-3 w-3" />{t('sheetCovFill')} {(r.ratio * 100).toFixed(1)} %, {t('sheetCovNoFit')}
                      </div>
                    ) : (
                      <div className="text-xs text-muted-foreground tabular-nums">{t('sheetCovFill')} {(r.ratio * 100).toFixed(1)} %</div>
                    )
                  )}
                </td>
                <td className={num}>{f(r.cov.cyan)}</td>
                <td className={num}>{f(r.cov.magenta)}</td>
                <td className={num}>{f(r.cov.yellow)}</td>
                <td className={num}>{f(r.cov.black)}</td>
                <td className={`${num} font-semibold`}>{f(r.cov.total)} %</td>
                <td className={`${num} border-l`}>{f(r.cov.epm.cyan)}</td>
                <td className={num}>{f(r.cov.epm.magenta)}</td>
                <td className={num}>{f(r.cov.epm.yellow)}</td>
                <td className={`${num} font-semibold`}>{f(r.cov.epm.total)} %</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {over && (
        <div className="flex items-start gap-2 text-sm text-warning">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{t('sheetCovTooMany')}</span>
        </div>
      )}

      {/* Transparency: the calculation with the real numbers. */}
      <div className="text-xs text-muted-foreground space-y-1 font-mono">
        {onSheet && (
          <div>
            {f(p.page.total)} % × {p.n} × {mm(p.pageW)} × {mm(p.pageH)} / ({mm(p.sheetW)} × {mm(p.sheetH)}) = {f(onSheet.cov.total)} %
          </div>
        )}
        {p.onHp && (
          <div>
            {f(p.page.total)} % × {p.hpN} × {mm(p.pageW)} × {mm(p.pageH)} / ({HP_MAX_SHEET.w} × {HP_MAX_SHEET.h}) = {f(p.onHp.cov.total)} %
          </div>
        )}
      </div>
      <p className="text-xs text-muted-foreground max-w-prose">{t('sheetCovEpmNote')}</p>
    </div>
  );
}
