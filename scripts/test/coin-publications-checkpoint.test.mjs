import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRapidTypescript, rapidRecord, rapidText, rapidStrings } from './lib/load-rapid-typescript.mjs';
const lookup = loadRapidTypescript('src/lib/categoryLookup.ts');
const publications = { id: '994001', name: 'Publications', categoryPath: 'Coins > Coins > Publications' };
const indian = { id: '994002', name: 'Indian', categoryPath: 'Coins > British > Indian' }; // Fixture IDs only.
function harness(replacement) {
  let research = 0, creates = 0, saved = null;
  const checkpoint = { itemId: 'coin', identification: { canonicalTitle: 'British India Pice 1204', specialistId: 'coins', attributes: { country: 'British India' } }, photos: {}, coinStudio: { prepared: false, photos: ['obverse', 'reverse'], warnings: [] }, preparation: { category: publications, categoryError: null }, generated: { title: 'British India Pice 1204', description: 'Original wear.', category_id: publications.id, category: publications.name, category_path: publications.categoryPath, condition_id: '3000', recommended_price: 10, item_specifics: { Author: 'Not a book' } } };
  const q = { select() { return this; }, eq() { return this; }, single: async () => ({ data: { id: 'draft', title: checkpoint.generated.title, description: checkpoint.generated.description, price: 10, status: 'draft' }, error: null }) };
  const client = { from: () => q, rpc: async (name, body) => { assert.equal(name, 'swish_create_listing_draft'); creates++; saved = body; return { data: 'draft', error: null }; } };
  const { prepareQuickCapture } = loadRapidTypescript('src/lib/quickCaptureFlow.ts', {
    '@/lib/captureRequest': { captureRecord: rapidRecord, captureText: rapidText, captureStrings: rapidStrings, assertCaptureScope: async () => {}, captureRequest: async () => assert.fail('Do not repeat identification or generation') },
    '@/lib/sharedScanPhotos': {}, '@/lib/capturePersistence': { persistCapturePhotos: async () => ['obverse', 'reverse'] }, '@/lib/itemStudio': {},
    '@/lib/coinListingGate': { assertCoinDraftReady: () => null }, '@/lib/numistaCapture': { captureNumistaReference: () => null, parseNumistaNumber: () => null },
    '@/lib/scanListingEnrichment': { enrichScannedItemForListing: async input => { assert.equal(input.itemId, 'coin'); research++; return { categoryLookupVersion: lookup.CATEGORY_LOOKUP_VERSION, category: replacement, categoryError: replacement ? null : 'Category unavailable', specifics: replacement ? [{ name: 'Country', value: 'British India' }] : [], market: null, missingRequired: [] }; } },
    '@/lib/itemPhotos': { asRecord: rapidRecord },
  });
  const options = { scope: { client, userId: 'seller', tenantId: 'tenant', nicheId: 'coins' }, checkpoint, specialistId: 'coins', mode: 'item', answers: {}, photos: [{ slotId: 'obverse' }, { slotId: 'reverse' }], onCheckpoint: patch => Object.assign(checkpoint, patch), onProgress() {} };
  return { run: () => prepareQuickCapture(options), checkpoint, saved: () => saved, research: () => research, creates: () => creates };
}
test('an unsaved Publications checkpoint is repaired on the same coin without generating another identification or copy', async () => {
  const h = harness(indian); assert.equal((await h.run()).listingId, 'draft');
  assert.equal(h.research(), 1); assert.equal(h.creates(), 1);
  const body = h.saved(); assert.equal(body.p_item_id, 'coin'); assert.equal(body.p_category_id, indian.id); assert.equal(body.p_listing.category_id, indian.id);
  assert.equal(body.p_listing.title, 'British India Pice 1204'); assert.equal(body.p_listing.description, 'Original wear.');
  assert.equal(body.p_listing.item_specifics.Author, undefined); assert.equal(JSON.stringify(body).includes('Publications'), false);
  await h.run(); assert.equal(h.research(), 1); assert.equal(h.creates(), 1);
});
test('failed lookup leaves a category-free editable draft, not the discarded machine Publications category in the RPC payload', async () => {
  const h = harness(null); await h.run(); const body = h.saved();
  assert.equal(body.p_category_id, null); assert.equal(body.p_listing.category_id, undefined); assert.equal(body.p_listing.category, undefined); assert.equal(body.p_listing.condition_id, undefined);
  assert.deepEqual(body.p_listing.item_specifics, {}); assert.equal(body.p_listing.title, 'British India Pice 1204'); assert.equal(h.creates(), 1);
});
test('an existing saved draft is never recreated or remotely rewritten by checkpoint repair', async () => {
  const h = harness(indian); h.checkpoint.listingId = 'draft'; await h.run();
  assert.equal(h.creates(), 0); assert.equal(h.research(), 0); assert.equal(h.saved(), null);
});
