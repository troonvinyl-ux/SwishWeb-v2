import type { SupabaseClient } from '@supabase/supabase-js';
import { asRecord, listingItemPhotos } from '@/lib/itemPhotos';
import { permanentListingPhoto } from '@/lib/listingReadiness';

/** Only verified, item-linked NumisEdge presentations can be recovered to an original. */
function numisEdgeOriginals(item: Record<string, unknown> | null): Map<string, string> {
  const media = new Set(Array.isArray(item?.media) ? item.media : []);
  const result = new Map<string, string>();
  if (!media.size || !Object.keys(asRecord(asRecord(item?.attributes)._smart_studio_images)).length) return result;
  for (const photo of listingItemPhotos(item)) {
    if (!photo.engineVersion || !media.has(photo.original) || !permanentListingPhoto(photo.original)) continue;
    result.set(photo.presentation, photo.original);
    for(const alternative of photo.alternatives??[])result.set(alternative,photo.original);
    if (photo.whitePresentation) result.set(photo.whitePresentation, photo.original);
  }
  return result;
}

/** Explicit seller action only: preserve selected faces/order and remove duplicate representations. */
export function originalListingPhotoRecovery(item: Record<string, unknown> | null, selected: string[]): string[] | null {
  const originals = numisEdgeOriginals(item);
  if (!selected.some(url => originals.has(url))) return null;
  return [...new Set(selected.map(url => originals.get(url) ?? url))];
}

/** Query the existing read-only shared SQL predicate, never impersonate its accepted metadata
 * or move derivatives into canonical media. The atomic save remains authoritative. */
export async function readNumisEdgeListingPhotoRejections(client: SupabaseClient, item: Record<string, unknown>, tenantId: string, nicheId: string, selected: string[]): Promise<string[]> {
  if (item.tenant_id !== tenantId) throw new Error('Listing photos belong to a different workspace.');
  const originals = numisEdgeOriginals(item);
  const candidates = [...new Set(selected.filter(url => originals.has(url)))];
  if (!candidates.length) return [];
  // New shared backend reads actual inventory under caller RLS in one request.
  // An older backend may not yet have the RPC; keep its atomic guard authoritative.
  const eligibility = await client.rpc('swish_listing_photo_eligibility', {
    p_tenant_id: tenantId, p_item_id: item.id, p_uris: candidates,
  });
  if (!eligibility.error) {
    const row = asRecord(eligibility.data);
    if (row.item_id !== item.id || !Array.isArray(row.rejected) || row.rejected.some(url => typeof url !== 'string' || !candidates.includes(url))) throw new Error('SWISH returned an invalid photo validation response. Retry. No eBay submission was sent.');
    if (item.updated_at && row.updated_at && Date.parse(String(item.updated_at)) !== Date.parse(String(row.updated_at))) throw new Error('Saved photos changed. Refresh the draft and retry. No eBay submission was sent.');
    return row.rejected as string[];
  }
  if (!['PGRST202','42883'].includes(String(eligibility.error.code))) throw new Error('SWISH could not verify the saved NumisEdge photos. Retry validation. No eBay submission was sent.');
  const rejected: string[] = [];
  for (const url of candidates) {
    const result = await client.rpc('swish_listing_photo_allowed', {
      p_media: item.media, p_attributes: asRecord(item.attributes), p_tenant_id: tenantId, p_niche_id: nicheId, p_uri: url,
    });
    if (result.error) throw new Error('SWISH could not verify the NumisEdge listing photos. Retry validation on the same draft. No eBay submission was sent.');
    if (result.data !== true) rejected.push(url);
  }
  return rejected;
}

export async function checkNumisEdgeListingPhotos(client: SupabaseClient, item: Record<string, unknown>, tenantId: string, nicheId: string, selected: string[]): Promise<void> {
  const rejectedUrls = new Set(await readNumisEdgeListingPhotoRejections(client, item, tenantId, nicheId, selected));
  const rejected = selected.flatMap((url, index) => rejectedUrls.has(url) ? [index + 1] : []);
  if (rejected.length) throw new Error(`SWISH's shared listing validator could not verify selected NumisEdge photo${rejected.length === 1 ? '' : 's'} ${rejected.join(', ')}. Retry photo validation after the shared backend update. Your selection is unchanged. Your NumisEdge images are retained. No eBay submission was sent.`);
}

