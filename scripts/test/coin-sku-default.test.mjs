import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRapidTypescript } from './lib/load-rapid-typescript.mjs';
import { rapidMemoryIdb } from './lib/rapid-memory-idb.mjs';
const sku = loadRapidTypescript('src/lib/coinSku.ts');
const condition = loadRapidTypescript('src/lib/coinCondition.ts');
function inventory(rows) {
  return { from(table) { assert.equal(table, 'items'); let tenant, field, code, excluded; return {
    select() { return this; }, eq(key, value) { if (key === 'tenant_id') tenant = value; else { field = key; code = value; } return this; },
    order() { return this; }, neq(key, value) { assert.equal(key, 'id'); excluded = value; return this; }, contains(key, value) { assert.equal(key, 'attributes'); field = 'pack_code'; code = value.pack_code; return this; },
    async range(start, end) { return { data: rows.filter(row => row.tenant_id === tenant).slice(start, end + 1), error: null }; },
    async limit() { return { data: rows.filter(row => row.tenant_id === tenant && row.id !== excluded && row[field] === code), error: null }; },
  }; } };
}
test('NP sequence starts fresh, ignores legacy numeric references, and extends above 999', () => {
  assert.equal(sku.nextCoinSku(['5010', '1001', '0001']), 'NP001');
  assert.equal(sku.nextCoinSku(['NP001', 'NP003', 'np007']), 'NP008');
  assert.equal(sku.nextCoinSku(['NP999']), 'NP1000');
});
test('browser transactions reserve distinct references across tabs and preserve tenant boundaries', async () => {
  globalThis.indexedDB = rapidMemoryIdb().api;
  const client = inventory([{ tenant_id: 'a', sku: '5010' }, { tenant_id: 'a', pack_code: 'NP003' }, { tenant_id: 'b', sku: 'NP001' }]);
  const codes = await Promise.all(Array.from({ length: 8 }, () => sku.reserveCoinSku(client, 'a')));
  assert.deepEqual(codes.sort(), ['NP004','NP005','NP006','NP007','NP008','NP009','NP010','NP011']);
  assert.equal(await sku.reserveCoinSku(client, 'b'), 'NP002');
  assert.equal(await sku.reserveCoinSku(client, 'a'), 'NP012');
});
test('collision check rejects both existing SKU and packet alias, excludes the same row and other tenants', async () => {
  const client = inventory([{tenant_id:'a',id:'x',sku:'NP001'}, {tenant_id:'a',id:'y',pack_code:'NP002'}, {tenant_id:'b',id:'z',sku:'NP003'}]);
  await assert.rejects(sku.checkCoinReference(client, 'a','NP001'), /already belongs/);
  await assert.rejects(sku.checkCoinReference(client, 'a','NP002'), /already belongs/);
  await sku.checkCoinReference(client, 'a','NP001','x');
  await sku.checkCoinReference(client, 'a','NP003');
});
test('normal capture saves one authoritative reference in both shared fields', async () => {
  let inserted;
  const client = { from() { return { insert(row) { inserted = row; return this; }, select() { return this; }, async single() { return { data: { id: 'coin', sku: inserted.sku, attributes: inserted.attributes } }; } }; } };
  const persistence = loadRapidTypescript('src/lib/capturePersistence.ts', {
    '@/lib/coinSku': { checkCoinReference: async (_client, tenant, code) => assert.deepEqual([tenant, code], ['a','NP001']) },
    '@/lib/captureRequest': { assertCaptureScope: async () => {}, captureText: v => String(v ?? ''), captureRecord: v => v ?? {} },
    '@/lib/numistaCapture': { parseNumistaNumber: () => null }, '@/lib/sharedScanPhotos': {}, '@/lib/coinListingFacts': { prefillCoinListingFacts: v => v }
  });
  assert.equal(await persistence.persistCaptureItem({ client, tenantId:'a', nicheId:'coins' }, { title:'Test', attributes: { pack_code:'AI-GUESS' } }, 'coins', { pack_code:'NP001' }, 'normal'), 'coin');
  assert.equal(inserted.sku, 'NP001'); assert.equal(inserted.attributes.pack_code, 'NP001'); assert.equal(inserted.id, undefined);
});
test('only live category Ungraded condition is selected; never manufacture a condition ID', () => {
  const options = [{id:'3000',label:'Used'},{id:'12345',label:'Ungraded'},{id:'54321',label:'Graded'}];
  assert.deepEqual(condition.ungradedCoinCondition(options), options[1]);
  assert.equal(condition.ungradedCoinCondition(options.slice(0,1)), undefined);
  assert.equal(condition.ungradedCoinCondition([{id:'',label:'Ungraded'}]), undefined);
});
