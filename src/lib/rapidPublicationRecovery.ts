import type { SupabaseClient } from '@supabase/supabase-js';
import { rapidJobs, changeRapidJob } from '@/lib/rapidCoinDatabase';
import { readAcceptedPublication } from '@/lib/acceptedPublication';
import { verifyModuleScope } from '@/lib/moduleScope';
import { asRecord } from '@/lib/itemPhotos';
interface RapidRetryInput { client: SupabaseClient; userId: string; tenantId: string; listingId: string; nicheId: string; }
export interface RapidRetryResult { blocked: boolean; released: boolean; message: string; }
const QUIET_PERIOD = 180_000;
const recorded = (row: Record<string, unknown>) => Boolean(row.external_listing_id || row.publish_claim_id || row.published_at || row.ended_at || ['active', 'live', 'published', 'sold', 'ended'].includes(String(row.status).toLowerCase()));
/** Record a structured rejection, NOT a timeout, unknown HTTP outcome or accepted publication. */
export async function noteRapidPublishRejection(userId: string, tenantId: string, listingId: string, error: string): Promise<void> {
  const scope = `${userId}:${tenantId}`, job = (await rapidJobs(scope)).find(row => row.checkpoint.listingId === listingId);
  if (!job) return;
  await changeRapidJob(job.id, scope, current => {
    if (current.externalId || current.publication !== 'publishing' || current.publicationAttempt?.id !== job.publicationAttempt?.id) return current;
    return { ...current, publication: 'uncertain', publicationAttempt: { id: job.publicationAttempt?.id || job.id, startedAt: job.publicationAttempt?.startedAt || job.updatedAt, outcome: 'rejected', error: error.slice(0, 500) }, message: 'The shared service rejected the request. Refresh status to check that no server claim remains, then correct the reported details.' };
  });
}
/** Recover ONLY the browser journal. The shared publisher retains its server claim on unknown
 * AddItem outcomes. An absent claim after the quiet period permits local recovery, not an eBay
 * acceptance claim. Never clear server claims, alter stock, search by title, or replay AddItem. */
export async function reconcileRapidPublication(input: RapidRetryInput): Promise<RapidRetryResult> {
  const { client, userId, tenantId, listingId, nicheId } = input, scope = `${userId}:${tenantId}`;
  const job = (await rapidJobs(scope)).find(row => row.checkpoint.listingId === listingId);
  if (!job || ['none', 'draft_saved'].includes(job.publication) && !job.externalId) return { blocked: false, released: false, message: '' };
  const blocked = (message: string): RapidRetryResult => ({ blocked: true, released: false, message });
  if (nicheId !== 'coins' || job.userId !== userId || job.tenantId !== tenantId) return blocked('Open the original seller coin workspace to check this attempt.');
  if (job.externalId || job.publicationAttempt?.outcome === 'accepted' || readAcceptedPublication(`${scope}:${listingId}`) || !['publishing', 'uncertain'].includes(job.publication)) return blocked('An accepted eBay item must be reconciled, not submitted again.');
  const settled = job.publicationAttempt?.outcome === 'rejected', started = job.publicationAttempt?.startedAt ?? job.updatedAt;
  if (!settled && (!Number.isFinite(started) || Date.now() - started < QUIET_PERIOD)) return blocked('The earlier request may still be running. Wait three minutes from that attempt, then refresh status. Nothing was resent.');
  await verifyModuleScope(client, userId, tenantId, nicheId);
  const read = async () => {
    const result = await client.from('listings').select('*').eq('id', listingId).eq('tenant_id', tenantId).eq('marketplace_id', 'ebay').single();
    if (result.error || !result.data) throw new Error('Cannot verify the original submission. The queue remains protected; retry status checking.');
    return result.data as Record<string, unknown>;
  };
  const before = await read();
  if (before.id !== listingId || before.tenant_id !== tenantId || !before.item_id || before.item_id !== (job.checkpoint.itemId || job.id) || recorded(before) || !['draft', 'pending', 'failed', 'review', 'review_required', 'verified'].includes(String(before.status).toLowerCase())) return blocked('SWISH still records a submission or claim. Use eBay sync or link its existing item number; nothing was resent.');
  const siblings = await client.from('listings').select('id,status,external_listing_id,publish_claim_id,published_at,ended_at').eq('tenant_id', tenantId).eq('item_id', before.item_id).eq('marketplace_id', 'ebay');
  if (siblings.error || !Array.isArray(siblings.data) || !siblings.data.some(row => row.id === listingId)) throw new Error('Cannot check all listings for this coin. The queue remains protected.');
  if (siblings.data.some(row => recorded(asRecord(row)))) return blocked('Another submission is recorded for this physical coin. Refresh eBay sync; do not create a duplicate.');
  const stock = await client.from('items').select('id,tenant_id,status,sold_at,updated_at').eq('id', before.item_id).eq('tenant_id', tenantId).single();
  if (stock.error || !stock.data || stock.data.id !== before.item_id || stock.data.tenant_id !== tenantId) throw new Error('The original coin stock could not be verified. Nothing was reset.');
  if (stock.data.sold_at || !['draft', 'captured', 'identified', 'review', 'review_required', 'verified', 'ready', 'available', 'in_stock', 'acquired', 'unlisted'].includes(String(stock.data.status).toLowerCase())) return blocked('Stock availability is not confirmed or the coin is recorded as listed/sold. Sync the original listing before proceeding.');
  const fresh = await read();
  if (!fresh.updated_at || fresh.updated_at !== before.updated_at || fresh.item_id !== before.item_id || recorded(fresh)) return blocked('The original listing changed during checking. Refresh status again.');
  await verifyModuleScope(client, userId, tenantId, nicheId);
  let released = false;
  await changeRapidJob(job.id, scope, current => {
    if (current.updatedAt !== job.updatedAt || current.publicationAttempt?.id !== job.publicationAttempt?.id || current.externalId || readAcceptedPublication(`${scope}:${listingId}`)) return current;
    released = true;
    return { ...current, publication: 'draft_saved', message: 'SWISH has no retained publish claim or eBay ItemID for this coin. Review the saved draft and submit when ready.' };
  });
  return released ? { blocked: false, released: true, message: 'Submission lock cleared from verified SWISH records. Review and submit this same draft when ready.' } : blocked('The queue changed during checking. Refresh status before continuing.');
}
