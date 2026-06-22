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

  // --- Real device margins (mm) ---
  const shortSide = Math.min(paper.width, paper.height);
  const shortMarginMm =
    device.maxPrintableWidth != null && device.minShortSideMargin != null
      ? Math.max(device.minShortSideMargin, (shortSide - device.maxPrintableWidth) / 2)
      : device.shortSideMargin;
  const isOffsetAsym = device.kind === 'offset' && device.gripperMargin != null && device.colorBarMargin != null;
  const longStartMm = isOffsetAsym ? (device.gripperMargin as number) : device.longSideMargin;
  const longEndMm = isOffsetAsym ? (device.colorBarMargin as number) : device.longSideMargin;

  // Axis mapping: which sheet axis is the short one in render space.
  const shortAxis: 'x' | 'y' = paper.width <= paper.height ? 'x' : 'y';
  const mLeft = shortAxis === 'x' ? shortMarginMm : longStartMm;
  const mRight = shortAxis === 'x' ? shortMarginMm : longEndMm;
  const mTop = shortAxis === 'y' ? shortMarginMm : longStartMm;
  const mBottom = shortAxis === 'y' ? shortMarginMm : longEndMm;

  // --- Render scale ---
  const maxW = 380;
  const maxH = 240;
  const scale = Math.min(maxW / paper.width, maxH / paper.height);
  const sw = paper.width * scale;
  const sh = paper.height * scale;
  const PAD_LEFT = 36;
  const PAD_RIGHT = 8;
  const PAD_TOP = 14;
  const PAD_BOTTOM = 14;
  const sheetX = PAD_LEFT;
  const sheetY = PAD_TOP;
  const svgW = sw + PAD_LEFT + PAD_RIGHT;
  const svgH = sh + PAD_TOP + PAD_BOTTOM;
  const toSx = (mm: number) => sheetX + mm * scale;
  const toSy = (mm: number) => sheetY + mm * scale;

  // --- Cut axis (the axis perpendicular to the guillotine cut) ---
  // splitDirection 'horizontal' => cut perpendicular to long axis.
  // splitDirection 'vertical'   => cut perpendicular to short axis.
  const longAxis: 'x' | 'y' = shortAxis === 'x' ? 'y' : 'x';
  const cutAxis: 'x' | 'y' = splitDirection === 'horizontal' ? longAxis : shortAxis;
  const startMarginCutMm = cutAxis === 'x' ? mLeft : mTop;
  const endMarginCutMm = cutAxis === 'x' ? mRight : mBottom;
  const startMarginOtherMm = cutAxis === 'x' ? mTop : mLeft;
  const sheetCutTotalMm = cutAxis === 'x' ? paper.width : paper.height;

  // --- Layout one zone: pages flush with their outer margins ---
  type Rect = { x: number; y: number; w: number; h: number };
  const layoutZone = (zone: typeof zoneA, isA: boolean): { pages: Rect[]; extentCutMm: number } => {
    const pageShortMm = zone.orientation === 'portrait' ? wr : hr;
    const pageLongMm = zone.orientation === 'portrait' ? hr : wr;
    const pageXMm = shortAxis === 'x' ? pageShortMm : pageLongMm;
    const pageYMm = shortAxis === 'y' ? pageShortMm : pageLongMm;
    const countX = shortAxis === 'x' ? zone.cols : zone.rows;
    const countY = shortAxis === 'y' ? zone.cols : zone.rows;
    const totalXMm = countX * pageXMm;
    const totalYMm = countY * pageYMm;

    let originXMm: number;
    let originYMm: number;
    if (cutAxis === 'x') {
      originXMm = isA ? startMarginCutMm : sheetCutTotalMm - endMarginCutMm - totalXMm;
      originYMm = startMarginOtherMm;
    } else {
      originYMm = isA ? startMarginCutMm : sheetCutTotalMm - endMarginCutMm - totalYMm;
      originXMm = startMarginOtherMm;
    }

    const pages: Rect[] = [];
    for (let i = 0; i < countX; i++) {
      for (let j = 0; j < countY; j++) {
        pages.push({
          x: originXMm + i * pageXMm,
          y: originYMm + j * pageYMm,
          w: pageXMm,
          h: pageYMm,
        });
      }
    }
    const extentCutMm = cutAxis === 'x' ? totalXMm : totalYMm;
    return { pages, extentCutMm };
  };

  const a = layoutZone(zoneA, true);
  const b = layoutZone(zoneB, false);
  const printableCutMm = sheetCutTotalMm - startMarginCutMm - endMarginCutMm;
  const slackMm = Math.max(0, printableCutMm - a.extentCutMm - b.extentCutMm);
  const cutPosMm = startMarginCutMm + a.extentCutMm + slackMm / 2;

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
        <svg width={svgW} height={svgH}>
          {/* Sheet */}
          <rect x={sheetX} y={sheetY} width={sw} height={sh}
            fill="hsl(var(--background))" stroke="hsl(var(--border))" strokeWidth={1} />
          {/* Printable area (inside margins) */}
          <rect
            x={toSx(mLeft)} y={toSy(mTop)}
            width={(paper.width - mLeft - mRight) * scale}
            height={(paper.height - mTop - mBottom) * scale}
            fill="hsl(var(--muted) / 0.35)" />

          {/* Zone A pages */}
          {a.pages.map((p, i) => (
            <rect key={`a-${i}`}
              x={toSx(p.x)} y={toSy(p.y)}
              width={p.w * scale} height={p.h * scale}
              fill="hsl(var(--primary) / 0.2)" stroke="hsl(var(--primary))" strokeWidth={1} rx={1} />
          ))}
          {/* Zone B pages */}
          {b.pages.map((p, i) => (
            <rect key={`b-${i}`}
              x={toSx(p.x)} y={toSy(p.y)}
              width={p.w * scale} height={p.h * scale}
              fill="hsl(142 71% 45% / 0.2)" stroke="hsl(142 71% 45%)" strokeWidth={1} rx={1} />
          ))}

          {/* Guillotine cut line */}
          {cutAxis === 'x' ? (
            <line x1={toSx(cutPosMm)} y1={sheetY} x2={toSx(cutPosMm)} y2={sheetY + sh}
              stroke="hsl(var(--destructive))" strokeWidth={1} strokeDasharray="4 3" />
          ) : (
            <line x1={sheetX} y1={toSy(cutPosMm)} x2={sheetX + sw} y2={toSy(cutPosMm)}
              stroke="hsl(var(--destructive))" strokeWidth={1} strokeDasharray="4 3" />
          )}

          {/* Corner margin labels */}
          <text x={sheetX - 4} y={toSy(mTop) + 4} textAnchor="end"
            fill="hsl(var(--muted-foreground))" fontSize={9} fontFamily="ui-monospace, monospace">
            {mTop}mm
          </text>
          <text x={sheetX - 4} y={toSy(paper.height - mBottom) + 4} textAnchor="end"
            fill="hsl(var(--muted-foreground))" fontSize={9} fontFamily="ui-monospace, monospace">
            {mBottom}mm
          </text>

          {/* Slack label */}
          {slackMm > 0.5 && (cutAxis === 'y' ? (
            <text x={sheetX - 4} y={toSy(cutPosMm) + 4} textAnchor="end"
              fill="hsl(var(--destructive))" fontSize={9} fontFamily="ui-monospace, monospace">
              {slackMm.toFixed(1)}mm
            </text>
          ) : (
            <text x={toSx(cutPosMm)} y={sheetY - 3} textAnchor="middle"
              fill="hsl(var(--destructive))" fontSize={9} fontFamily="ui-monospace, monospace">
              {slackMm.toFixed(1)}mm
            </text>
          ))}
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
