import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRapidTypescript } from './lib/load-rapid-typescript.mjs';
const original = 'https://saved.test/original.jpg', legacy = 'https://saved.test/studio/old.png';
function open(selection) {
  const listing = { id: 'draft', tenant_id: 'tenant', item_id: 'coin' }, item = { id: 'coin', tenant_id: 'tenant', specialist_id: 'coins', media: [original], attributes: { ebay_listing_media: selection, _smart_studio_images: { old: { originalUri: original, enhancedUri: legacy } } } };
  const effects = [], states = [];
  const module = loadRapidTypescript('src/hooks/useListingEditorDraft.ts', {
    react: { useState: value => [value, next => states.push(next)], useRef: value => ({ current: value }), useEffect: effect => effects.push(effect) },
    '@/hooks/useSupabaseQuery': { useTableRow: table => ({ data: table === 'listings' ? listing : item, refetch: async () => {} }) },
    '@/lib/listingEditorData': { hydrateListingEditor: row => row },
  });
  module.useListingEditorDraft('draft', 'tenant'); effects.forEach(effect => effect());
  return states.find(value => Array.isArray(value));
}
test('a saved obsolete coin derivative recovers its original, never an old mask or engine', () => { assert.deepEqual(open([legacy]), [original]); });
test('empty seller photo selection remains empty during obsolete derivative recovery', () => { assert.deepEqual(open([]), []); });
