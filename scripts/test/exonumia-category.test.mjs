import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRapidTypescript } from './lib/load-rapid-typescript.mjs';
const policy = loadRapidTypescript('src/lib/coinCategoryPolicy.ts');
const context = loadRapidTypescript('src/lib/coinCategoryContext.ts');
const lookup = loadRapidTypescript('src/lib/categoryLookup.ts');
const guard = loadRapidTypescript('src/lib/listingCoinCategory.ts');
const nav = loadRapidTypescript('src/lib/coinCategoryNavigation.ts');
const condition = loadRapidTypescript('src/lib/coinCondition.ts');
// Published eBay UK category structure, May 2022. Fixtures, not runtime leaf proof.
const european = { id: '58535', name: 'European', categoryPath: 'Coins > Tokens > European', isLeaf: true };
const british = { id: '3455', name: '18th Century', categoryPath: 'Coins > Tokens > British > 18th Century', isLeaf: true };
const medal = { id: '72379', name: 'European', categoryPath: 'Coins > Historical Medals/Medallions > European', isLeaf: true };
const coin = { id: '4738', name: 'Greek', categoryPath: 'Coins > Coins > Ancient > Greek', isLeaf: true };
const draft = { nicheId: 'coins', specialistId: 'coins', title: 'Medieval French reckoning jetton', attributes: { object_type: 'coin', country: 'France' } };
test('jettons, trade tokens, medals and exonumia use object-specific branches', () => {
  for (const title of ['French jetton', 'Nuremberg jeton', 'Reckoning counter', 'Conder halfpenny token', 'Tramway transport token']) assert.equal(policy.numismaticKind({}, '', title), 'token');
  assert.equal(policy.numismaticKind({}, '', 'Historical medallion'), 'medal');
  assert.equal(policy.numismaticKind({}, '', 'Exonumia'), 'exonumia');
  assert.equal(policy.isNumismaticCategory(european, 'token'), true);
  assert.equal(policy.isNumismaticCategory(medal, 'medal'), true);
  assert.equal(policy.isNumismaticCategory(coin, 'token'), false);
  assert.equal(policy.isNumismaticCategory(medal, 'token'), false);
  assert.equal(policy.isNumismaticCategory({ ...european, categoryPath: 'Collectables > Gaming Tokens' }, 'token'), false);
});
test('alias search finds a real token branch when title produces an irrelevant circulating coin', async () => {
  const queries = [];
  const result = await lookup.lookupListingCategory('tenant', draft.title, async (_ep, body) => {
    queries.push(body.query);
    return { data: { success: true, suggestions: /tokens jettons/.test(body.query) ? [european] : [coin] }, error: null };
  }, draft);
  assert.equal(result.id, european.id);
  assert.ok(queries.some(value => /tokens jettons/.test(value)));
});
test('existing manual browser permits token branch and correctly checks dated British leaf', () => {
  const scope = context.coinCategoryContext('1793 British Conder token', { country: 'Britain', year: 1793 });
  assert.notEqual(nav.coinNavigationPriority({ id: '58534', name: 'Tokens', categoryPath: 'Coins > Tokens', isLeaf: false }, scope, 'token'), null);
  assert.equal(context.coinCategoryMismatch(british, scope), null);
  assert.match(context.coinCategoryMismatch({ ...british, name: '19th Century', categoryPath: 'Coins > Tokens > British > 19th Century' }, scope), /century/);
});
test('accepted token category survives the saved-draft publication guard; wrong category does not', () => {
  const item = { specialist_id: 'coins', attributes: { ebay_category_id: european.id, ebay_category_name: european.name, ebay_category_path: european.categoryPath, object_type: 'coin', country: 'France' } };
  assert.equal(guard.coinListingCategoryIssue({ title: draft.title, category_id: european.id, category: european.name }, item), null);
  assert.ok(guard.coinListingCategoryIssue({ title: draft.title, category_id: coin.id, category: coin.name, category_path: coin.categoryPath }, item));
});
test('Ungraded is taken only from the actual supported condition options', () => {
  assert.equal(condition.ungradedCoinCondition([]), undefined);
  assert.equal(condition.ungradedCoinCondition([{ id: '3000', label: 'Used' }]), undefined);
  assert.deepEqual(condition.ungradedCoinCondition([{ id: '999999', label: 'Ungraded' }]), { id: '999999', label: 'Ungraded' });
});
