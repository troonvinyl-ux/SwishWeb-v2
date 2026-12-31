import { coinCategoryContext } from '@/lib/coinCategoryContext';
import { coinCategoryExclusion } from '@/lib/coinCategoryExclusion';
/** Relevance policy only: category IDs and leaf status still come from the shared eBay service. */
export type NumismaticKind = 'coin' | 'banknote' | 'token' | 'medal' | 'exonumia';
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
export function numismaticKind(attributes: Record<string, unknown> = {}, specialistId = '', title = ''): NumismaticKind {
  const fields = record(attributes.coinFields);
  const type = String(attributes.object_type ?? attributes.objectType ?? fields.objectType ?? '').toLowerCase();
  const evidence = /\b(?:tokens?|jettons?|jetons?|medals?|medallions?|exonumia)\b/i.test(type) ? type : type + ' ' + title;
  if (specialistId === 'banknotes' || /banknote|paper money/.test(type)) return 'banknote';
  if (/\b(?:tokens?|jettons?|jetons?|reckoning counters?|conder tokens?)\b/i.test(evidence)) return 'token';
  if (/\b(?:medals?|medallions?)\b/i.test(evidence)) return 'medal';
  if (/\bexonumia\b/i.test(evidence)) return 'exonumia';
  return 'coin';
}
export function usesNumismaticCategories(nicheId: string | undefined, specialistId = '', attributes: Record<string, unknown> = {}): boolean {
  if (nicheId !== 'coins') return false;
  // A precious-metal jewellery or artefact specialist is not automatically a physical coin.
  if (['gold', 'silver', 'jewellery_precious_metals', 'ancient_artefacts'].includes(specialistId)) return /^(coin|banknote|token|medal|medallion|jetton|jeton|exonumia)$/i.test(String(attributes.object_type ?? attributes.objectType ?? ''));
  return true;
}
export function numismaticSearchQuery(title: string, attributes: Record<string, unknown> = {}, specialistId = '', prefix?: string): string {
  const kind = numismaticKind(attributes, specialistId, title);
  const clean = title.trim().replace(/^(?:provisional(?: identification)?|attributed to|believed to be|possibly)\s*:?\s*/i, '').replace(/\s+/g, ' ');
  return `${prefix || `collectible ${kind}`} ${clean}`.slice(0, 100);
}
/** Reject artwork about coins, supplies and unrelated roots even if the service ranks them first. */
export function isNumismaticCategory(row: Record<string, unknown>, kind: NumismaticKind = 'coin', scope: 'single' | 'lot' = 'single'): boolean {
  const name = String(row.name ?? '').trim();
  const path = String(row.categoryPath ?? '').trim();
  const combined = `${path} > ${name}`;
  const lot = String(row.id ?? '') === '3410' || /\b(?:bulk|lots?|collections?|bundles?|sets?|job lots?)\b/i.test(combined);
  if (lot !== (scope === 'lot')) return false;
  // 360 is the Art Prints selection shown in the reported saved draft, never a coin fallback.
  if (String(row.id ?? '') === '360' || coinCategoryExclusion(row)) return false;
  const parts = path.split(/\s*(?:>|\/)\s*/).filter(Boolean);
  const hasAncestry = parts.length > 1;
  const rootIsCoins = /^(?:coins?\b|paper money\b|banknotes?\b|numismatics?\b)/i.test(parts[0] || '');
  if (hasAncestry && !rootIsCoins) return false;
  const branch = `${parts.slice(1).join(' > ')} > ${name}`;
  if (kind === 'coin' && /\b(?:banknotes?|paper money|tokens?|jettons?|jetons?|medals?|medallions?|exonumia)\b/i.test(branch)) return false;
  if (kind === 'banknote' && !/\b(?:banknotes?|paper money)\b/i.test(branch)) return false;
  if (kind === 'token' && !/\b(?:tokens?|jettons?|jetons?)\b/i.test(branch)) return false;
  if (kind === 'exonumia' && !/\b(?:tokens?|jettons?|jetons?|medals?|medallions?|exonumia)\b/i.test(branch)) return false;
  if (kind === 'medal' && !/\b(?:medals?|medallions?)\b/i.test(branch)) return false;
  // The normal SWISH service may return a leaf's localized name without its ancestry.
  // Recognizable country/ancient labels are usable; the caller still requires live isLeaf proof.
  const namedCoinBranch = kind === 'coin' && (Boolean(coinCategoryContext('', { country: name }).country) || /^(?:roman(?: imperial| republican| provincial)?|greek|byzantine|celtic|hammered)$/i.test(name));
  return hasAncestry && rootIsCoins || namedCoinBranch || /\b(?:coins?|banknotes?|paper money|tokens?|jettons?|jetons?|medals?|medallions?|exonumia)\b/i.test(name);
}
/** AI copy is not taxonomy evidence. Retain the RPC-required specifics object, populated only by live enrichment. */
export function discardGeneratedCoinCategory(generated: Record<string, unknown>): Record<string, unknown> {
  const copy = { ...generated };
  for (const key of ['category', 'category_id', 'category_name', 'category_path', 'condition_id', 'item_specifics']) delete copy[key];
  return { ...copy, item_specifics: {} };
}

