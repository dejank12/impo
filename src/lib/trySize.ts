// A sheet size typed in for one job (dk, 2026-12-30): what would this job give on 660 x 480?
// It stands in for the saved sizes of the selected machines and is never stored with them.
//
// A machine that cannot take the whole sheet gets it cut (dk, same day): 1000 x 700 for a Ricoh is
// 3 x 700 x 330, 4 x 500 x 330 and so on. Every even cut goes into the calculation and the job
// decides: rankForRun counts the BIG sheets the run uses, so both steps are optimised together.
import type { PaperSize, PrintDevice } from './types';

export interface SheetDims { width: number; height: number }

export interface TrialSheets {
  /** Temporary sheets: the whole size where it fits, otherwise the pieces it can be cut into. */
  papers: PaperSize[];
  /** Machines that work on cut pieces. */
  cut: PrintDevice[];
  /** Machines left out: they take neither the sheet nor any piece of it. */
  tooBig: PrintDevice[];
  /** That is every machine, so all are calculated on the whole sheet and the page says so. */
  beyondAll: boolean;
}

interface Sides { short: number; long: number }

/** Pieces smaller than about A4 are not offered, whatever the machine could feed. */
const SMALLEST: Sides = { short: 210, long: 297 };

/** Largest sheet the machine is known to take: its stated limit, or a saved size beyond it
 *  (the C9500 states 700 long and prints 940 banners). Null = nothing known. */
export function largestSheet(device: PrintDevice, saved: PaperSize[]): Sides | null {
  const known = saved.filter(p => p.deviceId === device.id).map(p => ({ width: p.width, height: p.height }));
  if (device.maxSheetWidth != null && device.maxSheetHeight != null) {
    known.push({ width: device.maxSheetWidth, height: device.maxSheetHeight });
  }
  if (known.length === 0) return null;
  return {
    short: Math.max(...known.map(p => Math.min(p.width, p.height))),
    long: Math.max(...known.map(p => Math.max(p.width, p.height))),
  };
}

function smallestPiece(device: PrintDevice): Sides {
  const w = device.minSheetWidth ?? 0, h = device.minSheetHeight ?? 0;
  return { short: Math.max(SMALLEST.short, Math.min(w, h)), long: Math.max(SMALLEST.long, Math.max(w, h)) };
}

export interface Piece { width: number; height: number; pieces: number }

/** Every way to cut the sheet into equal pieces the machine takes. A piece slightly over the limit
 *  is trimmed to it (1000 ÷ 3 = 333 becomes 330). */
export function cutsFor(size: SheetDims, max: Sides, min: Sides): Piece[] {
  const found: Piece[] = [];
  for (let across = 1; size.width / across >= min.short; across++) {
    for (let down = 1; size.height / down >= min.short; down++) {
      const w = Math.floor(size.width / across), h = Math.floor(size.height / down);
      // The machine's long side along the width of the big sheet, or along its height.
      for (const [mw, mh] of [[max.long, max.short], [max.short, max.long]]) {
        const pw = Math.min(w, mw), ph = Math.min(h, mh);
        const long = Math.max(pw, ph), short = Math.min(pw, ph);
        if (short >= min.short && long >= min.long) found.push({ width: long, height: short, pieces: across * down });
      }
    }
  }
  // A cut that gives no more pieces and no larger ones than another is of no use.
  const covers = (a: Piece, b: Piece) => a.pieces >= b.pieces && a.width >= b.width && a.height >= b.height;
  return found.filter((p, i) => !found.some((q, j) => j !== i && covers(q, p) && (!covers(p, q) || j < i)))
    .sort((a, b) => a.pieces - b.pieces || b.width * b.height - a.width * a.height);
}

export function trialSheets(size: SheetDims, devices: PrintDevice[], saved: PaperSize[]): TrialSheets {
  const short = Math.min(size.width, size.height);
  const long = Math.max(size.width, size.height);
  const name = `${size.width} x ${size.height}`;
  const whole = (d: PrintDevice): PaperSize => ({ id: `try-${d.id}-${size.width}x${size.height}`, deviceId: d.id, name, width: size.width, height: size.height });
  const papers: PaperSize[] = [];
  const cut: PrintDevice[] = [];
  const tooBig: PrintDevice[] = [];
  for (const d of devices) {
    const max = largestSheet(d, saved);
    if (!max || (short <= max.short && long <= max.long)) { papers.push(whole(d)); continue; }
    const pieces = cutsFor(size, max, smallestPiece(d));
    if (pieces.length === 0) { tooBig.push(d); continue; }
    cut.push(d);
    for (const p of pieces) {
      papers.push({
        id: `try-${d.id}-${size.width}x${size.height}-${p.pieces}x${p.width}x${p.height}`, deviceId: d.id,
        name: `${p.width} x ${p.height} (${name} ÷ ${p.pieces})`, width: p.width, height: p.height,
        cut: { width: size.width, height: size.height, pieces: p.pieces },
      });
    }
  }
  const beyondAll = devices.length > 0 && papers.length === 0;
  return { papers: beyondAll ? devices.map(whole) : papers, cut, tooBig, beyondAll };
}
