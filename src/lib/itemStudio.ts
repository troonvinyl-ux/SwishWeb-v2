import { getSupabaseClientAsync, callEdgeFunction } from '@/lib/supabase';
import { verifyModuleScope } from '@/lib/moduleScope';
import { getActiveNicheId, getSpecialistIdsForNiche } from '@/lib/niche';
import { asRecord, itemPhotos, usableStudio, COIN_CANVAS_VERSION } from '@/lib/itemPhotos';
import { studioImageInput } from '@/lib/studioImageInput';
import type { CoinPhotoPreparation } from '@/lib/coinStudioContract';
interface StudioRequest { userId: string; tenantId: string; itemId: string; original: string; signal: AbortSignal; force?: boolean; }
/** Same BackgroundErase route, metadata/CAS contract and original preservation as native. */
export async function prepareItemStudioPhoto({ userId, tenantId, itemId, original, signal, force = false }: StudioRequest): Promise<Record<string, unknown>> {
  const client = await getSupabaseClientAsync(), nicheId = getActiveNicheId();
  if (!client || !userId || !tenantId || !itemId) throw new Error('Reopen your verified SWISH item before preparing photos.');
  const check = async () => {
    if (signal.aborted || getActiveNicheId() !== nicheId) throw new Error('Workspace changed or photo preparation cancelled. Original retained.');
    const session = await client.auth.getSession();
    if (session.error || session.data.session?.user.id !== userId) throw new Error('Your sign-in changed. Reopen this item.');
    await verifyModuleScope(client, userId, tenantId, nicheId);
  };
  await check();
  const specialists = getSpecialistIdsForNiche(nicheId);
  const read = () => client.from('items').select('*').eq('id', itemId).eq('tenant_id', tenantId).in('specialist_id', specialists).abortSignal(signal).single();
  const initial = await read();
  if (initial.error || !initial.data) throw new Error(initial.error?.message || 'Item unavailable in this workspace.');
  const photo = itemPhotos(initial.data).find(value => value.original === original);
  if (!photo) throw new Error('Choose an original photograph attached to this item.');
  if (photo.prepared && !force) return initial.data;
  console.log('[SWISH Studio] Preparing original photo', { itemId, nicheId });
  // This is a temporary transport copy only; it never changes the saved original.
  const imageDataUrl = await studioImageInput(original, signal, nicheId === 'coins' ? 1600 : 1024);
  await check();
  const result = await callEdgeFunction<Record<string, unknown>>('swish-coin-image-enhance', { imageDataUrl, tenantId, nicheId, itemId }, client, { signal });
  if (result.error) throw new Error(result.error.displayMessage);
  const presentationVersion = typeof result.data?.presentationVersion === 'string' ? result.data.presentationVersion : typeof asRecord(result.data?.quality).presentationVersion === 'string' ? String(asRecord(result.data?.quality).presentationVersion) : undefined;
  if (!usableStudio(result.data) || (nicheId === 'coins' && presentationVersion !== COIN_CANVAS_VERSION)) throw new Error('The shared image worker has not returned the verified cropped coin canvas. Keep the original and retry after the image-worker update is deployed.');
  await check();
  // Merge fresh attributes, not a potentially stale screen snapshot. Do not write items.media.
  const fresh = await read();
  if (fresh.error || !fresh.data?.updated_at || !itemPhotos(fresh.data).some(value => value.original === original)) throw new Error('Inventory photos changed. Reload before preparing them again.');
  const attrs = asRecord(fresh.data.attributes), entries = asRecord(attrs._smart_studio_images), output = result.data!;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(original));
  const slot = `existing_${Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('')}`;
  const studio = { version: output.version, status: output.status, originalUri: original, enhancedUri: output.enhancedUri, maskUri: output.maskUri,
    sourceHash: output.sourceHash, cacheKey: output.cacheKey, confidence: output.confidence, warnings: output.warnings, quality: output.quality,
    ...(presentationVersion ? { presentationVersion } : {}), ...(output.detection ? { detection: output.detection } : {}), ...(output.transform ? { transform: output.transform } : {}) };
  await check();
  const saved = await client.from('items').update({ attributes: { ...attrs, _smart_studio_images: { ...entries, [slot]: studio } } })
    .eq('id', itemId).eq('tenant_id', tenantId).in('specialist_id', specialists).eq('updated_at', fresh.data.updated_at).select('id').abortSignal(signal).maybeSingle();
  if (saved.error || !saved.data) throw new Error(saved.error?.message || 'Inventory changed while saving. Reload; the original was not overwritten.');
  await check();
  const verified = await read();
  const association = asRecord(asRecord(asRecord(verified.data?.attributes)._smart_studio_images)[slot]);
  if (verified.error || !verified.data || !usableStudio(association) || association.originalUri !== original || association.enhancedUri !== studio.enhancedUri || JSON.stringify(verified.data.media) !== JSON.stringify(fresh.data.media)) throw new Error('Saved photo association could not be confirmed. Reload to inspect it before retrying.');
  return verified.data;
}
export async function prepareSavedCoinPhotos(userId: string, tenantId: string, itemId: string, originals: string[]): Promise<CoinPhotoPreparation> {
  const fallback = (message: string): CoinPhotoPreparation => ({ prepared: false, photos: originals, warnings: [message] });
  if (getActiveNicheId() !== 'coins' || originals.length < 2) return fallback('Original photographs retained; both faces are required before their canvases can be cropped.');
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 150_000);
  return (async () => {
    let item: Record<string, unknown> | undefined;
    for (const original of originals.slice(0, 2)) {
      item = await prepareItemStudioPhoto({ userId, tenantId, itemId, original, signal: controller.signal, force: true });
    }
    const cropped = originals.slice(0, 2).map(original => itemPhotos(item).find(photo => photo.original === original));
    if (!item || cropped.some(photo => !photo?.prepared)) return fallback('The shared worker could not verify both cropped canvases. Original photographs selected; listing preparation continues.');
    return { prepared: true, photos: [...cropped.map(photo => photo!.presentation), ...originals.slice(2)], warnings: [], item };
  })()
    .catch((cause: unknown) => { console.warn('[SWISH Coin Studio] Original-photo fallback', { itemId, reason: cause instanceof Error ? cause.name : 'processing' }); return fallback('Coin canvas cropping could not be safely completed. Original photographs selected; listing preparation continues.'); })
    .finally(() => clearTimeout(timer));
}
