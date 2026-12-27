import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRapidTypescript } from './lib/load-rapid-typescript.mjs';
import { studioFace } from './lib/coin-studio-fixtures.mjs';
const photos = loadRapidTypescript('src/lib/itemPhotos.ts');
const originals = ['https://example.test/o.jpg', 'https://example.test/r.jpg'];
function harness({ failed = false } = {}) {
  let requests = 0;
  const faces = originals.map((uri, i) => studioFace(uri, i ? 'reverse' : 'obverse', {
    engineEndpoint: 'swish-edge-remove-background', productionVerified: true, engineVersion: 'fixture-production', engineBuildHash: 'd'.repeat(64), cacheKey: 'e'.repeat(64), runId: 'fixture-run',
    transparentUri: `https://example.test/studio/${i ? 'reverse' : 'obverse'}-transparent.png`,
    quality: { method: 'pixelhoover', sourcePixelsOnly: true, checks: { sourceUnchanged: true, foregroundPresent: true, transparencyPresent: true, closeCrop: true } },
  }));
  let stored = { id: 'coin', tenant_id: 'tenant', specialist_id: 'coins', media: originals, attributes: { _smart_studio_images: {} } };
  const pair = loadRapidTypescript('src/lib/coinStudioPair.ts', {
    '@/lib/itemPhotos': photos,
    '@/lib/itemStudio': { prepareItemStudioPhoto: async ({ original, force }) => {
      requests++; assert.equal(force, true);
      if (failed && original === originals[1]) throw new Error('Unavailable');
      const face = faces[originals.indexOf(original)];
      stored = { ...stored, attributes: { _smart_studio_images: { ...stored.attributes._smart_studio_images, [face.side]: face } } };
      return stored;
    } },
  });
  return { run: () => pair.prepareCoinStudioPair({ userId: 'seller', tenantId: 'tenant', itemId: 'coin', originals, signal: new AbortController().signal }), requests: () => requests };
}
test('web crops each face through the same saved-photo worker used by the APK', async () => {
  const h = harness(), result = await h.run();
  assert.equal(result.prepared, true); assert.equal(h.requests(), 2);
  assert.deepEqual(result.photos, ['https://example.test/studio/obverse-transparent.png', 'https://example.test/studio/reverse-transparent.png']);
});
test('a failed second face leaves the draft on originals rather than claiming a paired success', async () => {
  const h = harness({ failed: true }), result = await h.run();
  assert.equal(result.prepared, false); assert.deepEqual(result.photos, originals); assert.equal(h.requests(), 2);
});
