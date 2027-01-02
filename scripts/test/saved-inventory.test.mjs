import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const src=readFileSync(new URL('../../src/lib/savedInventory.ts',import.meta.url),'utf8');
const compiled=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const {projectSavedInventory,savedListingOptions}=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'));
const item=(id,extra={})=>({id,tenant_id:'tenant',specialist_id:'coins',quantity:1,status:'identified',...extra});
const listing=(id,item_id,extra={})=>({id,item_id,tenant_id:'tenant',marketplace_id:'ebay',status:'active',external_listing_id:'123456789',items:item(item_id),...extra});
const project=(items,listings)=>projectSavedInventory(items,listings,'tenant',['coins']);
test('one saved stock identity, unlisted and archived records, newest external observation and draft supersession',()=>{
 const items=[item('stock'),item('live'),item('sold',{status:'sold'}),item('archive',{status:'held'}),item('ended')];
 const rows=[listing('active','live'),listing('draft','live',{status:'draft',external_listing_id:null}),listing('old','ended',{updated_at:'2026-01-01'}),listing('end','ended',{status:'ended',ended_at:'2026-02-01',updated_at:'2026-02-01'})];
 const {entries,counts}=project(items,rows);
 assert.deepEqual(entries.map(x=>[x.id,x.tab]),[['stock','stock'],['live','live'],['sold','sold'],['archive','archived'],['ended','stock']]);
 assert.deepEqual(counts,{total:5,stock:2,draft:0,live:1,sold:1,archived:1});assert.equal(entries[1].listing.id,'active');
});
test('uncertain claims, invalid IDs, duplicate live IDs and orphaned marketplace references are review not relistable stock',()=>{
 const rows=[listing('claim','claim',{publish_claim_id:'claim'}),listing('invalid','invalid',{external_listing_id:'unknown'}),listing('active-a','conflict'),listing('active-b','conflict',{external_listing_id:'987654321'})];
 const result=project([item('claim'),item('invalid'),item('conflict'),item('reference',{attributes:{_ebay_item_id:'123456789'}})],rows);
 assert.equal(result.counts.draft,4);assert.equal(result.counts.stock,0);assert.equal(result.counts.live,0);
});
test('scope/duplicate errors fail closed and matching listing options use the same tenant and niche',()=>{
 assert.throws(()=>project([item('a'),item('a')],[]),/scope mismatch/);
 assert.throws(()=>project([item('a')],[listing('a','a',{tenant_id:'other'})]),/scope mismatch/);
 assert.throws(()=>project([item('a')],[listing('a','a',{items:item('a',{tenant_id:'other'})})]),/scope mismatch/);
 assert.throws(()=>project([item('a')],[listing('a','missing')]),/changed during loading/);
 const q=savedListingOptions('tenant',['coins']);assert.equal(q.allPages,true);assert.equal(q.filter.tenant_id,'tenant');assert.deepEqual(q.inFilter['items.tenant_id'],['tenant']);assert.equal(savedListingOptions(null,['coins']).enabled,false);
});
test('large saved inventories are classified without conflating duplicate listing rows with coins',()=>{
 const items=Array.from({length:583},(_,i)=>item('coin-'+i));
 const listings=Array.from({length:521},(_,i)=>listing('listing-'+i,'coin-'+i,{external_listing_id:String(123456789+i)}));
 const result=project(items,listings);assert.equal(result.counts.total,583);assert.equal(result.counts.live,521);assert.equal(result.counts.stock,62);
});
