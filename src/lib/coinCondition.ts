import type { EbayCondition } from '@/lib/ebayMusicContract';

/** Only a condition advertised by the current category policy may be selected. */
export function ungradedCoinCondition(conditions: EbayCondition[] | undefined): EbayCondition | undefined {
  return conditions?.find(condition => /^ungraded(?:\s*\(.*\))?$/i.test(condition.label.trim()) && /^\d+$/.test(condition.id));
}
