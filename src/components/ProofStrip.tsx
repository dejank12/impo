import { useMemo } from 'react';
import { Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import SheetVisualization, { MixedSheetVisualization } from './SheetVisualization';
import { useLanguage } from '@/contexts/LanguageContext';
import { fillVars } from '@/lib/exportGuard';
import { bigSheets, calcMixedImposition, calcRealDimensions, pagesPerProduction, productionShape, resultPages, sheetsForRun } from '@/lib/calculations';
import { calcWithChoice, choiceFromOption, type AdvisorOption, type PackingChoice } from '@/lib/packingAdvisor';
import type { BindingType, ImpositionResult, MixedImpositionResult, PdfInfo, PrintDevice, PaperSize } from '@/lib/types';

interface Props {
  /** One result per machine × sheet, cheapest for the run first. */
  sheets: ImpositionResult[];
  /** Packing options that beat their own sheet (narrower gaps, white margin…). */
  options: AdvisorOption[];
  active: PackingChoice | null;
  pdf: PdfInfo;
  bleed: number;
  binding: BindingType;
  /** Cut marks as the job has them set (not as an option changed them). */
  cutMarks: number;
  runSize: number;
  sides: number;
  devices: PrintDevice[];
  papers: PaperSize[];
  onPick: (choice: PackingChoice) => void;
  onBack: () => void;
}

interface Tile {
  key: string;
  result: ImpositionResult;
  choice: PackingChoice | null;
  /** The condition an option puts on the file, in the shop's words. */
  condition?: string;
  selected: boolean;
  /** The cheapest sheet for the run at standard settings. */
  isBest?: boolean;
  /** A mixed-orientation option: drawn from this, `result` only carries the counts. */
  mixed?: MixedImpositionResult;
  /** Production size the mixed layout was counted with (its own bleed). */
  mixedDims?: { wr: number; hr: number };
}

const MAX_SHEETS = 6;
const MAX_OPTIONS = 3;

/**
 * The other ways to print the job, drawn (Imposinator Proof, v4.0): each is a
 * small proof of its sheet with the figures that cost it. One click puts it on
 * the light table — the big proof, the numbers, the report and the CSV all
 * follow that one selection. No confirm dialog: "Back to best" undoes it.
 */
const ProofStrip = ({ sheets, options, active, pdf, bleed, binding, cutMarks, runSize, sides, devices, papers, onPick, onBack }: Props) => {
  const { t } = useLanguage();
  const b = Math.max(0, bleed);
  const plainChoice = (r: ImpositionResult): PackingChoice => ({
    deviceId: r.device.id,
    paperId: r.paper.id,
    cutMarks,
    singles: !!r.singles,
    mixed: !!r.mixed,
    expectPages: resultPages(r),
    cls: 0,
    need: { side: 0, headFoot: 0 },
    trimGap: { short: 2 * b, long: 2 * b },
  });
  const isPlain = (c: PackingChoice | null) => !!c && !c.gaps && !c.relief && !c.mixed;
  /** The sheet as the ranking has it: a plain grid, or mixed at the job's own bleed and cut marks. */
  const isSheet = (c: PackingChoice, r: ImpositionResult) => (r.mixed
    ? c.mixed && c.mixedBleed === undefined && c.cutMarks === cutMarks : isPlain(c))
    && c.deviceId === r.device.id && c.paperId === r.paper.id && c.singles === !!r.singles;

  const tiles = useMemo<Tile[]>(() => {
    // Variety first: the best sheet, then the best of every other machine,
    // then the next cheapest — six near-identical B1 sizes tell nobody anything.
    const picked: ImpositionResult[] = [];
    const seenDev = new Set<string>();
    for (const r of sheets) if (!seenDev.has(r.device.id)) { seenDev.add(r.device.id); picked.push(r); }
    // Best is mixed: the best without mixing is the first thing to compare it with.
    const plain = sheets[0]?.mixed ? sheets.find(r => !r.mixed) : undefined;
    if (plain && !picked.includes(plain)) picked.splice(1, 0, plain);
    for (const r of sheets) if (picked.length < MAX_SHEETS && !picked.includes(r)) picked.push(r);
    const shown = picked.slice(0, MAX_SHEETS).sort((a, c) => sheets.indexOf(a) - sheets.indexOf(c));
    const out: Tile[] = shown.map((r, i) => ({
      key: `s:${r.device.id}|${r.paper.id}${r.mixed ? '|m' : ''}`,
      ...(r.mixed ? { mixed: r.mixed, mixedDims: calcRealDimensions(pdf, bleed, r.singles ? 'free-bind' : binding), condition: [t('packMixed'), r.singles ? t('packSingles') : ''].filter(Boolean).join(', ') } : {}),
      result: r,
      choice: plainChoice(r),
      isBest: r === sheets[0],
      selected: active
        ? isSheet(active, r)
        : i === 0,
    }));
    for (const o of options.filter(o => !o.mixed).slice(0, MAX_OPTIONS)) {
      const choice = choiceFromOption(o, bleed);
      const device = devices.find(d => d.id === o.device.id) ?? o.device;
      const paper = papers.find(p => p.id === o.paper.id) ?? o.paper;
      const r = calcWithChoice(pdf, bleed, binding, choice, device, paper)
        .map(x => ({ ...x, pagesPerProduction: choice.singles ? 1 : pagesPerProduction(binding), ...(choice.singles ? { singles: true } : {}) }))
        .sort((a, c) => resultPages(c) - resultPages(a))[0];
      if (!r) continue;
      const cond: string[] = [];
      if (choice.gaps) cond.push(fillVars(t('proofGap'), { mm: Math.round(Math.min(choice.trimGap.short, choice.trimGap.long) * 10) / 10 }));
      if (o.need.side > 0 || o.need.headFoot > 0) cond.push(fillVars(t('proofWhite'), { mm: Math.round(Math.max(o.need.side, o.need.headFoot) * 10) / 10 }));
      if (choice.cutMarks < cutMarks) cond.push(fillVars(t('proofCutMarks'), { mm: choice.cutMarks }));
      out.push({
        key: `o:${o.device.id}|${o.paper.id}|${choice.trimGap.short}|${choice.trimGap.long}|${choice.cutMarks}`,
        result: r,
        choice,
        condition: cond.join(', '),
        selected: !!active && !isPlain(active) && !active.mixed && active.deviceId === choice.deviceId && active.paperId === choice.paperId
          && active.trimGap.short === choice.trimGap.short && active.trimGap.long === choice.trimGap.long,
      });
    }
    // Mixed orientation the advisor found (often with less bleed or smaller
    // marks): the best one per sheet, at most two, so "5 instead of 4 if ..."
    // is on the table and not hidden in the Options tab. Perfect binding laid
    // out as single pages counts too (dk, 2026-12-07).
    const seenMixed = new Set<string>();
    // Mixed at the job's own settings is already among the sheets above when it is the best there.
    const onStrip = (o: AdvisorOption) => o.mixedBleed === undefined && o.cutMarks === cutMarks
      && shown.some(r => r.mixed && r.device.id === o.device.id && r.paper.id === o.paper.id);
    for (const o of options.filter(o => o.mixed && !onStrip(o))) {
      const k = `${o.device.id}|${o.paper.id}`;
      if (seenMixed.has(k) || seenMixed.size >= 2) continue;
      seenMixed.add(k);
      const choice = choiceFromOption(o, bleed);
      const device = devices.find(d => d.id === o.device.id) ?? o.device;
      const paper = papers.find(p => p.id === o.paper.id) ?? o.paper;
      const dims = calcRealDimensions(pdf, o.mixedBleed ?? bleed, o.singles ? 'free-bind' : binding);
      const m = calcMixedImposition(dims.wr, dims.hr, device, paper, choice.cutMarks);
      if (!m) continue;
      const r: ImpositionResult = {
        device, paper, cols: m.totalPagesPerSheet, rows: 1, orientation: m.zoneA.orientation, waste: m.waste,
        totalPagesPerSheet: m.totalPagesPerSheet, usedWidth: 0, usedHeight: 0,
        printableWidth: m.printableWidth, printableHeight: m.printableHeight,
        pagesPerProduction: o.singles ? 1 : pagesPerProduction(binding), ...(o.singles ? { singles: true } : {}),
      };
      const cond = [t('packMixed')];
      if (o.singles) cond.push(t('packSingles'));
      if (o.mixedBleed !== undefined) cond.push(fillVars(t('proofBleed'), { mm: o.mixedBleed }));
      if (choice.cutMarks < cutMarks) cond.push(fillVars(t('proofCutMarks'), { mm: choice.cutMarks }));
      out.push({
        key: `m:${k}|${o.mixedBleed ?? b}|${choice.cutMarks}`,
        result: r, choice, mixed: m, mixedDims: dims,
        condition: cond.join(', '),
        selected: !!active?.mixed && active.deviceId === choice.deviceId && active.paperId === choice.paperId
          && active.cutMarks === choice.cutMarks && active.mixedBleed === choice.mixedBleed && active.singles === choice.singles,
      });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheets, options, active, pdf, bleed, binding, cutMarks, devices, papers]);

  if (tiles.length < 2 && !active) return null;
  const pdfPages = pdf.pages;
  // Pieces of a typed size are compared by the big sheets they come from (v4.30).
  const inBig = papers.some(p => p.cut);
  const bestSheets = sheets[0] ? bigSheets(sheets[0].paper, sheetsForRun(sheets[0], pdfPages, runSize, sides, binding)) : null;

  return (
    <section className="space-y-2" data-testid="proof-strip">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold">{t('proofOthers')}</h3>
        {active && (
          <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-primary" onClick={onBack} data-testid="proof-back">
            <Undo2 className="h-3.5 w-3.5" />
            {t('proofBack')}
          </Button>
        )}
      </div>
      <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">
        {tiles.map(tile => {
          const r = tile.result;
          const dims = calcRealDimensions(pdf, bleed, r.singles ? 'free-bind' : binding);
          const pages = resultPages(r);
          const run = bigSheets(r.paper, sheetsForRun(r, pdfPages, runSize, sides, binding));
          return (
            <button
              key={tile.key}
              type="button"
              onClick={() => { if (!tile.selected && tile.choice) onPick(tile.choice); }}
              aria-pressed={tile.selected}
              data-testid="proof-tile"
              className={`group w-40 shrink-0 rounded-md border bg-card p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                tile.selected ? 'border-primary ring-1 ring-primary' : 'hover:border-foreground/40'
              }`}
            >
              <div className="pointer-events-none flex h-28 items-center justify-center">
                {tile.mixed && tile.mixedDims ? (
                  <MixedSheetVisualization result={tile.mixed} wr={tile.mixedDims.wr} hr={tile.mixedDims.hr}
                    cutMarks={tile.choice?.cutMarks ?? cutMarks} size={100} compact />
                ) : (
                <SheetVisualization
                  result={r}
                  wr={dims.wr}
                  hr={dims.hr}
                  wpdf={pdf.width}
                  hpdf={pdf.height}
                  cutMarks={tile.choice?.cutMarks ?? cutMarks}
                  shape={productionShape(r.singles ? 'free-bind' : binding)}
                  size={100}
                  bare
                />
                )}
              </div>
              <div className="mt-1 flex items-center gap-1.5">
                <span className="truncate text-sm font-medium leading-tight" title={r.paper.name}>{r.paper.cut ? `${r.paper.width} x ${r.paper.height}` : r.paper.name}</span>
                {tile.isBest && <span className="shrink-0 rounded-sm bg-primary px-1.5 text-xs font-semibold leading-5 text-primary-foreground" data-testid="proof-best-tag">{t('proofBestTag')}</span>}
              </div>
              <div className="truncate text-xs text-muted-foreground">{r.device.name}</div>
              {r.paper.cut && <div className="truncate text-xs text-muted-foreground">{fillVars(t(r.paper.cut.pieces === 1 ? 'cutTileOne' : 'cutTile'), { n: r.paper.cut.pieces })}</div>}
              <div className="mt-1 flex items-baseline justify-between font-mono text-sm">
                <span><span className="font-semibold">{pages}</span> <span className="text-muted-foreground">{t('proofPp')}</span></span>
                <span><span className="font-semibold">{run.toLocaleString()}</span> <span className="text-muted-foreground">{t(inBig ? 'cutTileSheets' : 'proofSh')}</span></span>
              </div>
              {!tile.isBest && bestSheets !== null && run !== bestSheets && (
                <div className="text-right font-mono text-xs text-muted-foreground">
                  {run > bestSheets ? fillVars(t('proofTileMore'), { n: (run - bestSheets).toLocaleString() }) : fillVars(t('proofTileFewer'), { n: (bestSheets - run).toLocaleString() })}
                </div>
              )}
              {tile.condition && <div className="mt-1 text-xs leading-snug text-warning">{tile.condition}</div>}
            </button>
          );
        })}
      </div>
    </section>
  );
};

export default ProofStrip;
