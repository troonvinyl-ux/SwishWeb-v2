import { asRecord, photoUrl, STUDIO_VERSION, COIN_CANVAS_VERSION } from '@/lib/itemPhotos';
/** Must agree with the version in the shared SWISH image worker. */
export const COIN_SNAP_VERSION = COIN_CANVAS_VERSION;
export interface CoinStudioResponse { status?: string; presentationVersion?: string; pairKey?: string; faces?: unknown[]; warnings?: string[]; }
export interface CoinPhotoPreparation { prepared: boolean; photos: string[]; warnings: string[]; item?: Record<string, unknown>; }
/** Strict acceptance: only cropped, verified BackgroundErase presentations may replace an original. */
export function verifiedCoinStudioPair(value: unknown, originals: string[]): Record<string, unknown>[] | null {
  const response = asRecord(value);
  if (response.status !== 'ready' || response.presentationVersion !== COIN_SNAP_VERSION || typeof response.pairKey !== 'string' || !/^[a-f0-9]{64}$/.test(response.pairKey) || !Array.isArray(response.faces) || response.faces.length !== 2 || originals.length !== 2) return null;
  const faces = response.faces.map(asRecord);
  return faces.every((face, i) => {
    const quality = asRecord(face.quality), transform = asRecord(face.transform);
    const presentationVersion = face.presentationVersion ?? quality.presentationVersion;
    const checks = asRecord(quality.checks);
    return face.side === (i === 0 ? 'obverse' : 'reverse') && face.originalUri === originals[i] && face.version === STUDIO_VERSION && presentationVersion === COIN_SNAP_VERSION && face.status === 'ready'
      && face.pairKey === response.pairKey && photoUrl(face.enhancedUri) && quality.sourcePixelsOnly === false && quality.method === 'backgrounderase' && quality.provider === 'BackgroundErase'
      && quality.background === 'white_centered' && checks.validPng === true && checks.dimensionsUnchanged === true && checks.foregroundPresent === true && checks.transparencyPresent === true
      && typeof quality.detailCheck === 'string' && typeof face.sourceHash === 'string' && /^[a-f0-9]{64}$/.test(face.sourceHash)
      && (!transform.outputWidth || transform.outputWidth === 1600) && (!transform.outputHeight || transform.outputHeight === 1600);
  }) ? faces : null;
}
export function coinStudioSelection(originals: string[], entries: Record<string, unknown>[]): string[] {
  return originals.map(original => { const studio = entries.find(entry => entry.originalUri === original); return studio ? String(studio.enhancedUri) : original; });
}
