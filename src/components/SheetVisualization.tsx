import { ImpositionResult, MixedImpositionResult } from '@/lib/types';
import { calcInterGaps, type ProductionShape, type CoverPart } from '@/lib/calculations';
import { layoutSheet, layoutMixedSheet } from '@/lib/sheetGeometry';
import { useLanguage } from '@/contexts/LanguageContext';
import { prodWord } from '@/lib/translations';

interface SheetVisualizationProps {
  result: ImpositionResult;
  wr: number;
  hr: number;
  wpdf?: number;
  hpdf?: number;
  label?: string;
  cutMarks?: number;
  /** What one production holds; drives the page split drawn inside each slot. */
  shape?: ProductionShape;
  /** Longest side of the drawing in px (default 260). */
  size?: number;
  /** Drawing only — no header, no figures underneath (option cards). */
  compact?: boolean;
  /** The job's bleed: with it, a narrowed gap is quoted trim to trim. */
  bleed?: number;
  /** The proof (v4.0): dimension lines for the sheet and its margins. */
  rulers?: boolean;
  /** Just the drawing — no heading, no figures (thumbnails). */
  bare?: boolean;
}

/**
 * Trim rectangles inside one production, in mm relative to the production's
 * own top-left. The production box is the BLEED box — the trim sits inset by
 * whatever bleed the job carries, which is why a slot is bigger than the page.
 * `across` is the axis the pages sit side by side on before rotation.
 */
export function splitProduction(
  shape: ProductionShape,
  w: number,
  h: number,
  pageW: number | undefined,
  pageH: number | undefined,
  landscape: boolean
): { x: number; y: number; w: number; h: number; turned: boolean; part?: CoverPart }[] {
  // A cover lays its parts out flat: flap? | back | spine | front | flap?
  if (shape.kind === 'cover') {
    const total = shape.parts.reduce((a, p) => a + p.w, 0);
    if (total + 2 * shape.outer > w + 0.05 || shape.innerH + 2 * shape.outer > h + 0.05) return [];
    let x = (w - total) / 2;
    const y = (h - shape.innerH) / 2;
    const own = shape.parts.map(p => { const c = { x, y, w: p.w, h: shape.innerH, turned: false, part: p.part }; x += p.w; return c; });
    return landscape ? own.map(c => ({ ...c, x: h - c.y - c.h, y: c.x, w: c.h, h: c.w })) : own;
  }
  // Without the PDF's trim size there is nothing honest to draw inside.
  if (!pageW || !pageH) return [];
  // Work in the production's OWN frame (w x h) — pages always sit side by side
  // along its width — then rotate into the drawn frame for a landscape slot.
  const count = shape.kind === 'single' ? 1 : 2;
  const gap = shape.kind === 'pair' ? shape.gapMm : 0;
  const bleedX = (w - count * pageW - gap) / 2;
  const bleedY = (h - pageH) / 2;
  if (bleedX < -0.01 || bleedY < -0.01) return []; // dims disagree — draw nothing
  const cells: { x: number; y: number; w: number; h: number; turned: boolean }[] = [];
  for (let i = 0; i < count; i++) {
    const x = bleedX + i * (pageW + gap);
    // A perfect-bound pair has its second page turned 180°; a spread folds.
    cells.push({ x, y: bleedY, w: pageW, h: pageH, turned: shape.kind === 'pair' && i === 1 });
  }
  if (!landscape) return cells;
  // 90° turn: the drawn slot is h wide and w tall (that is what layoutSheet
  // hands back), so own-frame (x, y) lands at (h - y - height, x).
  return cells.map(c => ({ x: h - c.y - c.h, y: c.x, w: c.h, h: c.w, turned: c.turned }));
}

/** Above this the space between productions is leftover sheet, not a gap
 *  anyone cuts to: "Gap between rows: 228 mm" read like a cutting measure. */
const FREE_SPACE_MM = 20;

/** Room around the sheet for the crop ticks to live in. */
const VIZ_PAD = 8;

