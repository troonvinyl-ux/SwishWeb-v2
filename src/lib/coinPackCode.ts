import { asRecord } from '@/lib/itemPhotos';

/** Short seller reference written on the coin pack and used as eBay's Custom Label. */
export function normaliseCoinPackCode(value: unknown): string {
  return String(value ?? '').trim().toUpperCase().replace(/[\s_]+/g, '-').replace(/[^A-Z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 12);
}

/**
 * A compact, stable fallback is available immediately after capture. A saved
 * eBay SKU is reused, and a seller's code in Edit item takes priority.
 */
export function coinPackCode(item: Record<string, unknown> | null | undefined): string {
  if (!item || String(item.specialist_id ?? '') !== 'coins') return '';
  const custom = normaliseCoinPackCode(asRecord(item.attributes).pack_code);
  if (custom) return custom;
  const savedSku = normaliseCoinPackCode(item.sku);
  if (/^[A-Z0-9][A-Z0-9-]{1,11}$/.test(savedSku)) return savedSku;
  const compactId = String(item.id ?? '').replace(/[^a-f0-9]/gi, '').slice(0, 8).toUpperCase();
  return compactId ? `C-${compactId}` : '';
}
