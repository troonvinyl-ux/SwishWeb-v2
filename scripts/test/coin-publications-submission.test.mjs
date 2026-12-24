import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRapidTypescript, rapidRecord } from './lib/load-rapid-typescript.mjs';
const ID = '994002'; // Synthetic fixture, not a production eBay category.
function harness(patch = {}) {
  const calls = [], notices = [], events = [];
  let mutation = null, afterCheck = () => {};
  const row = { id: 'draft', item_id: 'coin', tenant_id: 'tenant', marketplace_id: 'ebay', title: 'British India Pice 1204', status: 'draft', category_id: ID, publish_claim_id: null, updated_at: 'v1' };
  const item = { id: 'coin', tenant_id: 'tenant', specialist_id: 'coins', status: 'listed', updated_at: 'v1', attributes: { _rapid_capture_id: 'coin', country: 'British India', ebay_category_id: ID, ebay_category_name: 'Indian', ebay_category_path: 'Coins > British > Indian', ebay_condition_id: '3000' } };
  const form = { ...row, category: 'Indian', category_path: 'Coins > British > Indian', condition_id: '3000', ...patch };
  const draft = { form, formRef: { current: form }, item, photos: ['https://fixture.invalid/coin.jpg'], dirtyRef: { current: false }, editRef: { current: 0 }, revisionRef: { current: 'initial' }, commit() {}, refresh: async () => {} };
  const q = { select() { return this; }, eq() { return this; }, then(resolve, reject) { return Promise.resolve({ data: [], error: null }).then(resolve, reject); }, single: async () => ({ data: item, error: null }) };
  const client = { from: () => q };
  class EdgeFunctionError extends Error { get displayMessage() { return this.message; } }
  const { useListingEditorActions } = loadRapidTypescript('src/hooks/useListingEditorActions.ts', {
    react: { useState: initial => [initial, () => {}], useRef: value => ({ current: value }), useEffect() {} },
    '@tanstack/react-query': { useQueryClient: () => ({ invalidateQueries: async () => {} }) },
    sonner: { toast: { error: value => notices.push(value), info: value => notices.push(value), success: value => notices.push(value), warning: value => notices.push(value) } },
    '@/lib/supabase': { EdgeFunctionError, getSupabaseClientAsync: async () => client, callEdgeFunction: async (endpoint, body) => {
      calls.push({ endpoint, body }); events.push(body.route);
      if (body.route === 'get_category_aspects') { afterCheck(); return { data: { success: true, isLeaf: true, marketplaceId: 'EBAY_GB', categoryId: ID, categoryName: 'Indian', ...mutation }, error: null }; }
      row.external_listing_id = '1234567890'; row.status = 'active'; return { data: { success: true, externalListingId: row.external_listing_id }, error: null };
    } },
    '@/lib/moduleScope': { activateModuleScope: async () => {} }, '@/lib/listingReadiness': { publicationBlock: () => null },
    '@/lib/listingStatusRecovery': {}, '@/lib/acceptedPublication': { readAcceptedPublication: () => null, retainAcceptedPublication() {}, clearAcceptedPublication() {} },
    '@/lib/listingClarification': { listingClarification: () => ({ target: 'specifics' }) },
    '@/lib/listingSubmission': { listingNicheId: () => 'coins', readSubmissionListing: async () => ({ ...row }), prepareSharedSubmission: async () => { events.push('prepare'); return { ...row }; } },
    '@/lib/listingEditorData': { hydrateListingEditor: listing => ({ ...form, ...listing }) }, '@/lib/scanToLiveTiming': { completeScanToLive() {} },
    '@/lib/inventoryLifecycle': { hasLiveSibling: () => false }, '@/lib/itemPhotos': { asRecord: rapidRecord },
    '@/lib/rapidCoinPublication': { rapidPublicationBlocked: async () => false, beginRapidPublication: async () => { events.push('journal'); return true; }, recordRapidPublication: async () => { events.push('accept'); } },
    '@/lib/rapidPublicationRecovery': {}, '@/lib/listingPublishOutcome': { confirmedPublishRejection: () => false },
    '@/hooks/useListingEditorSave': { useListingEditorSave: () => ({ isPending: false, mutateAsync: async () => assert.fail('No save is needed for this clean fixture') }) },
  });
  return { actions: useListingEditorActions(draft, 'seller', 'tenant', []), calls, events, notices, draft, row, metadata: value => { mutation = value; }, race: callback => { afterCheck = callback; } };
}
test('a Publications draft cannot reach a category API, queue attempt, save or publish', async () => {
  const h = harness({ category: 'Publications', category_path: 'Coins > Coins > Publications' });
  assert.equal(h.actions.canPublish, false); assert.match(h.actions.reason, /Publications/);
  assert.equal(await h.actions.publish(), false); assert.deepEqual(h.events, []); assert.equal(h.calls.length, 0);
});
test('live Publications metadata blocks a falsely labelled country category before a rapid journal or publish', async () => {
  const h = harness(); h.metadata({ categoryName: 'Publications', categoryPath: 'Coins > Coins > Publications' });
  assert.equal(await h.actions.publish(), false); assert.deepEqual(h.events, ['get_category_aspects']); assert.match(h.notices.join(' '), /Publications/);
});
test('valid physical-coin category is checked before queue journal and sent unchanged to the shared publisher', async () => {
  const h = harness(); assert.equal(await h.actions.publish(), true);
  assert.deepEqual(h.events.slice(0, 4), ['get_category_aspects', 'prepare', 'journal', 'publish']);
  const sent = h.calls.find(call => call.body.route === 'publish');
  assert.equal(sent.endpoint, 'swish-ebay-list'); assert.equal(sent.body.categoryId, ID); assert.equal(sent.body.listingId, 'draft');
});
test('a category changed on the server during verification is never silently substituted at publication', async () => {
  const h = harness(); h.race(() => { h.row.category_id = '994001'; });
  assert.equal(await h.actions.publish(), false); assert.equal(h.events.includes('journal'), false); assert.equal(h.events.includes('publish'), false);
  assert.match(h.notices.join(' '), /category changed/);
});
test('a concurrent claim or edit remains protected while live requirements are being checked', async () => {
  for (const kind of ['claim', 'edit']) {
    const h = harness(); h.race(() => { if (kind === 'claim') h.row.publish_claim_id = 'existing-claim'; else h.draft.revisionRef.current = 'newer'; });
    assert.equal(await h.actions.publish(), false); assert.equal(h.events.includes('journal'), false); assert.equal(h.events.includes('publish'), false);
    assert.match(h.notices.join(' '), kind === 'claim' ? /Refresh status/ : /changed/);
  }
});
test('an already claimed listing is not modified or revalidated by category repair', async () => {
  const h = harness(); h.row.publish_claim_id = 'original-claim';
  assert.equal(await h.actions.publish(), false); assert.deepEqual(h.calls, []); assert.deepEqual(h.events, []);
});
