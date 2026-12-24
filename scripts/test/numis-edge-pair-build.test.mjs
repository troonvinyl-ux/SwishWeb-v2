import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRapidTypescript } from './lib/load-rapid-typescript.mjs';
import { numisEdgeFace } from './lib/numis-edge-fixtures.mjs';
const originals = ['https://saved.test/obverse.jpg', 'https://saved.test/reverse.jpg'];
async function pair(patch = {}, failed = false) {
  let item = { specialist_id: 'coins', media: originals, attributes: { _smart_studio_images: {} } }, requests = 0;
  const module = loadRapidTypescript('src/lib/coinStudioPair.ts', {
    '@/lib/itemStudio': { prepareItemStudioPhoto: async ({ original }) => {
      requests++; const side = original === originals[0] ? 'obverse' : 'reverse';
      if (failed && side === 'reverse') throw Error('NumisEdge second face unavailable; retry.');
      const face = numisEdgeFace(original, side, side === 'reverse' ? patch : {});
      item = { ...item, attributes: { _smart_studio_images: { ...item.attributes._smart_studio_images, [side]: face } } }; return item;
    } },
  });
  return { result: await module.prepareCoinStudioPair({ userId: 'seller', tenantId: 'tenant', itemId: 'coin', originals, signal: new AbortController().signal }), requests };
}
test('both faces must come from one server-selected production build', async () => {
  const success = await pair(); assert.equal(success.result.prepared, true); assert.equal(success.requests, 2);
  for (const patch of [{ engineVersion: 'different-approved-version' }, { engineBuildHash: 'a'.repeat(64) }, { productionVerified: false }]) {
    const h = await pair(patch); assert.equal(h.result.prepared, false); assert.deepEqual(h.result.photos, originals);
  }
});
test('second-face failure cannot claim success or choose a legacy pair', async () => {
  const h = await pair({}, true); assert.equal(h.result.prepared, false); assert.deepEqual(h.result.photos, originals); assert.equal(h.requests, 2); assert.match(h.result.warnings.join(' '), /retry/);
});
