import { ImpositionResult, MixedImpositionResult } from '@/lib/types';
import { calcInterGaps, calcMixedInterGaps } from '@/lib/calculations';
import { useLanguage } from '@/contexts/LanguageContext';

interface SheetVisualizationProps {
  result: ImpositionResult;
  wr: number;
  hr: number;
  wpdf?: number;
  hpdf?: number;
  label?: string;
  cutMarks?: number;
}

const SheetVisualization = ({ result, wr, hr, wpdf, hpdf, label, cutMarks = 0 }: SheetVisualizationProps) => {
  const { t } = useLanguage();
  const { paper, cols, rows, orientation, waste, totalPagesPerSheet, device } = result;

  const maxW = 320;
  const maxH = 200;
  const scale = Math.min(maxW / paper.width, maxH / paper.height);
  const sw = paper.width * scale;
  const sh = paper.height * scale;

  const pageW = (orientation === 'portrait' ? wr : hr) * scale;
  const pageH = (orientation === 'portrait' ? hr : wr) * scale;

  const gridW = cols * pageW;
  const gridH = rows * pageH;
  const offsetX = (sw - gridW) / 2;
  const offsetY = (sh - gridH) / 2;

  return (
    <div className="rounded-lg border bg-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h4 className="font-semibold text-sm">{device.name}</h4>
          {label && <span className="text-xs text-primary font-medium">{label}</span>}
        </div>
        <span className={`text-xs font-mono px-2 py-1 rounded-full ${
          waste < 15 ? 'bg-accent/10 text-accent' : waste < 30 ? 'bg-warning/10 text-warning' : 'bg-destructive/10 text-destructive'
        }`}>
          {waste}% {t('waste')}
        </span>
      </div>

      <div className="flex justify-center">
        <svg width={sw + 2} height={sh + 2} className="border border-border rounded">
          <rect x={1} y={1} width={sw} height={sh} fill="hsl(var(--muted))" rx={2} />
          {Array.from({ length: cols }).map((_, c) =>
            Array.from({ length: rows }).map((_, r) => (
              <rect
                key={`${c}-${r}`}
                x={1 + offsetX + c * pageW + 1}
                y={1 + offsetY + r * pageH + 1}
                width={pageW - 2}
                height={pageH - 2}
                fill="hsl(var(--primary) / 0.15)"
                stroke="hsl(var(--primary))"
                strokeWidth={1}
                rx={1}
              />
            ))
          )}
        </svg>
      </div>

      <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs font-mono">
        <div className="text-muted-foreground">
          {t('layout')} <span className="text-foreground font-semibold">{cols} × {rows}</span>
        </div>
        <div className="text-muted-foreground">
          {t('perSheetLabel')} <span className="text-foreground font-semibold">{totalPagesPerSheet}</span>
        </div>
        <div className="text-muted-foreground">
          {t('sheet')} <span className="text-foreground font-semibold">{paper.width} × {paper.height}</span>
        </div>
        <div className="text-muted-foreground">
          {t('orientation')} <span className="text-foreground font-semibold">{orientation === 'portrait' ? t('portrait') : t('landscape')}</span>
        </div>
        <div className="text-muted-foreground">
          Wr × Hr: <span className="text-foreground font-semibold">{wr.toFixed(1)} × {hr.toFixed(1)}</span>
        </div>
        {wpdf && hpdf && (
          <div className="text-muted-foreground">
            {t('pdf')} <span className="text-foreground font-semibold">{wpdf} × {hpdf}</span>
          </div>
        )}
        {(() => {
          const { gapH, gapV } = calcInterGaps(result, wr, hr, cutMarks);
          return (
            <>
              {cols > 1 && (
                <div className="text-muted-foreground">
                  {t('gapBetweenColumns')} <span className="text-foreground font-semibold">{gapH.toFixed(1)} {t('gapUnit')}</span>
                </div>
              )}
              {rows > 1 && (
                <div className="text-muted-foreground">
                  {t('gapBetweenRows')} <span className="text-foreground font-semibold">{gapV.toFixed(1)} {t('gapUnit')}</span>
                </div>
              )}
            </>
          );
        })()}
      </div>
    </div>
  );
};

