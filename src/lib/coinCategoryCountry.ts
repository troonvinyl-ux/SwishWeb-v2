/** Category geography only: keep the original issuer label in listing evidence. */
const COUNTRIES: Record<string, RegExp> = {
  Russia: /\b(?:russia|russian|ussr|soviet)\b/i, Italy: /\b(?:italy|italian)\b/i,
  Britain: /\b(?:britain|british|united kingdom|great britain|england|english|uk)\b/i,
  France: /\b(?:france|french)\b/i, Germany: /\b(?:germany|german)\b/i,
  Spain: /\b(?:spain|spanish)\b/i, Portugal: /\b(?:portugal|portuguese)\b/i,
  'United States': /\b(?:united states|usa|u\.s\.a\.|american)\b/i, Canada: /\b(?:canada|canadian)\b/i,
  Australia: /\b(?:australia|australian)\b/i, China: /\b(?:china|chinese)\b/i,
  Japan: /\b(?:japan|japanese)\b/i, India: /\b(?:india|indian)\b/i,
  Netherlands: /\b(?:netherlands|dutch)\b/i, Belgium: /\b(?:belgium|belgian)\b/i,
  Austria: /\b(?:austria|austrian)\b/i, Hungary: /\b(?:hungary|hungarian)\b/i,
  Poland: /\b(?:poland|polish)\b/i, Sweden: /\b(?:sweden|swedish)\b/i,
  Denmark: /\b(?:denmark|danish)\b/i, Norway: /\b(?:norway|norwegian)\b/i,
  Switzerland: /\b(?:switzerland|swiss)\b/i, Ireland: /\b(?:ireland|irish)\b/i,
  Mexico: /\b(?:mexico|mexican)\b/i, Greece: /\b(?:greece|greek)\b/i,
};
function countryInLabel(value: string): string | null {
  const matches = Object.entries(COUNTRIES).filter(([, pattern]) => pattern.test(value)).map(([name]) => name);
  // British India is one historical issuer, not contradictory Britain/India evidence.
  if (matches.length === 2 && matches.includes('Britain') && matches.includes('India')) return 'India';
  return matches.length === 1 ? matches[0] : null;
}
export function coinCategoryCountry(value: string): string | null {
  const parts = value.split(/\s*(?:>|»|\/)\s*/).filter(Boolean);
  // A more specific Indian child belongs to India even under a British parent.
  if (parts.length > 1) for (const part of [...parts].reverse()) {
    const country = countryInLabel(part);
    if (country) return country;
  }
  return countryInLabel(value);
}
