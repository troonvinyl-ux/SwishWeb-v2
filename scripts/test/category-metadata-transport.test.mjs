import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRapidTypescript, rapidRecord } from './lib/load-rapid-typescript.mjs';
const ID = '995101'; // Synthetic fixture only.
const condition = { id: '3000', name: 'Used' };
const normalizers = {
  normalizeEbayAspects: rows => rows || [],
  normalizeEbayConditionPolicy: policy => ({ conditions: policy.conditions, required: true }),
  vinylRecordConditionPolicy: () => null,
  ebayConditionId: () => condition.id,
};
const metadata = { success: true, data: { category_id: ID, marketplace_id: 'EBAY_GB', is_leaf_category: true, aspects: [{ name: 'Denomination', values: ['PICE'], required: true, selectionOnly: true }] } };
const conditions = { success: true, data: { policy: { conditions: [condition] } } };
test('editor loads wrapped snake-case aspects and conditions for the selected service category', async () => {
  const calls = [];
  const { useEbayCategoryMetadata } = loadRapidTypescript('src/hooks/useEbayCategoryMetadata.ts', {
    '@tanstack/react-query': { useQuery: options => options.queryFn() },
    '@/lib/supabase': { getSupabaseClientAsync: async () => ({}), callEdgeFunction: async (_endpoint, body) => { calls.push(body); return { data: body.route === 'get_category_aspects' ? metadata : conditions, error: null }; } },
    '@/lib/moduleScope': { activateModuleScope: async () => {} }, '@/lib/ebayMusicContract': normalizers,
  });
  const result = await useEbayCategoryMetadata('seller', 'tenant', 'coins', ID, 'coins');
  assert.equal(result.aspectError, null); assert.deepEqual(result.aspects, metadata.data.aspects);
  assert.deepEqual(result.conditions, [condition]); assert.equal(result.conditionRequired, true);
  assert.ok(calls.every(call => call.tenantId === 'tenant' && call.categoryId === ID));
});
test('editor does not treat live non-leaf metadata as usable specifics despite a positive alias', async () => {
  const { useEbayCategoryMetadata } = loadRapidTypescript('src/hooks/useEbayCategoryMetadata.ts', {
    '@tanstack/react-query': { useQuery: options => options.queryFn() },
    '@/lib/supabase': { getSupabaseClientAsync: async () => ({}), callEdgeFunction: async (_endpoint, body) => ({ data: body.route === 'get_category_aspects' ? { ...metadata, data: { ...metadata.data, isLeaf: true, is_leaf_category: false } } : conditions, error: null }) },
    '@/lib/moduleScope': { activateModuleScope: async () => {} }, '@/lib/ebayMusicContract': normalizers,
  });
  const result = await useEbayCategoryMetadata('seller', 'tenant', 'coins', ID, 'coins');
  assert.ok(result.aspectError); assert.deepEqual(result.aspects, []);
});
test('capture enrichment retains a verified category and prefills its wrapped live specifics without another item or listing', async () => {
  const item = { id: 'coin', updated_at: 'v1', attributes: { country: 'British India', denomination: 'PICE' } }, calls = [];
  let persisted;
  const client = { from: () => {
    let updating = false;
    const q = { select() { return this; }, eq() { return this; }, update(patch) { persisted = patch.attributes; updating = true; return this; }, maybeSingle: async () => ({ data: updating ? { id: 'coin' } : item, error: null }) };
    return q;
  } };
  const { enrichScannedItemForListing } = loadRapidTypescript('src/lib/scanListingEnrichment.ts', {
    '@/lib/supabase': { callEdgeFunction: async (_endpoint, body) => { calls.push(body); return { data: body.route === 'get_category_aspects' ? metadata : conditions, error: null }; } },
    '@/lib/moduleScope': { verifyModuleScope: async () => {} },
    '@/lib/scopedCategoryLookup': { lookupScopedListingCategory: async () => ({ id: ID, name: 'Indian', categoryPath: 'Coins > British > Indian' }) },
    '@/lib/scanMarketResearch': { researchScanMarket: async () => ({ data: null, error: null }) },
    '@/lib/ebayMusicContract': normalizers, '@/lib/itemPhotos': { asRecord: rapidRecord },
    '@/lib/listingEditorData': { listingSpecifics: rapidRecord },
    '@/lib/coinListingFacts': { prefillCoinListingFacts: value => value, coinListingFactPatch: () => ({}) },
    '@/lib/coinListingInput': { coinListingInput: value => value.attributes },
  });
  const result = await enrichScannedItemForListing({ client, userId: 'seller', tenantId: 'tenant', nicheId: 'coins', itemId: 'coin', specialistId: 'coins', title: 'British India Pice', attributes: item.attributes, condition: 'Used', imageUrls: ['https://fixture.invalid/coin.jpg'] });
  assert.equal(result.category.id, ID); assert.equal(result.specificsError, null);
  assert.deepEqual(result.specifics, [{ name: 'Denomination', value: 'PICE' }]); assert.deepEqual(result.missingRequired, []);
  assert.equal(result.conditionId, condition.id); assert.equal(persisted.ebay_category_id, ID);
  assert.deepEqual(calls.map(call => call.route), ['get_category_aspects', 'get_condition_policies']);
});
