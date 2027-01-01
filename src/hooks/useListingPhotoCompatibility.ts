import { useQuery } from '@tanstack/react-query';
import { availableItemPhotos } from '@/lib/itemPhotos';
import { originalListingPhotoRecovery, readNumisEdgeListingPhotoRejections } from '@/lib/listingPhotoCompatibility';
import { getSupabaseClientAsync } from '@/lib/supabase';

/** Read-only eligibility for the current stock revision; never change the seller's selection. */
export function useListingPhotoCompatibility(item: Record<string, unknown> | null, tenantId: string | null, nicheId: string) {
  const photos = availableItemPhotos(item);
  const enabled = Boolean(tenantId && item?.tenant_id === tenantId && originalListingPhotoRecovery(item, photos));
  return useQuery({
    queryKey: ['listing-photo-compatibility', tenantId, item?.id, item?.updated_at, nicheId, photos],
    enabled,
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const client = await getSupabaseClientAsync();
      if (!client || !item || !tenantId) throw new Error('SWISH photo validation unavailable.');
      return readNumisEdgeListingPhotoRejections(client, item, tenantId, nicheId, photos);
    },
  });
}
