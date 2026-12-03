/** Safe reader for the shared Edge Function's Listing Quality Optimiser result. */
export interface ListingQualityEstimate { label: string; amount: number | null; confidence: string; evidence: string[]; requiresManualReview: boolean; }
export interface ListingQuality { buyerAppeal: string; conditionSummary: string; estimates: { quick_sale: ListingQualityEstimate; market: ListingQualityEstimate; patient_retail: ListingQualityEstimate; }; delivery: { mode: string; requiresSellerPolicy: boolean }; storeCategory: { nicheId: string; status: string }; validation: { passed: boolean; warnings: string[] }; }
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const text = (value: unknown, limit = 500): string => (typeof value === 'string' || typeof value === 'number') ? String(value).trim().slice(0, limit) : '';
const money = (value: unknown): number | null => { const parsed = Number(value); return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) / 100 : null; };
function estimate(value: unknown, label: string): ListingQualityEstimate {
  const source = record(value);
  return { label, amount: money(source.amount), confidence: text(source.confidence, 40) || 'not established', evidence: Array.isArray(source.evidence) ? source.evidence.map(entry => text(entry)).filter(Boolean).slice(0, 6) : [], requiresManualReview: source.requiresManualReview !== false };
}
/** Never trusts generated JSON enough to let it break an existing review screen. */
export function readListingQuality(value: unknown): ListingQuality | null {
  const source = record(value), estimates = record(source.estimates), validation = record(source.validation), delivery = record(source.delivery), storeCategory = record(source.storeCategory);
  if (!Object.keys(estimates).length) return null;
  return { buyerAppeal: text(source.buyerAppeal, 1000), conditionSummary: text(source.conditionSummary, 1000), estimates: { quick_sale: estimate(estimates.quick_sale, 'quick_sale'), market: estimate(estimates.market, 'market'), patient_retail: estimate(estimates.patient_retail, 'patient_retail') }, delivery: { mode: text(delivery.mode, 100) || 'saved_ebay_business_policy', requiresSellerPolicy: delivery.requiresSellerPolicy !== false }, storeCategory: { nicheId: text(storeCategory.nicheId, 80), status: text(storeCategory.status, 100) }, validation: { passed: validation.passed === true, warnings: Array.isArray(validation.warnings) ? validation.warnings.map(entry => text(entry)).filter(Boolean).slice(0, 8) : [] } };
}