const SheetVisualization = ({ result, wr, hr, wpdf, hpdf, label, cutMarks = 0, shape = { kind: 'single' }, size = 260, compact = false, bleed, rulers = false, bare = false }: SheetVisualizationProps) => {
  const { t } = useLanguage();
  // Rulers need room outside the sheet for their dimension lines.
  const pad = rulers ? 30 : VIZ_PAD;
  const { paper, cols, rows, orientation, waste, totalPagesPerSheet, device } = result;

  // Sheet is drawn short-side-horizontal — that is how calcImposition reasons
  // about it (cols along the short side). See sheetGeometry.ts.
  const L = layoutSheet(result, wr, hr, cutMarks);
  const maxW = size;
  const maxH = size;
  const scale = Math.min(maxW / L.sheetW, maxH / L.sheetH);
  const sw = L.sheetW * scale;
  const sh = L.sheetH * scale;

  // Productions numbered the way a person reads the sheet: top row first,
  // left to right. The layout builds them column-major, so sort.
  const ordered = L.pages
    .map(p => ({ p }))
    .sort((a, b) => (Math.abs(a.p.y - b.p.y) > 0.01 ? a.p.y - b.p.y : a.p.x - b.p.x))
    .map((e, i) => ({ ...e, n: i + 1 }));

  const stroke = L.overflow
    ? { fill: 'hsl(var(--destructive) / 0.12)', line: 'hsl(var(--destructive))', text: 'hsl(var(--destructive))' }
    : { fill: 'hsl(var(--primary) / 0.12)', line: 'hsl(var(--primary))', text: 'hsl(var(--primary))' };

  const cellsPerProduction = shape.kind === 'single' || shape.kind === 'cover' ? 1 : 2;
  const numSize = Math.max(7, Math.min(16, (Math.min(L.pageW / cellsPerProduction, L.pageH) * scale) * 0.4));

  // Outer crop ticks: one pair per production edge, sitting in the sheet margin
  // the way they do on the press sheet — never between two productions.
  const cropTicks: { x1: number; y1: number; x2: number; y2: number }[] = [];
  if (L.pages.length > 0) {
    const TICK = 4;
    const uniq = (ns: number[]) => [...new Set(ns.map(n => Math.round(n * 100) / 100))];
    const xs = uniq(L.pages.flatMap(p => [p.x, p.x + p.w]));
    const ys = uniq(L.pages.flatMap(p => [p.y, p.y + p.h]));
    const top = Math.min(...L.pages.map(p => p.y));
    const bottom = Math.max(...L.pages.map(p => p.y + p.h));
    const left = Math.min(...L.pages.map(p => p.x));
    const right = Math.max(...L.pages.map(p => p.x + p.w));
    for (const x of xs) {
      const px = pad + x * scale;
      cropTicks.push({ x1: px, y1: pad + top * scale - 2, x2: px, y2: pad + top * scale - 2 - TICK });
      cropTicks.push({ x1: px, y1: pad + bottom * scale + 2, x2: px, y2: pad + bottom * scale + 2 + TICK });
    }
    for (const y of ys) {
      const py = pad + y * scale;
      cropTicks.push({ x1: pad + left * scale - 2, y1: py, x2: pad + left * scale - 2 - TICK, y2: py });
      cropTicks.push({ x1: pad + right * scale + 2, y1: py, x2: pad + right * scale + 2 + TICK, y2: py });
    }
  }

  return (
    <div className={compact || bare ? '' : 'space-y-3'}>
      {!compact && !bare && !rulers && <div className="flex items-center justify-between">
        <div>
          <h4 className="font-semibold text-sm">{device.name}</h4>
          {label && <span className="text-xs text-primary font-medium">{label}</span>}
        </div>
        <span className="text-sm font-mono text-muted-foreground">
          {waste}% {t('waste')}
        </span>
      </div>}

      <div className="flex justify-center">
        <svg width={sw + 2 * pad} height={sh + 2 * pad} className="max-w-full h-auto" viewBox={`0 0 ${sw + 2 * pad} ${sh + 2 * pad}`}>
          {/* Sheet */}
          <rect x={pad} y={pad} width={sw} height={sh} fill="hsl(var(--card))"
            stroke="hsl(var(--foreground) / 0.35)" strokeWidth={1} />
          {/* Printable area (inside device margins) */}
          <rect
            x={pad + L.usable.x * scale}
            y={pad + L.usable.y * scale}
            width={L.usable.w * scale}
            height={L.usable.h * scale}
            fill="hsl(var(--background) / 0.65)"
            stroke="hsl(var(--border))"
            strokeWidth={0.6}
            strokeDasharray="3 2"
          />
          {ordered.map(({ p, n }) => {
            const px = pad + p.x * scale;
            const py = pad + p.y * scale;
            const pw = p.w * scale;
            const ph = p.h * scale;
            const cells = splitProduction(shape, wr, hr, wpdf, hpdf, orientation === 'landscape');
            return (
              <g key={n}>
                {/* the production = the bleed box */}
                <rect x={px} y={py} width={pw} height={ph} rx={1}
                  fill={stroke.fill} stroke={stroke.line} strokeWidth={0.9} />
                {/* the page(s) inside it, trim size */}
                {cells.map((c, ci) => {
                  const cx = px + c.x * scale;
                  const cy = py + c.y * scale;
                  const cw = c.w * scale;
                  const ch = c.h * scale;
                  // Cover parts: the spine tinted, flaps faint, the number on the front.
                  const fill = c.part === 'spine' ? 'hsl(var(--primary) / 0.28)'
                    : c.part === 'flap' ? 'hsl(var(--background) / 0.45)' : 'hsl(var(--background) / 0.85)';
                  const label = !c.part || c.part === 'front' ? String(n) : c.part === 'back' ? t('coverBackShort') : '';
                  return (
                    <g key={ci}>
                      <rect x={cx} y={cy} width={cw} height={ch}
                        fill={fill} stroke={stroke.line} strokeWidth={0.5} strokeDasharray={c.part === 'flap' ? '2 2' : undefined} />
                      {label && (
                        <text x={cx + cw / 2} y={cy + ch / 2} textAnchor="middle" dominantBaseline="central"
                          fontSize={c.part === 'back' ? numSize * 0.6 : numSize} fontWeight={c.part === 'back' ? 400 : 600}
                          fill={c.part === 'back' ? 'hsl(var(--muted-foreground))' : stroke.text}
                          transform={c.turned ? `rotate(180 ${cx + cw / 2} ${cy + ch / 2})` : undefined}>
                          {label}
                        </text>
                      )}
                    </g>
                  );
                })}
                {cells.length === 0 && (
                  <text x={px + pw / 2} y={py + ph / 2} textAnchor="middle" dominantBaseline="central"
                    fontSize={numSize} fontWeight={600} fill={stroke.text}>{n}</text>
                )}
                {/* spine gap between a pair — the 4 mm the shop measures */}
                {cells.length === 2 && shape.kind === 'pair' && (
                  orientation === 'portrait' ? (
                    <line x1={px + (cells[0].x + cells[0].w) * scale} y1={py}
                      x2={px + (cells[0].x + cells[0].w) * scale} y2={py + ph}
                      stroke="hsl(var(--primary))" strokeWidth={0.5} strokeDasharray="2 2" opacity={0.7} />
                  ) : (
                    <line x1={px} y1={py + (cells[1].y) * scale}
                      x2={px + pw} y2={py + (cells[1].y) * scale}
                      stroke="hsl(var(--primary))" strokeWidth={0.5} strokeDasharray="2 2" opacity={0.7} />
                  )
                )}
              </g>
            );
          })}
          {rulers && L.pages.length > 0 && (() => {
            const left = Math.min(...L.pages.map(p => p.x));
            const top = Math.min(...L.pages.map(p => p.y));
            const right = Math.max(...L.pages.map(p => p.x + p.w));
            const bottom = Math.max(...L.pages.map(p => p.y + p.h));
            return (
              <g data-testid="proof-rulers">
                <Dim horizontal from={pad} to={pad + sw} at={pad - 12} label={L.sheetW} />
                <Dim from={pad} to={pad + sh} at={pad - 12} label={L.sheetH} />
                {left > 0.5 && <Dim horizontal from={pad} to={pad + left * scale} at={pad + sh + 14} label={left} />}
                {L.sheetW - right > 0.5 && <Dim horizontal from={pad + right * scale} to={pad + sw} at={pad + sh + 14} label={L.sheetW - right} />}
                {top > 0.5 && <Dim from={pad} to={pad + top * scale} at={pad + sw + 16} label={top} />}
                {L.sheetH - bottom > 0.5 && <Dim from={pad + bottom * scale} to={pad + sh} at={pad + sw + 16} label={L.sheetH - bottom} />}
              </g>
            );
          })()}
          {/* Crop ticks in the margins, at every production edge */}
          {cropTicks.map((tk, i) => (
            <line key={i} x1={tk.x1} y1={tk.y1} x2={tk.x2} y2={tk.y2}
              stroke="hsl(var(--foreground))" strokeWidth={0.5} opacity={0.55} />
          ))}
        </svg>
      </div>

      {!compact && !bare && <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs font-mono">
        <div className="text-muted-foreground">
          {t('layout')} <span className="text-foreground font-semibold">{cols} × {rows}</span>
        </div>
        <div className="text-muted-foreground">
          {t('perSheetLabel')} <span className="text-foreground font-semibold">{
            // A pair or spread carries two pages; "Per sheet: 2" read as two pages
            // when it meant two pairs (dk, 2026-10-01).
            shape.kind === 'single'
              ? totalPagesPerSheet
              : shape.kind === 'cover'
              ? t('perSheetCovers').replace('{n}', String(totalPagesPerSheet))
              : t(shape.kind === 'pair' ? 'perSheetPairs' : 'perSheetSpreads')
                  .replace('{n}', String(totalPagesPerSheet)).replace('{prod}', prodWord(totalPagesPerSheet)).replace('{p}', String(totalPagesPerSheet * 2))
          }</span>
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
          // A narrowed gap is carried as a negative gutter between bleed boxes;
          // the operator measures it trim to trim, so quote it that way.
          const trim = (g: number, carried: number | undefined) =>
            carried !== undefined && bleed !== undefined ? `${(g + 2 * bleed).toFixed(1)} ${t('gapUnit')} ${t('trimToTrim')}` : `${g.toFixed(1)} ${t('gapUnit')}`;
          return (
            <>
              {cols > 1 && (
                <div className="text-muted-foreground">
                  {t(gapH > FREE_SPACE_MM ? 'freeBetweenColumns' : 'gapBetweenColumns')} <span className="text-foreground font-semibold">{trim(gapH, result.gutterH)}</span>
                </div>
              )}
              {rows > 1 && (
                <div className="text-muted-foreground">
                  {t(gapV > FREE_SPACE_MM ? 'freeBetweenRows' : 'gapBetweenRows')} <span className="text-foreground font-semibold">{trim(gapV, result.gutterV)}</span>
                </div>
              )}
            </>
          );
        })()}
      </div>}
    </div>
  );
};

