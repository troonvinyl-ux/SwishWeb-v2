import { coinSearchPrefix, type CoinCategoryContext } from '@/lib/coinCategoryContext';
import { coinCategoryCountry } from '@/lib/coinCategoryCountry';
/** Bounded query leads for the SAME SWISH taxonomy service; no category IDs or alternate resolver. */
export function coinCategorySearches(query: string, title: string, scope: CoinCategoryContext, kind: string): string[] {
  const clean = query.trim().replace(/\s+/g, ' '), actualTitle = title.trim().replace(/\s+/g, ' ');
  if (['token', 'medal', 'exonumia'].includes(kind)) {
    const suffix = scope.lot ? ' collection' : '';
    const label = kind === 'medal' ? 'historical medals medallions' : kind === 'token' ? 'tokens jettons reckoning counters' : 'exonumia tokens medals';
    return [...new Set([clean || actualTitle, [scope.country, label, suffix].filter(Boolean).join(' '), label + suffix].map(value => value.slice(0, 100)))];
  }
  const manual = clean !== actualTitle && Boolean(coinCategoryCountry(clean));
  const first = manual ? (!/\b(?:coins?|banknotes?|tokens?|medals?)\b/i.test(clean) ? `${clean} ${kind}s${scope.lot ? ' lot' : ''}` : clean) : actualTitle;
  const fallback = scope.period !== 'ancient' && scope.country ? `${scope.country} ${kind}s${scope.lot ? ' lot' : ''}` : `${coinSearchPrefix(scope, kind)}s`;
  return [...new Set([first, fallback].map(value => value.slice(0, 100)))];
}

