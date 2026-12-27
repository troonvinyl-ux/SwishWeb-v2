import type { SupabaseClient } from '@supabase/supabase-js';
import type { NumisEdgeScope } from '@/lib/numisEdgeContract';
export async function numisEdgeDigest(blob: Blob): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())), value => value.toString(16).padStart(2, '0')).join('');
}
/** Immutable byte archive required by the EXISTING production endpoint. No bucket management. */
export async function archiveNumisEdgeOriginal(client: SupabaseClient, scope: NumisEdgeScope, original: string, signal: AbortSignal, check: () => Promise<void>) {
  await check();
  const response = await fetch(original, { signal });
  if (!response.ok) throw new Error('The saved original could not be downloaded. Retry on this same item.');
  const blob = await response.blob(), bytes = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value);
  const jpeg = bytes[0] === 255 && bytes[1] === 216;
  if (!blob.size || blob.size > 20 * 1024 * 1024 || !png && !jpeg) throw new Error('NumisEdge requires an original JPEG or PNG up to 20 MB. Your saved photograph is retained.');
  const sourceHash = await numisEdgeDigest(blob), originalPath = `${scope.userId}/${scope.tenantId}/${sourceHash}.${png ? 'png' : 'jpg'}`;
  const bucket = client.storage.from('swish-edge-originals');
  await check();
  // A duplicate or lost upload response is reconciled by byte readback, never by overwriting.
  const upload = await bucket.upload(originalPath, blob, { upsert: false, contentType: png ? 'image/png' : 'image/jpeg' }).catch(() => ({ error: { message: 'Original archive upload response unavailable.' } }));
  await check();
  const archived = await bucket.download(originalPath);
  if (archived.error || !archived.data || await numisEdgeDigest(archived.data) !== sourceHash) throw new Error(upload.error?.message || archived.error?.message || 'Immutable original archive readback differs. Original retained; retry NumisEdge.');
  await check();
  return { blob, sourceHash, originalPath };
}
