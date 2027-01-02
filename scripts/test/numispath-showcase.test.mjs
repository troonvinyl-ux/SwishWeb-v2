import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
test('saved coin editor and listing details expose owner showcase',()=>{
 const editor=read('src/pages/ListingEditor.tsx'),details=read('src/pages/ListingDetails.tsx'),component=read('src/components/features/NumisPathShowcase.tsx');
 assert.match(editor,/!rapid && nicheId === 'coins'.*<NumisPathShowcase/);
 assert.match(details,/<NumisPathShowcase/);
 assert.match(component,/if \(!user \|\| !isPlatformOwner\) return null/);
 assert.match(component,/draft|saved listing/);
 assert.match(component,/numispath_showcase_get/);
 assert.match(component,/numispath_showcase_set/);
 assert.match(component,/functions.invoke\('swish-commerce'/);
 assert.match(component,/Display only does not end an existing eBay listing/);
 assert.doesNotMatch(component,/swish-ebay-|\.from\(/);
});


test('shop photo selector independently persists chosen coin faces',()=>{
 const c=read('src/components/features/NumisPathShowcase.tsx');
 assert.match(c,/Use cut-outs on both faces/);
 assert.match(c,/photoChoices/);
 assert.match(c,/rpc\(next,state.data\?\.photoChoices\?photos:undefined\)/);
 assert.match(c,/only for NumisPath, not eBay/);
});
