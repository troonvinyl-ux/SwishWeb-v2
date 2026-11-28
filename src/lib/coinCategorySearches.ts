import { coinSearchPrefix, type CoinCategoryContext } from '@/lib/coinCategoryContext';
import { coinCategoryCountry } from '@/lib/coinCategoryCountry';
/** Bounded query leads for the SAME SWISH taxonomy service; no category IDs or alternate resolver. */
export function coinCategorySearches(query: string, title: string, scope: CoinCategoryContext, kind: string): string[] {
  const clean = query.trim().replace(/\s+/g, ' '), actualTitle = title.trim().replace(/\s+/g, ' ');
  const manual = clean !== actualTitle && Boolean(coinCategoryCountry(clean));
  const first = manual ? (!/\b(?:coins?|banknotes?|tokens?|medals?)\b/i.test(clean) ? `${clean} ${kind}s${scope.lot ? ' lot' : ''}` : clean) : actualTitle;
  const fallback = scope.period !== 'ancient' && scope.country ? `${scope.country} ${kind}s${scope.lot ? ' lot' : ''}` : `${coinSearchPrefix(scope, kind)}s`;
  return [...new Set([first, fallback].map(value => value.slice(0, 100)))];
}
