import { usableManualPrecision, usableNumisEdge } from '@/lib/numisEdgeContract';
export interface ItemPhoto { original: string; presentation: string; prepared: boolean; whitePresentation?: string; engineVersion?: string; engineBuildHash?: string; manual?: boolean; alternatives?: string[]; }
export const STUDIO_VERSION = 'backgrounderase-3.0.0';
/** The current shared worker crops the provider cutout to its real bounds, then fills this square. */
export const COIN_CANVAS_VERSION = 'coin-white-centered-v2-fill-canvas';
export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
export function photoUrl(value: unknown): string | null {
  const object = asRecord(value);
  const candidate = typeof value === 'string' ? value : object.url ?? object.publicUrl ?? object.public_url ?? object.src ?? object.uri;
  if (typeof candidate !== 'string') return null;
  const uri = candidate.trim();
  return /^https:\/\/\S+$/i.test(uri) ? uri : null;
}
/**
 * Use only verified presentations from the shared image worker. The previous
 * Coin Snap asset remains visible as an original, rather than being selected
 * as a padded presentation after the canvas-crop rollout.
 */
export function usableStudio(value: unknown): boolean {
  if (usableNumisEdge(value)) return true;
  const result = asRecord(value), quality = asRecord(result.quality);
  const presentationVersion = typeof result.presentationVersion === 'string' ? result.presentationVersion : quality.presentationVersion;
  const checks = asRecord(quality.checks);
  const backgroundEraseVerified = quality.method === 'backgrounderase' && quality.provider === 'BackgroundErase'
    && checks.validPng === true && checks.dimensionsUnchanged === true && checks.foregroundPresent === true && checks.transparencyPresent === true;
  if (result.version !== STUDIO_VERSION || result.status !== 'ready' || !photoUrl(result.enhancedUri)) return false;
  if (presentationVersion === COIN_CANVAS_VERSION) return backgroundEraseVerified && quality.background === 'white_centered';
  // Do not re-select the old, loose white canvas. The original stays selectable
  // and the seller can use Crop canvas to coin to produce the v2 presentation.
  if (presentationVersion === 'coin-snap-1600-v1') return false;
  return quality.sourcePixelsOnly === true && quality.fidelityPassed === true;
}
export function itemPhotos(item: Record<string, unknown> | null | undefined): ItemPhoto[] {
  if (!item) return [];
  const attrs = asRecord(item.attributes);
  const studios = Object.values(asRecord(attrs._smart_studio_images)).map(asRecord);
  const references = Object.values(asRecord(attrs._coin_reference_images));
  const derivatives = new Set([...references, ...studios.flatMap(value => [value.enhancedUri, value.transparentUri, value.maskUri, ...Object.values(asRecord(value.variants))])]);
  const media = [...(Array.isArray(item.media) ? item.media : []), ...(Array.isArray(item.images) ? item.images : []), item.image_url, item.image, item.image_url_1, item.image_url_2];
  const originals = [...new Set(media.map(photoUrl).filter((url): url is string => !!url))]
    .filter(url => !derivatives.has(url) && !/\/(?:studio|references)\//i.test(url.split('?')[0]));
  const coins = /^(coins(?:_uk|_world|_currency)?|numismatic|islamic_silver|banknotes|gold|silver|jewellery_precious_metals|ancient_artefacts)$/.test(String(item.specialist_id || ''));
  return originals.map(original => {
    const candidates = studios.filter(value => value.originalUri === original && (coins ? (usableNumisEdge(value)||usableManualPrecision(value)) : usableStudio(value)));
    const studio = candidates.find(v=>usableManualPrecision(v)&&v.manualPreferred!==false) ?? candidates.find(usableNumisEdge) ?? candidates.find(value => (value.presentationVersion ?? asRecord(value.quality).presentationVersion) === COIN_CANVAS_VERSION) ?? candidates[0];
    const alternatives=[...new Set(candidates.filter(v=>usableNumisEdge(v)||usableManualPrecision(v)).flatMap(v=>[String(v.transparentUri),String(v.enhancedUri)]))];
    if(studio&&usableManualPrecision(studio))return {original,presentation:String(studio.transparentUri),whitePresentation:String(studio.enhancedUri),prepared:true,manual:true,engineVersion:'human-corrected',alternatives};
    if (studio && usableNumisEdge(studio)) return { original, presentation: String(studio.transparentUri), whitePresentation: String(studio.enhancedUri), prepared: true, engineVersion: String(studio.engineVersion), engineBuildHash: String(studio.engineBuildHash),alternatives };
    return { original, presentation: studio ? String(studio.enhancedUri) : original, prepared: !!studio };
  });
}
export function preferredItemPhoto(item: Record<string, unknown> | null | undefined): string | null {
  return itemPhotos(item)[0]?.presentation ?? null;
}
export function listingItemPhotos(item: Record<string, unknown> | null | undefined): ItemPhoto[] {
  const raw = asRecord(item?.attributes)._rapid_photo_roles;
  const evidence = Array.isArray(raw) ? raw.map(asRecord).filter(role=>role.role==='evidence').map(role=>role.original) : [];
  return itemPhotos(item).filter(photo=>!evidence.includes(photo.original));
}
export function availableItemPhotos(item: Record<string, unknown> | null | undefined): string[] {
  return [...new Set(listingItemPhotos(item).flatMap(photo => photo.prepared ? [photo.presentation, ...(photo.whitePresentation ? [photo.whitePresentation] : []), photo.original,...(photo.alternatives??[])] : [photo.original]))];
}