// --- Mixed orientation visualization ---

/**
 * A dimension line with end ticks and a millimetre label — the distances an
 * operator actually measures on the press sheet. Replaces the bare "3mm" that
 * used to float in the corner with nothing pointing at it.
 */
const Dim = ({
  from,
  to,
  at,
  label,
  horizontal = false,
  accent = false,
}: {
  from: number;
  to: number;
  at: number;
  label: number;
  horizontal?: boolean;
  accent?: boolean;
}) => {
  const color = accent ? 'hsl(var(--destructive))' : 'hsl(var(--muted-foreground))';
  const mid = (from + to) / 2;
  const text = `${Number.isInteger(Math.round(label * 10) / 10) ? Math.round(label) : label.toFixed(1)} mm`;
  const stroke = { stroke: color, strokeWidth: 0.75 };
  const font = { fontSize: 11, fill: color, className: 'font-mono' } as const;

  if (horizontal) {
    return (
      <g>
        <line x1={from} y1={at} x2={to} y2={at} {...stroke} />
        <line x1={from} y1={at - 3} x2={from} y2={at + 3} {...stroke} />
        <line x1={to} y1={at - 3} x2={to} y2={at + 3} {...stroke} />
        <text x={mid} y={at - 4} textAnchor="middle" {...font}>{text}</text>
      </g>
    );
  }
  return (
    <g>
      <line x1={at} y1={from} x2={at} y2={to} {...stroke} />
      <line x1={at - 3} y1={from} x2={at + 3} y2={from} {...stroke} />
      <line x1={at - 3} y1={to} x2={at + 3} y2={to} {...stroke} />
      <text x={at - 4} y={mid} textAnchor="middle" transform={`rotate(-90 ${at - 4} ${mid})`} {...font}>
        {text}
      </text>
    </g>
  );
};

