import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('rapid stock reservation frontend builds against the canonical SWISH backend', () => {
 const env = Object.fromEntries(readFileSync('.env','utf8').split(/\r?\n/).filter(l => l.startsWith('VITE_SUPABASE_')).map(l => [l.slice(0,l.indexOf('=')), l.slice(l.indexOf('=')+1).trim().replace(/^["']|["']$/g,'')]));
 const config = JSON.parse(readFileSync('config/swish-source.json','utf8'));
 const ref = new URL(config.backendUrl).hostname.split('.')[0];
 assert.equal(env.VITE_SUPABASE_URL,config.backendUrl);
 const claims = JSON.parse(Buffer.from(env.VITE_SUPABASE_ANON_KEY.split('.')[1],'base64url'));
 assert.equal(claims.ref,ref);
 assert.equal(claims.role,'anon');
 assert.ok(claims.exp * 1000 > Date.now());
});
