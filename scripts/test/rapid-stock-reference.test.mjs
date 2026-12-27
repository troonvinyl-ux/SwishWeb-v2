import test from 'node:test';
import assert from 'node:assert/strict';
import {File} from 'node:buffer';
import {loadRapidTypescript,rapidFixture} from './lib/load-rapid-typescript.mjs';
const refs=loadRapidTypescript('src/lib/rapidStockReference.ts');
test('packet reference is text, not a number, and capture roles cannot confuse packet with precision',()=>{
 for(const code of ['0001','0041','0000','9999'])assert.equal(refs.isRapidStockReference(code),true);
 for(const code of [41,'41','00001','A041',' 0041','0041 '])assert.equal(refs.isRapidStockReference(code),false);
 assert.deepEqual([0,1,2,3].map(i=>refs.rapidCaptureSlot(i,'envelope')),['obverse','reverse','envelope','precision']);
 assert.equal(refs.isPrivateRapidSlot('envelope'),true);
 assert.equal(refs.isPrivateRapidSlot('precision'),true);
 assert.equal(refs.orderStockReference({items:{sku:'0041'}}),'0041');
});
test('packet and precision originals use private storage; only faces receive public URLs',async()=>{
 const job=rapidFixture(1,{stockReference:'0041',photos:['obverse','reverse','envelope','precision'].map(slotId=>({slotId,role:refs.isPrivateRapidSlot(slotId)?'evidence':'coin'}))});
 const uploads=[],publicPaths=[];
 const client={storage:{from(bucket){return {upload:async(path)=>{uploads.push({bucket,path});return {error:null};},getPublicUrl(path){assert.equal(bucket,'item-images');publicPaths.push(path);return {data:{publicUrl:'https://fixture.invalid/'+path}};}};}}};
 const originals=job.photos.map(photo=>({...photo,file:new File([photo.slotId],photo.slotId+'.jpg',{type:'image/jpeg'})}));
 const lib=loadRapidTypescript('src/lib/rapidCoinPhotos.ts',{'@/lib/rapidStockReference':refs,'@/lib/captureRequest':{assertCaptureScope:async()=>{}},'@/lib/rapidCoinDatabase':{}});
 let checkpoint;
 const urls=await lib.uploadRapidOriginals({client,tenantId:'tenant'},job,originals,async(photos,privatePhotos)=>{checkpoint={photos,privatePhotos};});
 assert.deepEqual(Object.keys(urls),['obverse','reverse']);
 assert.deepEqual(Object.keys(checkpoint.privatePhotos),['envelope','precision']);
 assert.equal(uploads.filter(row=>row.bucket==='swish-coin-private-evidence').length,2);assert.equal(publicPaths.length,2);
});
