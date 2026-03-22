import { ImpositionResult } from '@/lib/types';
import SheetVisualization from './SheetVisualization';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ResultsSectionProps {
  blockResults: ImpositionResult[];
  coverResults: ImpositionResult[];
  wrBlock: number;
  hrBlock: number;
  wrCover?: number;
  hrCover?: number;
  wpdf: number;
  hpdf: number;
}

const ResultsSection = ({
  blockResults, coverResults, wrBlock, hrBlock, wrCover, hrCover, wpdf, hpdf
}: ResultsSectionProps) => {
  const exportCSV = () => {
    const rows = [
      ['Type', 'Device', 'Paper', 'Layout', 'Pages/Sheet', 'Orientation', 'Waste %'],
      ...blockResults.map(r => [
        'Block', r.device.name, `${r.paper.name} (${r.paper.width}×${r.paper.height})`,
        `${r.cols}×${r.rows}`, String(r.totalPagesPerSheet), r.orientation, String(r.waste)
      ]),
      ...coverResults.map(r => [
        'Cover', r.device.name, `${r.paper.name} (${r.paper.width}×${r.paper.height})`,
        `${r.cols}×${r.rows}`, String(r.totalPagesPerSheet), r.orientation, String(r.waste)
      ]),
    ];
    const csv = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'imposition-results.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (blockResults.length === 0 && coverResults.length === 0) {
    return (
      <div className="text-center text-muted-foreground py-12">
        No results to display. Complete the steps above and press Calculate.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-lg">Results</h3>
        <Button variant="outline" size="sm" onClick={exportCSV} className="gap-1.5">
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </Button>
      </div>

      {blockResults.length > 0 && (
        <div>
          <h4 className="text-sm font-medium text-muted-foreground mb-3 uppercase tracking-wider">Book block imposition</h4>
          <div className="grid gap-4 md:grid-cols-2">
            {blockResults.slice(0, 8).map((r, i) => (
              <SheetVisualization
                key={i}
                result={r}
                wr={wrBlock}
                hr={hrBlock}
                wpdf={wpdf}
                hpdf={hpdf}
                label={i === 0 ? '★ Best' : undefined}
              />
            ))}
          </div>
        </div>
      )}

      {coverResults.length > 0 && (
        <div>
          <h4 className="text-sm font-medium text-muted-foreground mb-3 uppercase tracking-wider">Cover imposition</h4>
          <div className="grid gap-4 md:grid-cols-2">
            {coverResults.slice(0, 8).map((r, i) => (
              <SheetVisualization
                key={i}
                result={r}
                wr={wrCover || 0}
                hr={hrCover || 0}
                wpdf={wpdf}
                hpdf={hpdf}
                label={i === 0 ? '★ Best' : undefined}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ResultsSection;
