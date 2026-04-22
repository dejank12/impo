/**
 * Remote ink-coverage client. Calls the `ink-coverage-proxy` Lovable Cloud
 * edge function, which forwards the PDF to a Ghostscript microservice
 * (FastAPI on Render) running native `gs -sDEVICE=inkcov`.
 *
 * Returns per-page Press K (and CMY) coverage in the same shape as
 * `analyzePdfKCoverage` from gsRender.ts so call sites can swap freely.
 */

import { supabase } from '@/integrations/supabase/client';
import type { GsInkResult } from './gsRender';

interface RemotePage {
  page: number;
  C: number; // percent 0–100
  M: number;
  Y: number;
  K: number;
  TAC?: number;
}
interface RemoteResponse {
  pages: RemotePage[];
}

export async function analyzePdfKCoverageRemote(
  data: ArrayBuffer,
  fileName = 'document.pdf',
  onProgress?: (current: number, total: number) => void,
): Promise<GsInkResult[]> {
  onProgress?.(0, 1);

  const blob = new Blob([data], { type: 'application/pdf' });
  const form = new FormData();
  form.append('file', blob, fileName);

  const { data: resp, error } = await supabase.functions.invoke<RemoteResponse>(
    'ink-coverage-proxy',
    { body: form },
  );

  if (error) {
    throw new Error('Remote ink service failed: ' + error.message);
  }
  if (!resp || !Array.isArray(resp.pages)) {
    throw new Error('Remote ink service returned malformed response');
  }

  const results: GsInkResult[] = resp.pages.map(p => ({
    pageNumber: p.page,
    blackPct: p.K,
    cyanPct: p.C,
    magentaPct: p.M,
    yellowPct: p.Y,
  }));
  onProgress?.(results.length, results.length);
  return results;
}