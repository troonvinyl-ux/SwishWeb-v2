import type { SupabaseClient } from '@supabase/supabase-js';
export const isRapidPackCode = (value: unknown): value is string => typeof value === 'string' && /^[0-9]{4}$/.test(value);
export function nextRapidPackCode(used: Iterable<string>): string {
  const taken = new Set(used);
  for (let i = 1; i <= 10000; i++) {
    const code = String(i % 10000).padStart(4, '0');
    if (!taken.has(code)) return code;
  }
  throw new Error('All four-digit stock references are in use.');
}
/** Existing inventory only. No additional database or RPC. */
export async function inventoryPackCodes(client: SupabaseClient, tenantId: string): Promise<string[]> {
  const used = new Set<string>();
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await client.from('items').select('id,sku,pack_code:attributes->>pack_code').eq('tenant_id', tenantId).order('id').range(offset, offset + 499);
    if (error || !data) throw new Error('Cannot check existing stock references. Retry before labelling the packet.');
    for (const row of data) for (const code of [row.sku, row.pack_code]) if (isRapidPackCode(code)) used.add(code);
    if (data.length < 500) return [...used];
  }
}
export async function checkRapidPackCode(client: SupabaseClient, tenantId: string, code: string, itemId: string) {
  if (!isRapidPackCode(code)) throw new Error('Enter exactly four digits, including leading zeros.');
  const [sku, pack] = await Promise.all([
    client.from('items').select('id').eq('tenant_id', tenantId).eq('sku', code).neq('id', itemId).limit(1),
    client.from('items').select('id').eq('tenant_id', tenantId).contains('attributes', {pack_code: code}).neq('id', itemId).limit(1),
  ]);
  if (sku.error || pack.error) throw new Error('Cannot verify the stock reference against inventory. Retry before continuing.');
  if (sku.data?.length || pack.data?.length) throw new Error('Stock reference ' + code + ' already belongs to another item.');
}
