import { getSupabaseClientAsync, callEdgeFunction } from '@/lib/supabase';
import { verifyModuleScope } from '@/lib/moduleScope';
import { getActiveNicheId, getSpecialistIdsForNiche } from '@/lib/niche';
import { asRecord, itemPhotos, usableStudio } from '@/lib/itemPhotos';
import { prepareNumisEdgePhoto } from '@/lib/numisEdge';
import { usableNumisEdge } from '@/lib/numisEdgeContract';
import { studioImageInput } from '@/lib/studioImageInput';
import type { CoinPhotoPreparation } from '@/lib/coinStudioContract';
interface StudioRequest { userId: string; tenantId: string; itemId: string; original: string; signal: AbortSignal; force?: boolean; }
/** Numis uses shared NumisEdge only; other niches retain their existing BackgroundErase route. */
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
  if (nicheId !== 'coins' && photo.prepared && !force) return initial.data;
  console.log('[SWISH Studio] Preparing original photo', { itemId, nicheId });
  let output: Record<string, unknown>;
  if (nicheId === 'coins') {
    output = await prepareNumisEdgePhoto({ client, userId, tenantId, original, signal, check });
  } else {
    // Existing non-Numis transport/provider is deliberately unchanged.
    const imageDataUrl = await studioImageInput(original, signal, 1024);
    await check();
    const result = await callEdgeFunction<Record<string, unknown>>('swish-coin-image-enhance', { imageDataUrl, tenantId, nicheId, itemId }, client, { signal });
    if (result.error) throw new Error(result.error.displayMessage);
    if (!result.data || !usableStudio(result.data)) throw new Error('The shared studio did not return a verified presentation. Original retained.');
    output = result.data;
  }
  const presentationVersion = typeof output.presentationVersion === 'string' ? output.presentationVersion : typeof asRecord(output.quality).presentationVersion === 'string' ? String(asRecord(output.quality).presentationVersion) : undefined;
  await check();
  // Merge fresh attributes, not a potentially stale screen snapshot. Do not write items.media.
  const fresh = await read();
  if (fresh.error || !fresh.data?.updated_at || !itemPhotos(fresh.data).some(value => value.original === original)) throw new Error('Inventory photos changed. Reload before preparing them again.');
  const attrs = asRecord(fresh.data.attributes), entries = asRecord(attrs._smart_studio_images);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(original));
  const slot = `existing_${Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('')}`;
  const studio = nicheId === 'coins' ? { ...output, originalUri: original } : { version: output.version, status: output.status, originalUri: original, enhancedUri: output.enhancedUri, maskUri: output.maskUri,
    sourceHash: output.sourceHash, cacheKey: output.cacheKey, confidence: output.confidence, warnings: output.warnings, quality: output.quality,
    ...(presentationVersion ? { presentationVersion } : {}), ...(output.detection ? { detection: output.detection } : {}), ...(output.transform ? { transform: output.transform } : {}) };
  await check();
  const saved = await client.from('items').update({ attributes: { ...attrs, _smart_studio_images: { ...entries, [slot]: studio } } })
    .eq('id', itemId).eq('tenant_id', tenantId).in('specialist_id', specialists).eq('updated_at', fresh.data.updated_at).select('id').abortSignal(signal).maybeSingle();
  if (saved.error || !saved.data) throw new Error(saved.error?.message || 'Inventory changed while saving. Reload; the original was not overwritten.');
  await check();
  const verified = await read(), association = asRecord(asRecord(asRecord(verified.data?.attributes)._smart_studio_images)[slot]);
  const accepted = nicheId === 'coins' ? usableNumisEdge(association) && association.transparentUri === output.transparentUri && association.runId === output.runId && association.engineBuildHash === output.engineBuildHash : usableStudio(association);
  if (verified.error || !verified.data || !accepted || association.originalUri !== original || association.enhancedUri !== output.enhancedUri || JSON.stringify(verified.data.media) !== JSON.stringify(fresh.data.media)) throw new Error('Saved photo association could not be confirmed. Reload to inspect it before retrying.');
  return verified.data;
}
export async function prepareSavedCoinPhotos(userId: string, tenantId: string, itemId: string, originals: string[]): Promise<CoinPhotoPreparation> {
  const fallback = (message: string): CoinPhotoPreparation => ({ prepared: false, photos: originals, warnings: [message] });
  if (getActiveNicheId() !== 'coins' || originals.length < 2 || originals[0] === originals[1]) return fallback('Original photographs retained; both distinct faces are needed for paired NumisEdge processing.');
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 150_000);
  return (async () => {
    let item: Record<string, unknown> | undefined;
    for (const original of originals.slice(0, 2)) item = await prepareItemStudioPhoto({ userId, tenantId, itemId, original, signal: controller.signal, force: true });
    const cropped = originals.slice(0, 2).map(original => itemPhotos(item).find(photo => photo.original === original));
    if (!item || cropped.some(photo => !photo?.prepared) || cropped[0]?.engineVersion !== cropped[1]?.engineVersion || cropped[0]?.engineBuildHash !== cropped[1]?.engineBuildHash) return fallback('NumisEdge could not verify both faces on one production build. Originals selected; retry NumisEdge on this item.');
    return { prepared: true, photos: [...cropped.map(photo => photo!.presentation), ...originals.slice(2)], warnings: [], item };
  })()
    .catch((cause: unknown) => { console.warn('[SWISH NumisEdge] Original retained', { itemId, reason: cause instanceof Error ? cause.name : 'processing' }); return fallback(cause instanceof Error ? `${cause.message} No legacy engine was used. Open Photos & Smart Studio to retry NumisEdge.` : 'NumisEdge is unavailable. Originals selected; retry NumisEdge. No legacy engine was used.'); })
    .finally(() => clearTimeout(timer));
}
