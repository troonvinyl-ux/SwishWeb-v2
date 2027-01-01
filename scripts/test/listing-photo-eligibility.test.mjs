import test from 'node:test';
import assert from 'node:assert/strict';
import { numisEdgeFace } from './lib/numis-edge-fixtures.mjs';
let module;
if(Number(process.versions.node.split('.')[0])>=24){
 const {registerHooks}=await import('node:module');
 const root=new URL('../../src/',import.meta.url);
 registerHooks({resolve(specifier,context,next){return next(specifier.startsWith('@/')?new URL(specifier.slice(2)+'.ts',root).href:specifier,context);}});
 module=await import('../../src/lib/listingPhotoCompatibility.ts');
}else{
 const {loadRapidTypescript}=await import('./lib/load-rapid-typescript.mjs');
 module=loadRapidTypescript('src/lib/listingPhotoCompatibility.ts');
}
const {readNumisEdgeListingPhotoRejections,checkNumisEdgeListingPhotos}=module;
const base='https://fixture.invalid/storage/v1/object/public/item-images/',original=base+'coin/front.jpg',root=base+'tenant/studio/user/coins/precision/'+'e'.repeat(64)+'/';
const automatic=numisEdgeFace(original,'obverse',{status:'review'});
const manual={originalUri:original,status:'ready',approved:true,manualVerified:true,engineEndpoint:'swish-edge-remove-background',cacheKey:'e'.repeat(64),sourceHash:'a'.repeat(64),correctionId:'correction',transparentUri:root+'transparent.png',enhancedUri:root+'presentation.png',variants:{transparentPng:root+'transparent.png',whitePng:root+'presentation.png'},quality:{method:'manual-outline',sourcePixelsOnly:true,presentationVersion:'precision-presentation-v1',checks:{sourceUnchanged:true,foregroundPresent:true,transparencyPresent:true,closeCrop:true}}};
const item={id:'coin',tenant_id:'tenant',specialist_id:'coins',updated_at:'2026-12-31T12:00:00Z',media:[original],attributes:{_smart_studio_images:{automatic,manual}}};
const choices=[manual.enhancedUri,automatic.transparentUri,manual.transparentUri,automatic.enhancedUri];
test('manual and automatic white/transparent choices are checked together without rewriting selection',async()=>{
 const before=JSON.stringify(item),calls=[];
 const client={rpc:async(name,body)=>{calls.push({name,body});return {error:null,data:{item_id:'coin',updated_at:item.updated_at,rejected:[]}};}};
 assert.deepEqual(await readNumisEdgeListingPhotoRejections(client,item,'tenant','coins',choices),[]);
 await checkNumisEdgeListingPhotos(client,item,'tenant','coins',choices);
 assert.equal(calls.length,2);assert.deepEqual(calls[0],{name:'swish_listing_photo_eligibility',body:{p_tenant_id:'tenant',p_item_id:'coin',p_uris:choices}});
 assert.equal(JSON.stringify(item),before);
});
test('rejected or stale proof never silently approves and preserves exact draft choices',async()=>{
 const before=[...choices];
 await assert.rejects(()=>checkNumisEdgeListingPhotos({rpc:async()=>({error:null,data:{item_id:'coin',updated_at:item.updated_at,rejected:[choices[2]]}})},item,'tenant','coins',choices),/photo 3.*selection is unchanged/);
 await assert.rejects(()=>checkNumisEdgeListingPhotos({rpc:async()=>({error:null,data:{item_id:'other',updated_at:item.updated_at,rejected:[]}})},item,'tenant','coins',choices),/invalid photo validation/);
 assert.deepEqual(choices,before);
});
test('legacy backend still fails closed and wrong tenant cannot query it',async()=>{
 const calls=[],client={rpc:async(name)=>{calls.push(name);return name==='swish_listing_photo_eligibility'?{error:{code:'PGRST202'}}:{data:false,error:null};}};
 await assert.rejects(()=>checkNumisEdgeListingPhotos(client,item,'other','coins',choices),/different workspace/);assert.equal(calls.length,0);
 await assert.rejects(()=>checkNumisEdgeListingPhotos(client,item,'tenant','coins',choices),/could not verify/);
 assert.deepEqual(calls,['swish_listing_photo_eligibility',...choices.map(()=> 'swish_listing_photo_allowed')]);
});
