import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRapidTypescript } from './lib/load-rapid-typescript.mjs';
const taxonomy = loadRapidTypescript('src/lib/ebayTaxonomyResponse.ts');
const { lookupListingCategory } = loadRapidTypescript('src/lib/categoryLookup.ts');
const { verifyListingCategory } = loadRapidTypescript('src/lib/verifyListingCategory.ts');
// Synthetic IDs only. Production categories always come from the existing service.
const leaf = { id: '995101', name: 'Indian', categoryPath: 'Coins > Coins > British > Indian' };
const input = { nicheId: 'coins', specialistId: 'coins', title: 'British India Pice 1204', attributes: { country: 'British India', year: '1204', denomination: 'PICE' } };
const ok = data => ({ data, error: null });
test('native leaf aliases and negative flags normalize without extra requests or positive-flag masking', async () => {
  for (const key of ['isLeaf', 'is_leaf', 'isLeafCategory', 'is_leaf_category', 'leafCategoryTreeNode', 'LeafCategory']) {
    const calls = [];
    assert.equal(taxonomy.normalizeTaxonomyRow({ ...leaf, [key]: true }).isLeaf, true);
    assert.equal(taxonomy.normalizeTaxonomyRow({ ...leaf, isLeaf: true, category: { [key]: false } }).isLeaf, false);
    const selected = await lookupListingCategory('tenant', input.title, async (_endpoint, body) => { calls.push(body); return ok({ success: true, suggestions: [{ ...leaf, [key]: true }] }); }, input);
    assert.equal(selected.id, leaf.id); assert.deepEqual(calls.map(call => call.route), ['get_category_suggestions']);
  }
});
test('raw eBay suggestions without leaf flags obtain proof through native aspects, including zero-aspect leaves', async () => {
  const original = JSON.stringify(input);
  for (const metadata of [
    { success: true, data: { category_id: leaf.id, marketplace_id: 'EBAY_GB', is_leaf_category: true, aspects: [] } },
    { success: true, isLeafCategory: true, aspects: [] },
    { aspects: [] },
  ]) {
    const calls = [];
    const selected = await lookupListingCategory('tenant', input.title, async (endpoint, body) => {
      calls.push({ endpoint, ...body });
      return ok(body.route === 'get_category_aspects' ? metadata : { categorySuggestions: [{ category: { categoryId: leaf.id, categoryName: leaf.name }, categoryTreeNodeAncestors: [{ categoryName: 'Coins', categoryTreeNodeLevel: 1 }, { categoryName: 'British', categoryTreeNodeLevel: 2 }] }] });
    }, input);
    assert.equal(selected.id, leaf.id); assert.equal(selected.name, leaf.name);
    assert.deepEqual(calls.map(call => call.route), ['get_category_suggestions', 'get_category_aspects']);
    assert.equal(calls[1].endpoint, 'swish-ebay-category'); assert.equal(calls[1].categoryId, leaf.id); assert.equal(calls[1].forceLive, true);
  }
  assert.equal(JSON.stringify(input), original);
});
test('live negative flags, mismatched IDs, foreign marketplaces and empty acknowledgements fail closed', async () => {
  for (const patch of [
    { isLeaf: false }, { is_leaf_category: false }, { category_id: '995999' }, { marketplace_id: 'EBAY_US' },
    { category: { categoryId: '995999' } }, { validation: { marketplace_id: 'EBAY_US' } }, { valid: false },
  ]) await assert.rejects(verifyListingCategory('tenant', leaf, async () => ok({ success: true, isLeaf: true, aspects: [], ...patch }), input));
  await assert.rejects(verifyListingCategory('tenant', leaf, async () => ok({ success: true }), input), /verify/);
});
test('a hidden Publications leaf is rejected on live readback and is not resurrected by compatibility flags', async () => {
  const calls = [];
  await assert.rejects(lookupListingCategory('tenant', input.title, async (_endpoint, body) => {
    calls.push(body);
    return ok(body.route === 'get_category_aspects' ? { success: true, isLeaf: true, category_id: leaf.id, category_name: 'Publications', category_path: 'Coins > Coins > Publications', aspects: [] } : { suggestions: [{ ...leaf, ...(calls.length > 1 ? { isLeaf: true } : {}) }] });
  }, input), /Publications/);
  assert.equal(calls.filter(call => call.route === 'get_category_aspects').length, 1);
  assert.equal(calls.some(call => /publish|create|save/.test(call.route)), false);
});
test('verification is bounded across title/country retries and unknown flags never imply valid leaves', async () => {
  const calls = [], rows = Array.from({ length: 8 }, (_, i) => ({ ...leaf, id: String(995200 + i) }));
  await assert.rejects(lookupListingCategory('tenant', input.title, async (_endpoint, body) => {
    calls.push(body); return ok(body.route === 'get_category_aspects' ? { success: false, error: 'Live leaf verification unavailable' } : { suggestions: rows });
  }, input), /verification unavailable/);
  assert.equal(calls.filter(call => call.route === 'get_category_suggestions').length, 4);
  assert.equal(calls.filter(call => call.route === 'get_category_aspects').length, 3);
});
test('auth denial and changed editor scopes during leaf proof stop before compatibility or mutations', async () => {
  for (const status of [401, 403]) {
    const calls = [];
    await assert.rejects(lookupListingCategory('tenant', input.title, async (_endpoint, body) => {
      calls.push(body); return body.route === 'get_category_aspects' ? { data: null, error: { status, message: 'Denied' } } : ok({ suggestions: [leaf] });
    }, input), /Denied/);
    assert.equal(calls.length, 2);
  }
  let current = true;
  await assert.rejects(lookupListingCategory('tenant', input.title, async (_endpoint, body) => {
    if (body.route === 'get_category_aspects') { current = false; return ok({ aspects: [] }); }
    return ok({ suggestions: [leaf] });
  }, { ...input, isCurrent: () => current }), /workspace/);
});
