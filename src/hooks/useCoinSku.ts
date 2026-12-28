import { useQuery } from '@tanstack/react-query';
import { getSupabaseClientAsync } from '@/lib/supabase';
import { activateModuleScope } from '@/lib/moduleScope';
import { reserveCoinSku } from '@/lib/coinSku';

export function useCoinSku(userId: string | undefined, tenantId: string | null, sessionId: string, enabled: boolean, retained?: string) {
  const query = useQuery({
    queryKey: ['coin-reference', userId, tenantId, sessionId],
    enabled: Boolean(enabled && userId && tenantId && !retained),
    staleTime: Infinity, gcTime: 0, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false,
    queryFn: async () => {
      const client = await getSupabaseClientAsync();
      if (!client || !userId || !tenantId) throw new Error('Open your coin workspace first.');
      await activateModuleScope(client, userId, tenantId, 'coins');
      return reserveCoinSku(client, tenantId);
    },
  });
  return { code: enabled ? retained || query.data || '' : '', error: query.error?.message, retry: query.refetch };
}
