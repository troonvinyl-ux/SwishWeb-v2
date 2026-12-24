import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { loadRapidTypescript } from './lib/load-rapid-typescript.mjs';
import { numisEdgeFace } from './lib/numis-edge-fixtures.mjs';
globalThis.crypto ||= webcrypto;
function harness(nicheId, fail = false) {
  const original = 'https://saved.test/original.jpg', calls = [];
  let item = { id: 'item', tenant_id: 'tenant', specialist_id: nicheId === 'coins' ? 'coins' : 'clothing', updated_at: 'version', media: [original], attributes: {} };
  const client = { auth: { getSession: async () => ({ data: { session: { user: { id: 'seller' } } } }) }, from: () => {
    let patch; const q = { select: () => q, eq: () => q, in: () => q, abortSignal: () => q, single: async () => ({ data: item }), update: value => { patch = value; return q; }, maybeSingle: async () => { assert.equal('media' in patch, false); item = { ...item, ...patch }; return { data: { id: item.id } }; } }; return q;
  } };
  const photos = loadRapidTypescript('src/lib/itemPhotos.ts');
  const studio = loadRapidTypescript('src/lib/itemStudio.ts', {
    '@/lib/supabase': { getSupabaseClientAsync: async () => client, callEdgeFunction: async (endpoint, body) => { calls.push(endpoint); assert.equal(body.nicheId, nicheId); return { data: { version: photos.STUDIO_VERSION, status: 'ready', enhancedUri: 'https://saved.test/legacy.png', quality: { sourcePixelsOnly: true, fidelityPassed: true } } }; } },
    '@/lib/moduleScope': { verifyModuleScope: async () => {} }, '@/lib/niche': { getActiveNicheId: () => nicheId, getSpecialistIdsForNiche: () => [item.specialist_id] },
    '@/lib/itemPhotos': photos, '@/lib/studioImageInput': { studioImageInput: async () => { calls.push('non-Numis transport'); return 'copy'; } },
    '@/lib/numisEdge': { prepareNumisEdgePhoto: async () => { calls.push('NumisEdge'); if (fail) throw Error('NumisEdge unavailable'); return numisEdgeFace(original, 'obverse'); } },
  });
  return { calls, item: () => item, run: () => studio.prepareItemStudioPhoto({ userId: 'seller', tenantId: 'tenant', itemId: 'item', original, signal: new AbortController().signal, force: true }) };
}
test('Numis inventory processing never calls the old gateway and retains original media', async () => {
  const h = harness('coins'), item = await h.run(); assert.deepEqual(h.calls, ['NumisEdge']); assert.deepEqual(item.media, ['https://saved.test/original.jpg']);
});
test('NumisEdge failure leaves item metadata untouched; it cannot fall back to BackgroundErase', async () => {
  const h = harness('coins', true); await assert.rejects(h.run(), /NumisEdge unavailable/); assert.deepEqual(h.calls, ['NumisEdge']); assert.deepEqual(h.item().attributes, {});
});
test('other niches keep the original transport and BackgroundErase gateway', async () => {
  const h = harness('clothing'); await h.run(); assert.deepEqual(h.calls, ['non-Numis transport', 'swish-coin-image-enhance']);
});
