// The layout chosen on the Imposition tab, handed to the colour check (dk, 2026-12-30).
// In the app itself both are tabs of one page. In Tools-Shtek they are two frames of it, Tabakomath
// (?ts=sheet) and Colorzilla (?ts=color): there the window around them (ui/shelf.js, tsToColour)
// passes the hand-off to `tabakomathReceive` in the other frame.
import type { BestImpositionJob } from './bestImposition';
import type { CoverageImposition } from './sheetCoverage';
import type { BindingType } from './types';

export interface ColourHandoff {
  fileName: string;
  bytes: ArrayBuffer;
  binding: BindingType;
  job: BestImpositionJob;
  imposition: CoverageImposition | null;
  paperId: string;
  /** Sewn work: what the operator set for the sets. Still to be confirmed in the colour check. */
  sets: { a: number | null; b: number | null; sizes: string };
}

type Host = { tsToColour?: (h: ColourHandoff) => void };
type Receiver = { tabakomathReceive?: (h: ColourHandoff) => void };

/** Read once, before the router may touch the address. */
const VIEW = /[?&]ts=(sheet|color)/.exec(window.location.search)?.[1];

const host = (): Host['tsToColour'] => {
  try { return window.parent !== window ? (window.parent as unknown as Host).tsToColour : undefined; } catch { return undefined; }
};

/** 'tab' = this page has the colour tab, 'colorzilla' = Tools-Shtek takes it over, null = nowhere to send. */
export function colourTarget(): 'tab' | 'colorzilla' | null {
  if (!VIEW) return 'tab';
  return VIEW === 'sheet' && host() ? 'colorzilla' : null;
}

export const sendToColorzilla = (h: ColourHandoff) => host()?.(h);

/** Colorzilla's frame listens; returns the clean-up. */
export function listenForHandoff(take: (h: ColourHandoff) => void): () => void {
  if (VIEW !== 'color') return () => {};
  const w = window as unknown as Receiver;
  w.tabakomathReceive = take;
  return () => { delete w.tabakomathReceive; };
}
