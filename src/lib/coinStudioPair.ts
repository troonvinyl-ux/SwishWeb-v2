import { itemPhotos } from '@/lib/itemPhotos';
import { prepareItemStudioPhoto } from '@/lib/itemStudio';
import type { CoinPhotoPreparation } from '@/lib/coinStudioContract';
interface CoinPairRequest { userId: string; tenantId: string; itemId: string; originals: string[]; signal: AbortSignal; }
/**
 * Each face uses the same deployed single-photo worker as the APK. It is
 * deliberately sequential: every result is read back and saved before the
 * next face, while the originals remain the canonical item media.
 */
export async function prepareCoinStudioPair({ userId, tenantId, itemId, originals, signal }: CoinPairRequest): Promise<CoinPhotoPreparation> {
  if (originals.length !== 2 || new Set(originals).size !== 2) return { prepared: false, photos: originals, warnings: ['Both distinct original faces are needed for NumisEdge processing.'] };
  let item: Record<string, unknown> | undefined;
  try {
    for (const original of originals) {
      if (signal.aborted) throw new Error('NumisEdge was cancelled. Originals remain selected.');
      item = await prepareItemStudioPhoto({ userId, tenantId, itemId, original, signal, force: true });
    }
  } catch (cause) {
    return { prepared: false, photos: originals, warnings: [cause instanceof Error ? cause.message : 'NumisEdge was unavailable. Originals remain selected; retry NumisEdge.'] };
  }
  const photos = originals.map(original => itemPhotos(item).find(photo => photo.original === original));
  if (!item || photos.some(photo => !photo?.prepared) || photos[0]?.engineVersion !== photos[1]?.engineVersion || photos[0]?.engineBuildHash !== photos[1]?.engineBuildHash) return { prepared: false, photos: originals, warnings: ['NumisEdge did not verify both faces on the same production build. Originals remain selected; retry NumisEdge.'] };
  return { prepared: true, photos: photos.map(photo => photo!.presentation), warnings: [], item };
}
