import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadRapidTypescript } from './lib/load-rapid-typescript.mjs';
import { numisEdgeFace } from './lib/numis-edge-fixtures.mjs';
const { checkNumisEdgeListingPhotos, readNumisEdgeListingPhotoRejections, originalListingPhotoRecovery } = loadRapidTypescript('src/lib/listingPhotoCompatibility.ts');
const originals = ['https://example.test/front.jpg', 'https://example.test/back.jpg'];
const faces = originals.map((url, index) => numisEdgeFace(url, index ? 'reverse' : 'obverse'));
const item = { id: 'coin', tenant_id: 'tenant', specialist_id: 'coins', media: originals, attributes: { _smart_studio_images: { front: faces[0], back: faces[1] } } };
const selected = [faces[1].enhancedUri, faces[0].transparentUri];
function client(allowed) {
  const calls = [];
  return { calls, rpc: async (name, body) => { calls.push({ name, body }); if(name==='swish_listing_photo_eligibility')return {data:null,error:{code:'PGRST202'}}; return allowed(body.p_uri); } };
}
test('legacy shared SQL rejects both verified NumisEdge variants and names selected photo positions before editor save', async () => {
  const c = client(() => ({ data: false, error: null }));
  assert.deepEqual(await readNumisEdgeListingPhotoRejections(c, item, 'tenant', 'coins', selected), selected);
  await assert.rejects(() => checkNumisEdgeListingPhotos(c, item, 'tenant', 'coins', selected), /photo[s] 1, 2.*Your selection is unchanged.*No eBay submission/);
  for (const call of c.calls.filter(call=>call.name==='swish_listing_photo_allowed')) {
    assert.equal(call.name, 'swish_listing_photo_allowed');
    assert.deepEqual(call.body.p_media, originals);
    assert.equal(call.body.p_attributes, item.attributes);
    assert.equal(call.body.p_tenant_id, 'tenant');
    assert.equal(call.body.p_niche_id, 'coins');
  }
});
test('explicit recovery maps selected original faces in order, deduplicates, and never mutates the inventory metadata', async () => {
  const before = JSON.stringify(item);
  const recovered = originalListingPhotoRecovery(item, [...selected, originals[0]]);
  assert.deepEqual(recovered, [originals[1], originals[0]]);
  const c = client(() => assert.fail('No derivative RPC needed for originals'));
  await checkNumisEdgeListingPhotos(c, item, 'tenant', 'coins', recovered);
  assert.deepEqual(c.calls, []);
  assert.equal(JSON.stringify(item), before);
  assert.equal(originalListingPhotoRecovery(item, []), null);
  assert.equal(originalListingPhotoRecovery(item, originals), null);
});
test('when the shared predicate supports prepared images no replacement is forced', async () => {
  const c = client(() => ({ data: true, error: null }));
  assert.deepEqual(await readNumisEdgeListingPhotoRejections(c, item, 'tenant', 'coins', selected), []);
  await checkNumisEdgeListingPhotos(c, item, 'tenant', 'coins', selected);
  assert.deepEqual(selected, [faces[1].enhancedUri, faces[0].transparentUri]);
});
test('unknown, mask-only and unverified or unrelated metadata cannot be promoted or recovered', () => {
  const unknown = 'https://example.test/unrelated.png';
  assert.equal(originalListingPhotoRecovery(item, [unknown, faces[0].maskUri]), null);
  const forged = { ...item, attributes: { _smart_studio_images: { front: { ...faces[0], productionVerified: false } } } };
  assert.equal(originalListingPhotoRecovery(forged, [faces[0].transparentUri]), null);
  assert.equal(originalListingPhotoRecovery({ ...item, media: [originals[1]] }, [faces[0].transparentUri]), null);
});
test('wrong workspace or missing guard fails closed; the original save/publish guards remain in place', async () => {
  const c = client(() => ({ data: null, error: { message: 'unavailable' } }));
  await assert.rejects(() => checkNumisEdgeListingPhotos(c, item, 'other', 'coins', selected), /different workspace/);
  assert.equal(c.calls.length, 0);
  await assert.rejects(() => checkNumisEdgeListingPhotos(c, item, 'tenant', 'coins', selected), /could not verify.*No eBay submission/);
  const save = readFileSync('src/lib/listingEditorSave.ts', 'utf8'), actions = readFileSync('src/hooks/useListingEditorActions.ts', 'utf8');
  assert.ok(save.indexOf('await checkNumisEdgeListingPhotos') < save.indexOf("client.rpc('swish_save_listing_editor'"));
  assert.ok(actions.indexOf('await checkNumisEdgeListingPhotos') < actions.indexOf("route: 'publish'"));
  const page = readFileSync('src/pages/ListingEditor.tsx', 'utf8');
  assert.match(page, /actions.canPublish && !coinStudio.busy/);
  assert.match(page, /draft.setPhotos\(originalRecovery\); open\('photos'\)/);
});

