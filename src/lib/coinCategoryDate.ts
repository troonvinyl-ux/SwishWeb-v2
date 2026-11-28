import { coinRecord, coinScalar } from '@/lib/coinFactNormalization';
const NON_GREGORIAN = /\b(?:A\.?H\.?|Hijri|Hegira|Samvat|Vikram|V\.?S\.?|Saka|Bengali era|Bengali calendar)\b/i;
const DATE_KEYS = ['year', 'date', 'issue_year', 'issue_date', 'coin_date', 'visible_date', 'year_made', 'yearMade', 'yearRange', 'date_range', 'calendar', 'date_calendar', 'year_calendar', 'date_system'];
/** Use Gregorian dates for taxonomy range checks, never silently convert a recorded coin date. */
export function coinCategoryYear(dates: string, title: string, attributes: Record<string, unknown>, country: string | null): number | null {
  const sources = [attributes, ...['coinFields', 'attributesConfirmed', '_coin_specific_overrides', '_collector_research_fields', '_coin_reread_fields'].map(key => coinRecord(attributes[key]))];
  const explicit = sources.flatMap(source => ['gregorian_year', 'year_ce'].map(key => coinScalar(source[key]))).find(value => /^(?:1\d{3}|20\d{2}|2100)$/.test(value));
  if (explicit) return Number(explicit);
  const raw = dates || title;
  if (/\?|\b(?:BC|BCE|uncertain|illegible)\b/i.test(raw)) return null;
  const years = [...new Set(raw.match(/\b(?:1\d{3}|20\d{2}|2100)\b/g) || [])];
  if (years.length !== 1) return null;
  const evidence = [title, dates, ...sources.flatMap(source => DATE_KEYS.map(key => coinScalar(source[key]))), coinScalar(coinRecord(attributes._coin_packet).transcript)].join(' ');
  if (NON_GREGORIAN.test(evidence)) return null;
  const year = Number(years[0]);
  const explicitGregorian = /\b(?:Gregorian|A\.?D\.?|C\.?E\.?)\b/i.test(evidence);
  const issuer = [title, ...sources.flatMap(source => ['country', 'country_of_origin', 'countryOfOrigin', 'issuing_country', 'issuer', 'issuing_authority', 'period'].map(key => coinScalar(source[key])))].join(' ');
  // A bare 1204 on a British-India issue cannot safely be used as 1204 CE.
  // Keep it in attribution, but don't eliminate India using an unverified calendar.
  if (!explicitGregorian && country === 'India' && year < 1600 && /\b(?:British India|British Indian|East India Company|EIC|presidenc(?:y|ies))\b/i.test(issuer)) return null;
  return year;
}
