import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { prepareSavedCoinPhotos } from '@/lib/itemStudio';
/** Coins auto-prepare after original photos are durably attached, as in the app. */
export function useCoinPhotoPreparation() {
  const qc = useQueryClient();
  const prepare = (userId: string, tenantId: string, itemId: string, originals: string[]) => {
    if (!originals.length) return;
    toast.info('Coin saved. Processing both faces with shared NumisEdge; originals are preserved.');
    void prepareSavedCoinPhotos(userId, tenantId, itemId, originals).then(result => {
      void qc.invalidateQueries({ queryKey: ['items'] });
      if (result.prepared) toast.success('NumisEdge transparent PNGs prepared for both faces. Originals remain available.');
      else toast.warning(result.warnings.join(' ') || 'Original photographs selected. Retry NumisEdge.', { action: { label: 'Retry NumisEdge', onClick: () => prepare(userId, tenantId, itemId, originals) } });
    }, (error: unknown) => {
      void qc.invalidateQueries({ queryKey: ['items'] });
      toast.warning(`Coin and originals are saved. ${error instanceof Error ? error.message : 'Background removal is unavailable.'} Use Photos & Smart Studio on the item to retry.`);
    });
  };
  return prepare;
}