test('actual shared editor save aborts before the atomic mutation when the SQL predicate rejects a NumisEdge selection', async () => {
  const c = client(() => ({ data: false, error: null }));
  const { saveSharedListingEditor } = loadRapidTypescript('src/lib/listingEditorSave.ts', {
    '@/constants/music': loadRapidTypescript('src/constants/music.ts'),
    '@/lib/moduleScope': { activateModuleScope: async () => {} },
    '@/lib/listingSubmission': { listingNicheId: () => 'coins' },
  });
  await assert.rejects(() => saveSharedListingEditor({ client: c, userId: 'user', tenantId: 'tenant', item, form: { id: 'draft', item_id: 'coin', tenant_id: 'tenant', title: 'Coin', price: 10, status: 'draft' }, photos: selected, uploads: [] }), /shared listing validator could not verify/);
  assert.deepEqual(c.calls.map(call => call.name), ['swish_listing_photo_eligibility','swish_listing_photo_allowed', 'swish_listing_photo_allowed']);
});


test('review PNGs remain selectable, selected exact variants persist, and private evidence stays out', async () => {
  const { availableItemPhotos } = loadRapidTypescript('src/lib/itemPhotos.ts');
  const envelope = 'https://example.test/packet.jpg';
  const review = { ...faces[0], status:'review', approved:false, warnings:['Inspect rim'] };
  const stock = { ...item, media:[...originals,envelope], attributes:{ ...item.attributes, _rapid_photo_roles:[{role:'evidence',original:envelope}], _smart_studio_images:{front:review,back:faces[1]} } };
  assert.ok(availableItemPhotos(stock).includes(review.transparentUri));
  assert.ok(availableItemPhotos(stock).includes(review.enhancedUri));
  assert.ok(!availableItemPhotos(stock).includes(envelope));
  assert.ok(!availableItemPhotos(stock).includes(review.maskUri));
  await checkNumisEdgeListingPhotos(client(()=>({data:true,error:null})), stock,'tenant','coins',selected);
  const savedItem={...stock,attributes:{...stock.attributes,ebay_listing_media:selected}};
  const effects=[],states=[];
  const module=loadRapidTypescript('src/hooks/useListingEditorDraft.ts',{
    react:{useState:value=>[value,next=>states.push(next)],useRef:value=>({current:value}),useEffect:effect=>effects.push(effect)},
    '@/hooks/useSupabaseQuery':{useTableRow:table=>({data:table==='items'?savedItem:{id:'draft',item_id:'coin',tenant_id:'tenant'}})},
    '@/lib/listingEditorData':{hydrateListingEditor:row=>row},
  });
  module.useListingEditorDraft('draft','tenant');effects.forEach(effect=>effect());
  assert.deepEqual(states.find(Array.isArray),selected);
  assert.deepEqual(savedItem.media,[...originals,envelope]);
});

test('new read-only eligibility checks the actual saved item in one call, not cached metadata',async()=>{
 const calls=[],c={rpc:async(name,body)=>{calls.push({name,body});return {error:null,data:{item_id:item.id,updated_at:null,rejected:[]}};}};
 await checkNumisEdgeListingPhotos(c,item,'tenant','coins',selected);
 assert.deepEqual(calls,[{name:'swish_listing_photo_eligibility',body:{p_tenant_id:'tenant',p_item_id:'coin',p_uris:selected}}]);
});
test('wrong saved revision or unauthorized eligibility cannot silently fall back',async()=>{
 const updated={...item,updated_at:'2026-12-31T12:00:00Z'};
 await assert.rejects(()=>checkNumisEdgeListingPhotos({rpc:async()=>({error:null,data:{item_id:item.id,updated_at:'2026-12-31T12:01:00Z',rejected:[]}})},updated,'tenant','coins',selected),/Saved photos changed/);
 const calls=[],c={rpc:async(name)=>{calls.push(name);return {error:{code:'42501'},data:null};}};
 await assert.rejects(()=>checkNumisEdgeListingPhotos(c,item,'tenant','coins',selected),/could not verify/);
 assert.deepEqual(calls,['swish_listing_photo_eligibility']);
});
test('cached rejection is advisory for selection, save and publish still recheck',()=>{
 const view=readFileSync('src/components/features/ListingEditorPhotos.tsx','utf8'),page=readFileSync('src/pages/ListingEditor.tsx','utf8');
 assert.doesNotMatch(view,/rejectedPhotos\.includes\(url\)\|\|current.length/);
 assert.doesNotMatch(view,/disabled=\{disabled \|\| \(rejectedPhotos.includes/);
 assert.match(page,/Retry photo validation/);
});
