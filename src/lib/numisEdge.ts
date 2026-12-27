import type { SupabaseClient } from '@supabase/supabase-js';
import { BACKEND_URL, callEdgeFunction } from '@/lib/supabase';
import { NUMIS_EDGE_FUNCTION, readNumisEdgeProduction, validateNumisEdgeResult, type NumisEdgeScope } from '@/lib/numisEdgeContract';
import { archiveNumisEdgeOriginal } from '@/lib/numisEdgeOriginal';
import { numisEdgeProcessingCopy } from '@/lib/numisEdgeInput';
import { verifyNumisEdgePng } from '@/lib/numisEdgePng';
interface NumisEdgeRequest extends NumisEdgeScope { client: SupabaseClient; original: string; signal: AbortSignal; check: () => Promise<void>; }
/** One shared production invocation per face. Never calls experiments, a legacy engine or local masking. */
export async function prepareNumisEdgePhoto({ client, userId, tenantId, original, signal, check }: NumisEdgeRequest): Promise<Record<string, unknown>> {
  await check();
  const status = await callEdgeFunction(NUMIS_EDGE_FUNCTION, { route: 'status' }, client, { signal });
  if (status.error) throw new Error(`${status.error.displayMessage}. Original retained; retry NumisEdge.`);
  const production = readNumisEdgeProduction(status.data);
  const scope = { userId, tenantId }, archived = await archiveNumisEdgeOriginal(client, scope, original, signal, check);
  const imageDataUrl = await numisEdgeProcessingCopy(archived.blob, signal);
  await check();
  console.log('[SWISH NumisEdge] Production face request', { version: production.versionId, buildHash: production.buildHash });
  const result = await callEdgeFunction(NUMIS_EDGE_FUNCTION, { tenantId, nicheId: 'coins', originalPath: archived.originalPath, imageDataUrl }, client, { signal });
  if (result.error) throw new Error(`${result.error.displayMessage}. Original retained; retry NumisEdge.`);
  const photo = validateNumisEdgeResult(result.data, BACKEND_URL, scope, production, archived.sourceHash, archived.originalPath);
  await check(); await verifyNumisEdgePng(String(photo.transparentUri), signal); await check();
  console.log('[SWISH NumisEdge] Transparent PNG readback verified', { runId: photo.runId, engineVersion: photo.engineVersion });
  return { ...photo, originalUri: original };
}
