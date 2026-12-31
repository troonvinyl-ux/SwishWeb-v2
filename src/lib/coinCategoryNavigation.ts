import { coinCategoryCountry } from '@/lib/coinCategoryCountry';
import { coinCategoryExclusion } from '@/lib/coinCategoryExclusion';
import { coinCategoryMismatch, coinCategoryRank, type CoinCategoryContext } from '@/lib/coinCategoryContext';
import { isNumismaticCategory, type NumismaticKind } from '@/lib/coinCategoryPolicy';
import type { TaxonomyRow } from '@/lib/ebayTaxonomyResponse';
/** Navigation parents are not listing selections. A British parent may contain Indian children. */
export function coinNavigationPriority(row: TaxonomyRow, scope: CoinCategoryContext, kind: NumismaticKind, root = false): number | null {
  if (coinCategoryExclusion({ ...row })) return null;
  if (row.isLeaf === true) return isNumismaticCategory({ ...row }, kind, scope.lot ? 'lot' : 'single') && !coinCategoryMismatch({ ...row }, scope) ? 100 + coinCategoryRank({ ...row }, scope) : null;
  if (root && !/^(?:coins?\b|paper money\b|banknotes?\b|numismatics?\b)/i.test(row.name)) return null;
  const name = row.name, country = coinCategoryCountry(name);
  if (country && scope.country && country !== scope.country && !/^(?:British|Commonwealth)$/i.test(name)) return null;
  if (!scope.lot && /\b(?:bulk|lots?|collections?|bundles?|sets?)\b/i.test(name)) return null;
  if (['token', 'medal', 'exonumia'].includes(kind)) {
    if (/\b(?:tokens?|jettons?|jetons?|medals?|medallions?|exonumia)\b/i.test(name)) {
      if (kind === 'token' && /medals?|medallions?/i.test(name) && !/tokens?/i.test(name) || kind === 'medal' && /tokens?/i.test(name) && !/medals?|medallions?/i.test(name)) return null;
      return 110;
    }
    if (/\b(?:banknotes?|paper money|ancient|hammered)\b/i.test(name)) return null;
  }
  if (kind === 'coin' && /\b(?:banknotes?|paper money|tokens?|jetons?|medals?|medallions?)\b/i.test(name)) return null;
  if (kind !== 'coin' && /\bancient\b/i.test(name)) return null;
  if (scope.period !== 'ancient' && /\b(?:ancient|roman|byzantine|celtic)\b/i.test(name)) return null;
  if (scope.period === 'modern' && /\b(?:hammered|medieval)\b/i.test(name)) return null;
  if (scope.tradition && /\b(?:roman|greek|byzantine)\b/i.test(name) && !new RegExp(`\\b${scope.tradition}\\b`, 'i').test(name)) return null;
  if (scope.country && country === scope.country) return 100;
  if (scope.tradition && new RegExp(`\\b${scope.tradition}\\b`, 'i').test(name)) return 100;
  if (scope.period === 'ancient' && /ancient/i.test(name)) return 90;
  if (scope.country === 'India' && /^(?:British|Commonwealth)$/i.test(name)) return 70;
  if (scope.lot && /\b(?:bulk|lots?|collections?)\b/i.test(name)) return 70;
  if (/European/i.test(name) && scope.country && ['Russia','Hungary','Austria','France','Germany','Italy','Spain','Portugal','Poland','Netherlands','Belgium','Sweden','Norway','Denmark','Switzerland','Greece','Ireland','Britain'].includes(scope.country)) return 60;
  return /^coins?$/i.test(name) ? 50 : /world|asian|african|american|oceanian|australasian/i.test(name) ? 40 : 10;
}

