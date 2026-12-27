import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRapidTypescript } from './lib/load-rapid-typescript.mjs';
const pack = loadRapidTypescript('src/lib/rapidPackCode.ts');
test('stock references are strings and check both existing SKU and pack code',async()=>{
 assert.equal(pack.nextRapidPackCode(['0001','0002']),'0003');
 assert.equal(pack.isRapidPackCode('0042'),true); assert.equal(pack.isRapidPackCode(42),false);
 const rows=[{id:'a',sku:'0001',pack_code:'0042'},{id:'b',sku:'sku',pack_code:'0003'}];
 const client={from(table){assert.equal(table,'items'); let field,code; return {
  select(){return this;},eq(key,value){if(key==='tenant_id')assert.equal(value,'tenant'); else {field=key;code=value;}return this;},order(){return this;},range(){return Promise.resolve({data:rows,error:null});},
  neq(){return this;},contains(key,value){assert.equal(key,'attributes');field='pack_code';code=value.pack_code;return this;},limit(){return Promise.resolve({data:rows.filter(r=>r[field]===code),error:null});}
 };}};
 assert.deepEqual(await pack.inventoryPackCodes(client,'tenant'),['0001','0042','0003']);
 await assert.rejects(pack.checkRapidPackCode(client,'tenant','0042','new'),/already belongs/);
 await pack.checkRapidPackCode(client,'tenant','0002','new');
});
test('existing item insert stores the same code in SKU and pack_code, not ID',async()=>{
 let inserted;
 const client={from(){return {select(){return this;},eq(){return this;},maybeSingle:async()=>({data:null,error:null}),insert(row){inserted=row;return this;},single:async()=>({data:{id:'uuid',sku:'0042',attributes:{pack_code:'0042'}},error:null})};}};
 const lib=loadRapidTypescript('src/lib/capturePersistence.ts', {'@/lib/captureRequest':{assertCaptureScope:async()=>{},captureText:v=>String(v??''),captureRecord:v=>v??{}},'@/lib/rapidPackCode':{...pack,checkRapidPackCode:async(_client,tenant,code,id)=>assert.deepEqual([tenant,code,id],['tenant','0042','uuid'])},'@/lib/numistaCapture':{parseNumistaNumber:()=>null},'@/lib/sharedScanPhotos':{},'@/lib/coinListingFacts':{prefillCoinListingFacts:v=>v}});
 await lib.persistCaptureItem({client,tenantId:'tenant',nicheId:'coins'},{title:'Test'},'coins',{pack_code:'0042'},'mode','uuid');
 assert.equal(inserted.id,'uuid');assert.equal(inserted.sku,'0042');assert.equal(inserted.attributes.pack_code,'0042');
});
