import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { loadRapidTypescript } from './lib/load-rapid-typescript.mjs';
globalThis.crypto ||= webcrypto;
const archive = loadRapidTypescript('src/lib/numisEdgeOriginal.ts');
const bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]); // synthetic byte-archive fixture, not a coin photograph
const blob = new Blob([bytes], { type: 'image/png' });
function client(error = null, saved = blob) {
  const uploads = [];
  return { uploads, storage: { from: bucket => {
    assert.equal(bucket, 'swish-edge-originals');
    return { upload: async (...args) => { uploads.push(args); return { error }; }, download: async () => ({ data: saved, error: null }) };
  } } };
}
test('private original archive is content-addressed, immutable and byte-verified even after duplicate response', async () => {
  const fetch = globalThis.fetch; globalThis.fetch = async () => ({ ok: true, blob: async () => blob });
  try {
    for (const failure of [null, { message: 'Already exists' }]) {
      const sb = client(failure), result = await archive.archiveNumisEdgeOriginal(sb, { userId: 'seller', tenantId: 'tenant' }, 'https://saved.test/original.png', new AbortController().signal, async () => {});
      assert.equal(result.sourceHash, await archive.numisEdgeDigest(blob)); assert.equal(result.originalPath, `seller/tenant/${result.sourceHash}.png`); assert.equal(sb.uploads[0][2].upsert, false);
      assert.deepEqual(new Uint8Array(await sb.uploads[0][1].arrayBuffer()), bytes);
    }
  } finally { globalThis.fetch = fetch; }
});
test('mismatched archived bytes or a changed scope cannot claim successful original preservation', async () => {
  const fetch = globalThis.fetch; globalThis.fetch = async () => ({ ok: true, blob: async () => blob });
  try {
    await assert.rejects(archive.archiveNumisEdgeOriginal(client(null, new Blob(['changed'])), { userId: 'seller', tenantId: 'tenant' }, 'https://saved.test/original.png', new AbortController().signal, async () => {}), /readback differs/);
    const sb = client(); await assert.rejects(archive.archiveNumisEdgeOriginal(sb, { userId: 'seller', tenantId: 'tenant' }, 'https://saved.test/original.png', new AbortController().signal, async () => { throw Error('scope changed'); }), /scope changed/); assert.equal(sb.uploads.length, 0);
  } finally { globalThis.fetch = fetch; }
});
