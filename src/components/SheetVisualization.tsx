import { ImpositionResult } from '@/lib/types';

interface SheetVisualizationProps {
  result: ImpositionResult;
  wr: number;
  hr: number;
  wpdf?: number;
  hpdf?: number;
  label?: string;
}

const SheetVisualization = ({ result, wr, hr, wpdf, hpdf, label }: SheetVisualizationProps) => {
  const { paper, cols, rows, orientation, waste, totalPagesPerSheet, device } = result;

  // Scale to fit within a max box
  const maxW = 320;
  const maxH = 200;
  const scale = Math.min(maxW / paper.width, maxH / paper.height);
  const sw = paper.width * scale;
  const sh = paper.height * scale;

  const pageW = (orientation === 'portrait' ? wr : hr) * scale;
  const pageH = (orientation === 'portrait' ? hr : wr) * scale;

  // Center the grid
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
          {waste}% waste
        </span>
      </div>

      <div className="flex justify-center">
        <svg width={sw + 2} height={sh + 2} className="border border-border rounded">
          {/* Sheet background */}
          <rect x={1} y={1} width={sw} height={sh} fill="hsl(var(--muted))" rx={2} />

          {/* Pages grid */}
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
          Layout: <span className="text-foreground font-semibold">{cols} × {rows}</span>
        </div>
        <div className="text-muted-foreground">
          Per sheet: <span className="text-foreground font-semibold">{totalPagesPerSheet}</span>
        </div>
        <div className="text-muted-foreground">
          Sheet: <span className="text-foreground font-semibold">{paper.width} × {paper.height}</span>
        </div>
        <div className="text-muted-foreground">
          Orientation: <span className="text-foreground font-semibold">{orientation}</span>
        </div>
        <div className="text-muted-foreground">
          Wr × Hr: <span className="text-foreground font-semibold">{wr.toFixed(1)} × {hr.toFixed(1)}</span>
        </div>
        {wpdf && hpdf && (
          <div className="text-muted-foreground">
            PDF: <span className="text-foreground font-semibold">{wpdf} × {hpdf}</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default SheetVisualization;
