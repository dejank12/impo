import { ImpositionResult, MixedImpositionResult } from '@/lib/types';
import { calcInterGaps, calcMixedInterGaps } from '@/lib/calculations';
import { layoutSheet, layoutMixedSheet } from '@/lib/sheetGeometry';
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

  // Sheet is drawn short-side-horizontal — that is how calcImposition reasons
  // about it (cols along the short side). See sheetGeometry.ts.
  const L = layoutSheet(result, wr, hr, cutMarks);
  const maxW = 260;
  const maxH = 260;
  const scale = Math.min(maxW / L.sheetW, maxH / L.sheetH);
  const sw = L.sheetW * scale;
  const sh = L.sheetH * scale;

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
          {/* Printable area (inside device margins) */}
          <rect
            x={1 + L.usable.x * scale}
            y={1 + L.usable.y * scale}
            width={L.usable.w * scale}
            height={L.usable.h * scale}
            fill="hsl(var(--background) / 0.6)"
            stroke="hsl(var(--border))"
            strokeWidth={0.5}
            strokeDasharray="3 2"
          />
          {L.pages.map((p, i) => (
            <rect
              key={i}
              x={1 + p.x * scale + 0.5}
              y={1 + p.y * scale + 0.5}
              width={p.w * scale - 1}
              height={p.h * scale - 1}
              fill={L.overflow ? 'hsl(var(--destructive) / 0.15)' : 'hsl(var(--primary) / 0.15)'}
              stroke={L.overflow ? 'hsl(var(--destructive))' : 'hsl(var(--primary))'}
              strokeWidth={1}
              rx={1}
            />
          ))}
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

  // Geometry (short side horizontal — see sheetGeometry.ts).
  const L = layoutMixedSheet(result, wr, hr);
  const { cutAxis, cutPos: cutPosMm, slack: slackMm } = L;
  const a = L.zoneA;
  const b = L.zoneB;
  const mTop = L.usable.y;
  const mBottom = L.sheetH - (L.usable.y + L.usable.h);

  // --- Render scale ---
  const maxW = 300;
  const maxH = 300;
  const scale = Math.min(maxW / L.sheetW, maxH / L.sheetH);
  const sw = L.sheetW * scale;
  const sh = L.sheetH * scale;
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
            x={toSx(L.usable.x)} y={toSy(L.usable.y)}
            width={L.usable.w * scale}
            height={L.usable.h * scale}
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
          <text x={sheetX - 4} y={toSy(L.sheetH - mBottom) + 4} textAnchor="end"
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
