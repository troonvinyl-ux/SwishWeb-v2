import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadRapidTypescript } from './lib/load-rapid-typescript.mjs';
// These tests mock production HTTP and PNG decoding; they are NOT photographic acceptance tests.
const backend = 'https://iwgaqieyoahmcjfziwga.backend.onspace.ai', sourceHash = 'a'.repeat(64), cacheKey = 'c'.repeat(64), buildHash = 'b'.repeat(64);
function harness(failStage = '') {
  const calls = [], stages = [], root = `${backend}/storage/v1/object/public/item-images/tenant/studio/seller/coins/edge/${cacheKey}`, originalPath = `seller/tenant/${sourceHash}.png`;
  const module = loadRapidTypescript('src/lib/numisEdge.ts', {
    '@/lib/supabase': { BACKEND_URL: backend, callEdgeFunction: async (endpoint, body) => {
      assert.equal(endpoint, 'swish-edge-remove-background'); calls.push(body);
      if ((body.route === 'status' ? 'status' : 'process') === failStage) return { error: { displayMessage: 'HTTP 403: access denied' } };
      if (body.route === 'status') return { data: { enabled: true, built: true, versionId: 'approved-production', sourceRevision: 'approved-source', buildHashes: { 'approved-production': buildHash } } };
      return { data: { status: 'ready', runId: 'run-1', engineVersion: 'approved-production', engineBuildHash: buildHash, sourceHash, processingInputHash: sourceHash, inputMode: 'archived-original', cacheKey, originalPath,
        transparentUri: `${root}/transparent.png`, enhancedUri: `${root}/presentation.png`, maskUri: `${root}/mask.png`, variants: { transparentPng: `${root}/transparent.png`, whitePng: `${root}/presentation.png` }, quality: { method: 'pixelhoover', sourcePixelsOnly: true, checks: { sourceUnchanged: true, foregroundPresent: true, transparencyPresent: true, closeCrop: true } } } };
    } },
    '@/lib/numisEdgeOriginal': { archiveNumisEdgeOriginal: async () => { stages.push('archive'); return { blob: {}, sourceHash, originalPath }; } },
    '@/lib/numisEdgeInput': { numisEdgeProcessingCopy: async () => 'data:image/jpeg;base64,YQ==' },
    '@/lib/numisEdgePng': { verifyNumisEdgePng: async () => { stages.push('png'); } },
  });
  return { calls, stages, run: () => module.prepareNumisEdgePhoto({ client: {}, userId: 'seller', tenantId: 'tenant', original: 'https://saved.test/original.png', signal: new AbortController().signal, check: async () => {} }) };
}
test('each face uses status plus exactly one production call, then verifies its saved transparent PNG', async () => {
  const h = harness(), result = await h.run(); assert.equal(h.calls.length, 2); assert.deepEqual(h.stages, ['archive', 'png']);
  assert.deepEqual(Object.keys(h.calls[1]).sort(), ['imageDataUrl', 'nicheId', 'originalPath', 'tenantId']); assert.equal(result.originalUri, 'https://saved.test/original.png'); assert.equal(result.productionVerified, true);
});
test('access denial never triggers a local, legacy or experimental retry', async () => {
  for (const stage of ['status', 'process']) { const h = harness(stage); await assert.rejects(h.run(), /access denied.*Original retained/); assert.equal(h.calls.length, stage === 'status' ? 1 : 2); assert.equal(h.stages.includes('png'), false); }
});
test('frontend engine adapter contains no segmentation, settings override or administrative mutations', () => {
  const source = readFileSync('src/lib/numisEdge.ts', 'utf8');
  assert.doesNotMatch(source, /swish-edge-evolution|swish-coin-image-enhance|versionId:\s*|engine:\s*|\.from\(|getImageData|putImageData/);
  assert.match(source, /readNumisEdgeProduction/); assert.match(source, /verifyNumisEdgePng/);
});
