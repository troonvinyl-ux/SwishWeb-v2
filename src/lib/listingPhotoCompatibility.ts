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
  const rejected: string[] = [];
  for (const url of candidates) {
    const result = await client.rpc('swish_listing_photo_allowed', {
      p_media: item.media, p_attributes: asRecord(item.attributes), p_tenant_id: tenantId, p_niche_id: nicheId, p_uri: url,
    });
    if (result.error) throw new Error('SWISH could not verify the NumisEdge listing photos. Retry, or use the saved original photos in the same draft. No eBay submission was sent.');
    if (result.data !== true) rejected.push(url);
  }
  return rejected;
}

export async function checkNumisEdgeListingPhotos(client: SupabaseClient, item: Record<string, unknown>, tenantId: string, nicheId: string, selected: string[]): Promise<void> {
  const rejectedUrls = new Set(await readNumisEdgeListingPhotoRejections(client, item, tenantId, nicheId, selected));
  const rejected = selected.flatMap((url, index) => rejectedUrls.has(url) ? [index + 1] : []);
  if (rejected.length) throw new Error(`SWISH's shared listing validator could not verify selected NumisEdge photo${rejected.length === 1 ? '' : 's'} ${rejected.join(', ')}. Retry validation after updating the shared backend, or choose Use saved original photos to continue with the same draft. Your NumisEdge images are retained. No eBay submission was sent.`);
}