interface MixedSheetVisualizationProps {
  result: MixedImpositionResult;
  wr: number;
  hr: number;
  label?: string;
  cutMarks?: number;
  size?: number;
  /** Drawing only (option cards). */
  compact?: boolean;
  /** Inside the proof box: no card of its own, no repeated machine / waste line. */
  plain?: boolean;
}

export const MixedSheetVisualization = ({ result, wr, hr, label, cutMarks = 0, size = 300, compact = false, plain = false }: MixedSheetVisualizationProps) => {
  const { t } = useLanguage();
  const { paper, zoneA, zoneB, splitDirection, waste, totalPagesPerSheet, device } = result;

  // Geometry (short side horizontal — see sheetGeometry.ts).
  const L = layoutMixedSheet(result, wr, hr, cutMarks);
  const { cutAxis, cutPos: cutPosMm } = L;
  const a = L.zoneA;
  const b = L.zoneB;

  // --- Render scale ---
  const maxW = size;
  const maxH = size;
  const scale = Math.min(maxW / L.sheetW, maxH / L.sheetH);
  const sw = L.sheetW * scale;
  const sh = L.sheetH * scale;
  // Room for the dimension lines: edge -> block -> block -> edge along the cut
  // axis, and edge -> block on the other one.
  const PAD_LEFT = 46;
  const PAD_RIGHT = 52;
  const PAD_TOP = 26;
  const PAD_BOTTOM = 34;
  const sheetX = PAD_LEFT;
  const sheetY = PAD_TOP;
  const svgW = sw + PAD_LEFT + PAD_RIGHT;
  const svgH = sh + PAD_TOP + PAD_BOTTOM;
  const toSx = (mm: number) => sheetX + mm * scale;
  const toSy = (mm: number) => sheetY + mm * scale;

  /** Spans to dimension across the spread axis: edge gap, the gap between two
   *  productions (all inner gaps are equal), and the far edge gap. */
  const spread = (zl: typeof a) => {
    const axis = cutAxis === 'x' ? 'y' : 'x';
    const size = cutAxis === 'x' ? 'h' : 'w';
    const sheetEnd = cutAxis === 'x' ? L.sheetH : L.sheetW;
    const page = cutAxis === 'x' ? zl.pageH : zl.pageW;
    const starts = [...new Set(zl.pages.map(p => p[axis]))].sort((m, n) => m - n);
    const spans = [{ from: 0, to: starts[0] }];
    if (starts.length > 1) spans.push({ from: starts[0] + page, to: starts[1] });
    spans.push({ from: starts[starts.length - 1] + page, to: sheetEnd });
    return spans.filter(s => s.to - s.from > 0.05 && s.to > s.from);
  };

  return (
    <div className={compact ? '' : plain ? 'space-y-3' : 'rounded-lg border bg-card p-4 space-y-3'}>
      {!compact && !plain && <div className="flex items-center justify-between">
        <div>
          <h4 className="font-semibold text-sm">{device.name}</h4>
          {label && <span className="text-xs text-primary font-medium">{label}</span>}
        </div>
        <span className="text-sm font-mono text-muted-foreground">
          {waste}% {t('waste')}
        </span>
      </div>}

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

          {/* Dimensions the operator measures on the press sheet. Along the cut
              axis: sheet edge -> A -> gap between the groups -> B -> edge.
              Across it, per zone: edge gap, gap between productions, edge gap.
              Left out of the small option-card drawing, where they are noise. */}
          {!compact && (cutAxis === 'x' ? (
            <>
              <Dim horizontal from={toSx(0)} to={toSx(L.edgeToA)} at={sheetY - 12} label={L.edgeToA} />
              <Dim horizontal from={toSx(L.cutPos - L.betweenZones / 2)} to={toSx(L.cutPos + L.betweenZones / 2)}
                at={sheetY - 12} label={L.betweenZones} accent />
              <Dim horizontal from={toSx(L.sheetW - L.bToEdge)} to={toSx(L.sheetW)} at={sheetY - 12} label={L.bToEdge} />
              {spread(a).map((d, i) => (
                <Dim key={`a${i}`} from={toSy(d.from)} to={toSy(d.to)} at={sheetX - 6} label={d.to - d.from} />
              ))}
              {spread(b).map((d, i) => (
                <Dim key={`b${i}`} from={toSy(d.from)} to={toSy(d.to)} at={sheetX + sw + 12} label={d.to - d.from} />
              ))}
            </>
          ) : (
            <>
              <Dim from={toSy(0)} to={toSy(L.edgeToA)} at={sheetX - 6} label={L.edgeToA} />
              <Dim from={toSy(L.cutPos - L.betweenZones / 2)} to={toSy(L.cutPos + L.betweenZones / 2)}
                at={sheetX - 6} label={L.betweenZones} accent />
              <Dim from={toSy(L.sheetH - L.bToEdge)} to={toSy(L.sheetH)} at={sheetX - 6} label={L.bToEdge} />
              {spread(a).map((d, i) => (
                <Dim key={`a${i}`} horizontal from={toSx(d.from)} to={toSx(d.to)} at={sheetY - 12} label={d.to - d.from} />
              ))}
              {spread(b).map((d, i) => (
                <Dim key={`b${i}`} horizontal from={toSx(d.from)} to={toSx(d.to)} at={sheetY + sh + 20} label={d.to - d.from} />
              ))}
            </>
          ))}
        </svg>
      </div>

      {!compact && <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs font-mono">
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
          {t('split')} <span className="text-foreground font-semibold">{splitDirection === 'horizontal' ? t('horizontal') : t('vertical')} @ {cutPosMm.toFixed(1)}mm</span>
        </div>
        <div className="text-muted-foreground">
          {t('sheet')} <span className="text-foreground font-semibold">{paper.width} × {paper.height}</span>
        </div>
        <div className="text-muted-foreground">
          {t('vizEdgeToA')}: <span className="text-foreground font-semibold">{L.edgeToA.toFixed(1)} {t('gapUnit')}</span>
        </div>
        <div className="text-muted-foreground">
          {t('vizBetweenZones')}: <span className="text-foreground font-semibold">{L.betweenZones.toFixed(1)} {t('gapUnit')}</span>
        </div>
        <div className="text-muted-foreground">
          {t('vizBToEdge')}: <span className="text-foreground font-semibold">{L.bToEdge.toFixed(1)} {t('gapUnit')}</span>
        </div>
        {/* Gaps come from the layout that was just drawn, not from a separate
            calculation — the picture and the number are the same thing. */}
        {([[zoneA, a, t('zoneA')], [zoneB, b, t('zoneB')]] as const).flatMap(([zone, zl, name]) => {
          const rows: JSX.Element[] = [];
          if (zone.cols > 1) rows.push(
            <div key={`${name}-h`} className="text-muted-foreground">
              {name} {t('gapBetweenColumns')} <span className="text-foreground font-semibold">{zl.gapH.toFixed(1)} {t('gapUnit')}</span>
            </div>
          );
          if (zone.rows > 1) rows.push(
            <div key={`${name}-v`} className="text-muted-foreground">
              {name} {t('gapBetweenRows')} <span className="text-foreground font-semibold">{zl.gapV.toFixed(1)} {t('gapUnit')}</span>
            </div>
          );
          return rows;
        })}
        {(a.tight || b.tight) && (
          <div className="col-span-2 text-warning">{t('vizCutMarksTight')}</div>
        )}
      </div>}
    </div>
  );
};

export default SheetVisualization;
