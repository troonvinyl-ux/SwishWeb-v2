import { getSpecialistIdsForNiche } from '@/lib/niche';
import { asRecord } from '@/lib/itemPhotos';

/** Human-friendly private reference for writing on a coin envelope or pack. */
export function normaliseCoinPackCode(value: unknown): string {
  return String(value ?? '').trim().toUpperCase().replace(/[\s_]+/g, '-').replace(/[^A-Z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 12);
}

/**
 * A compact, stable fallback is available immediately after capture. Sellers
 * can replace it with their own code in Edit item; only that override is saved.
 */
export function coinPackCode(item: Record<string, unknown> | null | undefined): string {
  if (!item || !getSpecialistIdsForNiche('coins').includes(String(item.specialist_id ?? ''))) return '';
  if (typeof item.sku === 'string' && item.sku.trim()) return item.sku;
  const custom = normaliseCoinPackCode(asRecord(item.attributes).pack_code);
  if (custom) return custom;
  const compactId = String(item.id ?? '').replace(/[^a-f0-9]/gi, '').slice(0, 8).toUpperCase();
  return compactId ? `C-${compactId}` : '';
}
