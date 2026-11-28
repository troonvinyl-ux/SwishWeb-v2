import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRapidTypescript } from './lib/load-rapid-typescript.mjs';
const lookup = loadRapidTypescript('src/lib/categoryLookup.ts');
const guard = loadRapidTypescript('src/lib/listingCoinCategory.ts');
const context = { nicheId: 'coins', specialistId: 'coins', title: 'Hungary 1673 coin', attributes: { country: 'Hungary', year: '1673', period: 'hammered' } };
const european = { id: '993001', name: 'Other European Coins', categoryPath: 'Coins > Coins > European > Other European Coins', isLeaf: true };
const hungary = { id: '993002', name: 'Hungary', categoryPath: 'Coins > Coins > European > Hungary', isLeaf: true };
const response = rows => async () => ({ data: { success: true, suggestions: rows }, error: null });
// IDs are synthetic test values; no production category is hard-coded.
test('a valid wider coin subcategory is not rejected merely for lacking country or manufacturing-style wording', async () => {
  const result = await lookup.lookupListingCategory('tenant', context.title, response([european]), context);
  assert.equal(result.id, european.id);
  assert.equal(guard.coinListingCategoryIssue({ title: context.title, category_id: result.id, category: result.name, category_path: result.categoryPath }, { specialist_id: 'coins', attributes: context.attributes }), null);
});
test('a specific matching country still outranks a broader valid leaf returned by the same service', async () => {
  assert.equal((await lookup.lookupListingCategory('tenant', context.title, response([european, hungary]), context)).id, hungary.id);
});
test('explicit wrong-country, ancient-period, artwork and bulk-lot contradictions remain rejected', async () => {
  for (const row of [
    { ...hungary, name: 'Austria', categoryPath: 'Coins > European > Austria' },
    { ...hungary, name: 'Roman Imperial', categoryPath: 'Coins > Ancient > Roman Imperial' },
    { ...hungary, id: '360', name: 'Art Prints', categoryPath: 'Art > Art Prints' },
    { ...hungary, id: '3410', name: 'Collections/Bulk Lots', categoryPath: 'Coins > Collections/Bulk Lots' },
  ]) await assert.rejects(lookup.lookupListingCategory('tenant', context.title, response([row]), context), /coin category/);
});

test('a confirmed live eBay listing may retain a saved rootless regional coin leaf', () => {
  const form = {
    title: 'Provisional: Brazil 40 Reis Countermarked on 80 Reis, 1830-1835 (Ico/Cuyaba)',
    status: 'active', external_listing_id: '800978529549',
    category_id: '16569009', category: 'Latin America/Caribbean', category_path: '',
  };
  const item = { specialist_id: 'coins', attributes: { ebay_category_id: '16569009', ebay_category_name: 'Latin America/Caribbean', country_of_origin: 'Brazil', year_made: '1830' } };
  assert.equal(guard.coinListingCategoryIssue(form, item), null);
});
test('a rootless regional leaf remains guarded until eBay has confirmed the saved live identity', () => {
  const form = { title: 'Brazil 40 Reis', status: 'draft', category_id: '16569009', category: 'Latin America/Caribbean', category_path: '' };
  const item = { specialist_id: 'coins', attributes: { ebay_category_id: '16569009', ebay_category_name: 'Latin America/Caribbean', country_of_origin: 'Brazil' } };
  assert.match(guard.coinListingCategoryIssue(form, item) || '', /not a supported category/);
});
