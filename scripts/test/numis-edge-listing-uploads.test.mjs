import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRapidTypescript } from './lib/load-rapid-typescript.mjs';
const original = 'https://saved.test/item/original.jpg', cutout = 'https://saved.test/studio/transparent.png';
function harness(niche = 'coins') {
  const calls = [], states = [], notices = [];
  const module = loadRapidTypescript('src/hooks/useListingPhotoUploads.ts', {
    react: { useState: value => [value, next => states.push(next)], useRef: value => ({ current: value }), useEffect: () => {} },
    sonner: { toast: { success: value => notices.push(value), error: value => notices.push(value), warning: value => notices.push(value) } },
    '@/lib/supabase': { getSupabaseClientAsync: async () => ({ storage: { from: () => ({ upload: async () => ({ data: { path: 'item/original.jpg' } }), getPublicUrl: () => ({ data: { publicUrl: original } }) }) } }) },
    '@/lib/prepareListingCoinUpload': { prepareListingCoinUpload: async input => { calls.push(input.original); assert.equal(input.isCurrent(), true); return { item: { id: 'coin' }, transparent: cutout }; } },
  });
  let selected = [], adopted = null;
  const hook = module.useListingPhotoUploads('coin', urls => { selected = urls; }, { coins: niche === 'coins', userId: 'seller', tenantId: 'tenant', onPrepared: item => { adopted = item; } });
  return { hook, calls, selected: () => selected, adopted: () => adopted, notices };
}
test('gallery listing uploads retain originals but select shared transparent PNGs', async () => {
  const h = harness(); await h.hook.add([{ type: 'image/jpeg', name: 'original.jpg' }]); assert.deepEqual(h.calls, [original]); assert.deepEqual(h.selected(), [cutout]); assert.equal(h.adopted().id, 'coin');
});
test('coin edit reprocesses through NumisEdge without invoking a local colour editor', async () => {
  const h = harness(); assert.equal(await h.hook.edit(original, 90, 140, 150), cutout); assert.deepEqual(h.calls, [original]);
});
test('other niche uploads retain their original selection without calling NumisEdge', async () => {
  const h = harness('clothing'); await h.hook.add([{ type: 'image/jpeg', name: 'original.jpg' }]); assert.deepEqual(h.calls, []); assert.deepEqual(h.selected(), [original]); assert.equal(h.adopted(), null);
});