// --- Mixed orientation visualization ---

interface MixedSheetVisualizationProps {
  result: MixedImpositionResult;
  wr: number;
  hr: number;
  label?: string;
  cutMarks?: number;
}

export const MixedSheetVisualization = ({ result, wr, hr, label, cutMarks = 0 }: MixedSheetVisualizationProps) => {
  const { t } = useLanguage();
  const { paper, zoneA, zoneB, splitDirection, splitPosition, waste, totalPagesPerSheet, device } = result;

  const maxW = 320;
  const maxH = 200;
  const scale = Math.min(maxW / paper.width, maxH / paper.height);
  const sw = paper.width * scale;
  const sh = paper.height * scale;

  const pageWA = (zoneA.orientation === 'portrait' ? wr : hr) * scale;
  const pageHA = (zoneA.orientation === 'portrait' ? hr : wr) * scale;
  const pageWB = (zoneB.orientation === 'portrait' ? wr : hr) * scale;
  const pageHB = (zoneB.orientation === 'portrait' ? hr : wr) * scale;

  const splitPx = splitPosition * scale;

  // Compute offsets for centering each zone within its area
  let zoneAPages: { x: number; y: number; w: number; h: number; fill: string; stroke: string }[] = [];
  let zoneBPages: { x: number; y: number; w: number; h: number; fill: string; stroke: string }[] = [];

  if (splitDirection === 'horizontal') {
    const aGridW = zoneA.cols * pageWA;
    const aGridH = zoneA.rows * pageHA;
    const aOffX = (sw - aGridW) / 2;
    const aOffY = (splitPx - aGridH) / 2;
    for (let c = 0; c < zoneA.cols; c++)
      for (let r = 0; r < zoneA.rows; r++)
        zoneAPages.push({ x: 1 + aOffX + c * pageWA + 1, y: 1 + aOffY + r * pageHA + 1, w: pageWA - 2, h: pageHA - 2, fill: 'hsl(var(--primary) / 0.15)', stroke: 'hsl(var(--primary))' });

    const bGridW = zoneB.cols * pageWB;
    const bGridH = zoneB.rows * pageHB;
    const bOffX = (sw - bGridW) / 2;
    const bOffY = splitPx + ((sh - splitPx) - bGridH) / 2;
    for (let c = 0; c < zoneB.cols; c++)
      for (let r = 0; r < zoneB.rows; r++)
        zoneBPages.push({ x: 1 + bOffX + c * pageWB + 1, y: 1 + bOffY + r * pageHB + 1, w: pageWB - 2, h: pageHB - 2, fill: 'hsl(142 71% 45% / 0.15)', stroke: 'hsl(142 71% 45%)' });
  } else {
    const aGridW = zoneA.cols * pageWA;
    const aGridH = zoneA.rows * pageHA;
    const aOffX = (splitPx - aGridW) / 2;
    const aOffY = (sh - aGridH) / 2;
    for (let c = 0; c < zoneA.cols; c++)
      for (let r = 0; r < zoneA.rows; r++)
        zoneAPages.push({ x: 1 + aOffX + c * pageWA + 1, y: 1 + aOffY + r * pageHA + 1, w: pageWA - 2, h: pageHA - 2, fill: 'hsl(var(--primary) / 0.15)', stroke: 'hsl(var(--primary))' });

    const bGridW = zoneB.cols * pageWB;
    const bGridH = zoneB.rows * pageHB;
    const bOffX = splitPx + ((sw - splitPx) - bGridW) / 2;
    const bOffY = (sh - bGridH) / 2;
    for (let c = 0; c < zoneB.cols; c++)
      for (let r = 0; r < zoneB.rows; r++)
        zoneBPages.push({ x: 1 + bOffX + c * pageWB + 1, y: 1 + bOffY + r * pageHB + 1, w: pageWB - 2, h: pageHB - 2, fill: 'hsl(142 71% 45% / 0.15)', stroke: 'hsl(142 71% 45%)' });
  }

  return (
    <div className="rounded-lg border bg-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h4 className="font-semibold text-sm">{device.name}</h4>
          {label && <span className="text-xs text-primary font-medium">{label}</span>}
        </div>
        <span className={`text-xs font-mono px-2 py-1 rounded-full ${
          waste < 15 ? 'bg-accent/10 text-accent' : waste < 30 ? 'bg-warning/10 text-warning' : 'bg-destructive/10 text-destructive'
        }`}>
          {waste}% {t('waste')}
        </span>
      </div>

      <div className="flex justify-center">
        <svg width={sw + 2} height={sh + 2} className="border border-border rounded">
          <rect x={1} y={1} width={sw} height={sh} fill="hsl(var(--muted))" rx={2} />
          {zoneAPages.map((p, i) => (
            <rect key={`a-${i}`} x={p.x} y={p.y} width={p.w} height={p.h} fill={p.fill} stroke={p.stroke} strokeWidth={1} rx={1} />
          ))}
          {zoneBPages.map((p, i) => (
            <rect key={`b-${i}`} x={p.x} y={p.y} width={p.w} height={p.h} fill={p.fill} stroke={p.stroke} strokeWidth={1} rx={1} />
          ))}
          {/* Guillotine cut line */}
          {splitDirection === 'horizontal' ? (
            <line x1={1} y1={1 + splitPx} x2={1 + sw} y2={1 + splitPx} stroke="hsl(var(--destructive))" strokeWidth={1.5} strokeDasharray="6 3" />
          ) : (
            <line x1={1 + splitPx} y1={1} x2={1 + splitPx} y2={1 + sh} stroke="hsl(var(--destructive))" strokeWidth={1.5} strokeDasharray="6 3" />
          )}
        </svg>
      </div>

      <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs font-mono">
        <div className="text-muted-foreground">
          {t('zoneA')} <span className="text-foreground font-semibold">{zoneA.cols}×{zoneA.rows} {zoneA.orientation === 'portrait' ? t('portrait') : t('landscape')}</span>
        </div>
        <div className="text-muted-foreground">
          {t('zoneB')} <span className="text-foreground font-semibold">{zoneB.cols}×{zoneB.rows} {zoneB.orientation === 'portrait' ? t('portrait') : t('landscape')}</span>
        </div>
        <div className="text-muted-foreground">
          {t('perSheetLabel')} <span className="text-foreground font-semibold">{totalPagesPerSheet}</span>
        </div>
        <div className="text-muted-foreground">
          {t('split')} <span className="text-foreground font-semibold">{splitDirection === 'horizontal' ? t('horizontal') : t('vertical')} @ {splitPosition.toFixed(1)}mm</span>
        </div>
        <div className="text-muted-foreground">
          {t('sheet')} <span className="text-foreground font-semibold">{paper.width} × {paper.height}</span>
        </div>
        {(() => {
          const gaps = calcMixedInterGaps(result, wr, hr, cutMarks);
          const rows: JSX.Element[] = [];
          if (zoneA.cols > 1) rows.push(
            <div key="ah" className="text-muted-foreground">
              {t('zoneA')} {t('gapBetweenColumns')} <span className="text-foreground font-semibold">{gaps.zoneA.gapH.toFixed(1)} {t('gapUnit')}</span>
            </div>
          );
          if (zoneA.rows > 1) rows.push(
            <div key="av" className="text-muted-foreground">
              {t('zoneA')} {t('gapBetweenRows')} <span className="text-foreground font-semibold">{gaps.zoneA.gapV.toFixed(1)} {t('gapUnit')}</span>
            </div>
          );
          if (zoneB.cols > 1) rows.push(
            <div key="bh" className="text-muted-foreground">
              {t('zoneB')} {t('gapBetweenColumns')} <span className="text-foreground font-semibold">{gaps.zoneB.gapH.toFixed(1)} {t('gapUnit')}</span>
            </div>
          );
          if (zoneB.rows > 1) rows.push(
            <div key="bv" className="text-muted-foreground">
              {t('zoneB')} {t('gapBetweenRows')} <span className="text-foreground font-semibold">{gaps.zoneB.gapV.toFixed(1)} {t('gapUnit')}</span>
            </div>
          );
          return rows;
        })()}
      </div>
    </div>
  );
};

export default SheetVisualization;
