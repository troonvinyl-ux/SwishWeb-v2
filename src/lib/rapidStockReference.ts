/** Stock-only identifier. Never parse as a number or include in identification requests. */
export const isRapidStockReference = (value: unknown): value is string => typeof value === 'string' && /^[0-9]{4}$/.test(value);
export const isPrivateRapidSlot = (slot: string) => slot === 'envelope' || slot === 'precision';
export function rapidCaptureSlot(index: number, mode: 'standard' | 'envelope'): string {
  return index === 0 ? 'obverse' : index === 1 ? 'reverse' : mode === 'envelope' && index === 2 ? 'envelope' : mode === 'envelope' && index === 3 ? 'precision' : `additional_${index + 1}`;
}

/** Seller-only order display; linked canonical stock is authoritative. */
export function orderStockReference(order: Record<string, unknown>): string {
 const items = Array.isArray(order.items) ? order.items : [order.items];
 return items.flatMap(item => item && typeof item === 'object' && 'sku' in item && typeof item.sku === 'string' && item.sku ? [item.sku] : []).join(', ');
}
