import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRapidTypescript, rapidRecord } from './lib/load-rapid-typescript.mjs';
function harness() {
  const calls = [], changes = [], form = { id: 'draft', title: 'British India Pice 1204', category: 'Indian', category_id: '', item_specifics: { Country: 'British India', Year: '1204' } };
  const revisionRef = { current: 'original' }, flight = { current: false };
  const draft = { form, formRef: { current: form }, revisionRef, item: { id: 'coin', specialist_id: 'coins', attributes: { country: 'British India', year: '1204' } }, change: (key, value) => { changes.push({ key, value }); } };
  const hook = loadRapidTypescript('src/hooks/useListingCategorySuggestion.ts', {
    react: { useRef: () => flight, useState: value => [value, () => {}] }, sonner: { toast: { success() {}, error() {} } },
    '@/lib/supabase': { getSupabaseClientAsync: async () => ({}) }, '@/lib/niche': { getActiveNicheId: () => 'coins' },
    '@/lib/listingSubmission': { listingNicheId: () => 'coins' }, '@/lib/itemPhotos': { asRecord: rapidRecord },
    '@/lib/listingReadiness': { publicationBlock: () => null }, '@/hooks/useCoinCategoryAutoselect': { useCoinCategoryAutoselect() {} },
    '@/hooks/useListingCategoryBrowser': { useListingCategoryBrowser: () => ({ selecting: false }) },
    '@/lib/listingCategorySelection': { retainedCoinIdentitySpecifics: value => value },
    '@/lib/scopedCategoryLookup': { lookupScopedListingCategory: async input => { calls.push(input); return { id: '993101', name: 'Indian', categoryPath: 'Coins > British > Indian' }; } },
  });
  return { flow: hook.useListingCategorySuggestion(draft, 'seller', 'tenant'), draft, calls, changes };
}
test('Find eBay category uses the typed Indian query while retaining the full coin title and facts', async () => {
  const h = harness(); await h.flow.suggest();
  assert.equal(h.calls.length, 1); assert.equal(h.calls[0].query, 'Indian');
  assert.equal(h.calls[0].title, 'British India Pice 1204'); assert.equal(h.calls[0].attributes.country, 'British India');
  assert.deepEqual(h.changes.find(change => change.key === 'category_id'), { key: 'category_id', value: '993101' });
  assert.deepEqual(h.changes.find(change => change.key === 'item_specifics').value, { Country: 'British India', Year: '1204' });
  assert.equal(h.changes.some(change => ['title', 'description', 'price'].includes(change.key)), false);
});
test('automatic selection still uses the normal title path, not a stale category label', async () => {
  const h = harness(); await h.flow.suggest(true);
  assert.equal(h.calls[0].query, undefined); assert.equal(h.calls[0].title, h.draft.form.title);
});
test('an existing publication claim stops both manual and automatic category replacement', async () => {
  for (const automatic of [false, true]) {
    const h = harness(); h.draft.form.publish_claim_id = 'accepted-claim'; await h.flow.suggest(automatic);
    assert.equal(h.calls.length, 0); assert.equal(h.changes.length, 0);
  }
});
