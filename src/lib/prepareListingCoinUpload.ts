import { getSupabaseClientAsync } from '@/lib/supabase';
import { verifyModuleScope } from '@/lib/moduleScope';
import { asRecord, itemPhotos } from '@/lib/itemPhotos';
import { prepareItemStudioPhoto } from '@/lib/itemStudio';
import { getSpecialistIdsForNiche } from '@/lib/niche';
interface ListingCoinUpload { userId: string; tenantId: string; itemId: string; original: string; signal: AbortSignal; isCurrent: () => boolean; }
/** Attach the unchanged listing upload to the existing coin before calling its shared processor. */
export async function prepareListingCoinUpload(input: ListingCoinUpload): Promise<{ item: Record<string, unknown>; transparent: string; white?: string }> {
  const client = await getSupabaseClientAsync();
  if (!client) throw new Error('Reopen your verified SWISH coin workspace.');
  const check = async () => { if (!input.isCurrent() || input.signal.aborted) throw new Error('Listing workspace changed. Original upload retained.'); await verifyModuleScope(client, input.userId, input.tenantId, 'coins'); };
  await check();
  const read = await client.from('items').select('*').eq('id', input.itemId).eq('tenant_id', input.tenantId).abortSignal(input.signal).single();
  if (read.error || !read.data?.updated_at) throw new Error(read.error?.message || 'Saved coin unavailable. Original upload retained.');
  if (!getSpecialistIdsForNiche('coins').includes(String(read.data.specialist_id))) throw new Error('NumisEdge is restricted to the original Numis item. No other niche was changed.');
  const photos = itemPhotos(read.data), originals = photos.map(photo => photo.original);
  const original = photos.find(photo => photo.presentation === input.original || photo.whitePresentation === input.original)?.original || input.original;
  if (!originals.includes(original)) {
    await check();
    const saved = await client.from('items').update({ media: [...new Set([...originals, original])] }).eq('id', input.itemId).eq('tenant_id', input.tenantId).eq('specialist_id', read.data.specialist_id).eq('updated_at', read.data.updated_at).select('id').abortSignal(input.signal).maybeSingle();
    if (saved.error || !saved.data) throw new Error(saved.error?.message || 'Coin changed while attaching the original. Retry from this listing.');
  }
  const item = await prepareItemStudioPhoto({ ...input, original, force: true });
  await check();
  const photo = itemPhotos(item).find(row => row.original === original);
  if (!photo?.prepared) throw new Error('NumisEdge did not verify the uploaded coin. Original retained; retry.');
  const entries = Object.values(asRecord(asRecord(item.attributes)._smart_studio_images)).map(asRecord);
  return { item, transparent: photo.presentation, white: entries.find(row => row.originalUri === original && row.transparentUri === photo.presentation)?.enhancedUri as string | undefined };
}
