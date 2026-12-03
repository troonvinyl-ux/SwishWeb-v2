import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { loadRapidTypescript } from './lib/load-rapid-typescript.mjs';

test('web accepts the shared optimiser response without creating another capture or draft', async () => {
  const quality = loadRapidTypescript('src/lib/listingQuality.ts', {});
  const parsed = quality.readListingQuality({
    buyerAppeal: 'Collector interest is supported by recorded date: 1874.', conditionSummary: 'Light foxing visible.',
    estimates: { quick_sale: { amount: 8.95, confidence: 'medium', evidence: ['Method: sold data'] }, market: { amount: 14.95, confidence: 'medium', evidence: ['3 relevant completed-sale evidence records'] }, patient_retail: { amount: 19.95, confidence: 'medium', evidence: [] } },
    delivery: { mode: 'saved_ebay_business_policy', requiresSellerPolicy: true }, storeCategory: { nicheId: 'antiques', status: 'verified_on_publish' }, validation: { passed: true, warnings: [] },
  });
  assert.equal(parsed?.estimates.quick_sale.amount, 8.95);
  assert.equal(parsed?.estimates.market.amount, 14.95);
  assert.equal(parsed?.estimates.patient_retail.amount, 19.95);
  assert.equal(parsed?.storeCategory.status, 'verified_on_publish');
  const flow = await readFile('src/lib/quickCaptureFlow.ts', 'utf8');
  assert.match(flow, /readListingQuality\(generated\.quality\)/);
  assert.match(flow, /swish_create_listing_draft/);
  assert.doesNotMatch(flow, /route:\s*['"]publish/);
});
