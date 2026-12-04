import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRapidTypescript, rapidRecord } from './lib/load-rapid-typescript.mjs';

const codes = loadRapidTypescript('src/lib/coinPackCode.ts', { '@/lib/itemPhotos': { asRecord: rapidRecord } });

test('coin pack codes are short, label-safe and normalised', () => {
  assert.equal(codes.normaliseCoinPackCode(' c_024 / tray '), 'C-024-TRAY');
  assert.equal(codes.normaliseCoinPackCode('---'), '');
  assert.equal(codes.normaliseCoinPackCode('abcdefghijklmnop'), 'ABCDEFGHIJKL');
});

test('a saved custom code wins, with a stable compact fallback for a new coin', () => {
  assert.equal(codes.coinPackCode({ id: '874e70c9-cf21-4dd8-8e4f-43d9f8c2f32d', specialist_id: 'coins', attributes: { pack_code: ' tray 7 ' } }), 'TRAY-7');
  assert.equal(codes.coinPackCode({ id: '874e70c9-cf21-4dd8-8e4f-43d9f8c2f32d', specialist_id: 'coins', attributes: {} }), 'C-874E70C9');
  assert.equal(codes.coinPackCode({ id: '874e70c9-cf21-4dd8-8e4f-43d9f8c2f32d', specialist_id: 'coins', sku: 'pack_42', attributes: {} }), 'PACK-42');
  assert.equal(codes.coinPackCode({ id: '874e70c9', specialist_id: 'vinyl_records', attributes: { pack_code: 'R-1' } }), '');
});
