import type { SupabaseClient } from '@supabase/supabase-js';

export function nextCoinSku(used: Iterable<unknown>, highWater = 0): string {
  let max = highWater;
  for (const code of used) {
    const match = /^NP(\d{3,})$/i.exec(String(code ?? '').trim());
    if (match) max = Math.max(max, Number(match[1]));
  }
  if (!Number.isSafeInteger(max + 1)) throw new Error('Coin reference sequence is exhausted.');
  return 'NP' + String(max + 1).padStart(3, '0');
}

/** Reserve monotonically in this browser, including across tabs. Shared inventory
 * supplies the starting point; the existing backend has no atomic SKU allocator. */
export async function reserveCoinSku(client: SupabaseClient, tenantId: string): Promise<string> {
  const used: unknown[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await client.from('items').select('id,sku,pack_code:attributes->>pack_code').eq('tenant_id', tenantId).order('id').range(offset, offset + 499);
    if (error || !data) throw new Error('Cannot check inventory for a new coin reference.');
    for (const row of data) used.push(row.sku, row.pack_code);
    if (data.length < 500) break;
  }
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('swish-coin-reference-v1', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('counters');
    open.onerror = () => reject(new Error('Cannot reserve a coin reference in this browser.'));
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction('counters', 'readwrite'), store = tx.objectStore('counters');
      let code = '';
      tx.oncomplete = () => { db.close(); resolve(code); };
      tx.onabort = tx.onerror = () => { db.close(); reject(new Error('Coin reference reservation failed. Retry before photographing.')); };
      const read = store.get(tenantId);
      read.onsuccess = () => {
        try { code = nextCoinSku(used, Number(read.result || 0)); store.put(Number(code.slice(2)), tenantId); }
        catch { tx.abort(); }
      };
    };
  });
}

export async function checkCoinReference(client: SupabaseClient, tenantId: string, code: string, itemId?: string) {
  if (!/^[A-Z0-9][A-Z0-9-]{1,11}$/.test(code)) throw new Error('Enter a valid coin reference (2–12 letters, digits or hyphens).');
  const sku = client.from('items').select('id').eq('tenant_id', tenantId).eq('sku', code);
  const pack = client.from('items').select('id').eq('tenant_id', tenantId).contains('attributes', { pack_code: code });
  const results = await Promise.all([itemId ? sku.neq('id', itemId).limit(1) : sku.limit(1), itemId ? pack.neq('id', itemId).limit(1) : pack.limit(1)]);
  if (results.some(result => result.error)) throw new Error('Cannot verify this coin reference against inventory.');
  if (results.some(result => result.data?.length)) throw new Error('Coin reference ' + code + ' already belongs to another item. Review before using this packet.');
}
