import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRapidTypescript } from './lib/load-rapid-typescript.mjs';
const contract = loadRapidTypescript('src/lib/numisEdgeContract.ts');
export const backend = 'https://iwgaqieyoahmcjfziwga.backend.onspace.ai';
export const scope = { userId: 'seller', tenantId: 'tenant' }, sourceHash = 'a'.repeat(64), originalPath = `seller/tenant/${sourceHash}.png`;
export const production = { versionId: 'approved-next', buildHash: 'b'.repeat(64), sourceRevision: 'server-owned-revision' };
export function response(patch = {}) {
  const key = 'c'.repeat(64), root = `${backend}/storage/v1/object/public/item-images/tenant/studio/seller/coins/edge/${key}`;
  return { status: 'ready', runId: 'run', engineVersion: production.versionId, engineBuildHash: production.buildHash, sourceHash, processingInputHash: sourceHash, inputMode: 'archived-original', originalPath, cacheKey: key,
    transparentUri: `${root}/transparent.png`, enhancedUri: `${root}/presentation.png`, maskUri: `${root}/mask.png`, variants: { transparentPng: `${root}/transparent.png`, whitePng: `${root}/presentation.png` },
    quality: { method: 'pixelhoover', sourcePixelsOnly: true, checks: { sourceUnchanged: true, foregroundPresent: true, transparencyPresent: true, closeCrop: true } }, ...patch };
}
const validate = value => contract.validateNumisEdgeResult(value, backend, scope, production, sourceHash, originalPath);
test('production proof comes from the server; no frontend engine revision is pinned', () => {
  for (const versionId of ['approved-next', 'approved-learning-lab-improvement']) {
    assert.equal(contract.readNumisEdgeProduction({ enabled: true, built: true, versionId, sourceRevision: 'new-approved-source', buildHashes: { [versionId]: production.buildHash } }).versionId, versionId);
  }
  for (const patch of [{ enabled: false }, { built: false }, { buildHashes: {} }]) assert.throws(() => contract.readNumisEdgeProduction({ enabled: true, built: true, versionId: production.versionId, sourceRevision: 'source', buildHashes: { [production.versionId]: production.buildHash }, ...patch }), /Original retained/);
});
test('ready original-pixel results retain transparent and white variants with run provenance', () => {
  const result = validate(response());
  assert.equal(result.engineEndpoint, 'swish-edge-remove-background'); assert.equal(result.productionVerified, true); assert.equal(contract.usableNumisEdge(result), true);
});
test('technically verified review result is available for explicit seller selection', () => {
  const result = validate(response({status:'review',approved:false,warnings:['Inspect rim']}));
  assert.equal(contract.usableNumisEdge(result),true);
  assert.equal(result.approved,false);
  assert.deepEqual(result.warnings,['Inspect rim']);
});
test('stale builds, altered source, unverified alpha and unrelated storage never replace originals', () => {
  for (const patch of [{ status: 'fallback' }, { engineVersion: 'stale' }, { engineBuildHash: 'd'.repeat(64) }, { sourceHash: 'd'.repeat(64) }, { processingInputHash: 'd'.repeat(64) }, { transparentUri: 'https://other.test/transparent.png' }, { originalPath: 'someone/else.png' }, { quality: { method: 'backgrounderase', sourcePixelsOnly: false } }]) assert.throws(() => validate(response(patch)), /Original retained/);
  const changed = response(); changed.variants.transparentPng = `${changed.transparentUri}?token=wrong`; assert.throws(() => validate(changed), /Original retained/);
});

