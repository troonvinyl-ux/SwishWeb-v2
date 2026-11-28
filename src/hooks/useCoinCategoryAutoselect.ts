import { useEffect, useRef } from 'react';
import { listingNicheId } from '@/lib/listingSubmission';
import { coinListingCategoryIssue } from '@/lib/listingCoinCategory';
import { coinListingInput } from '@/lib/coinListingInput';
import { coinListingFacts } from '@/lib/coinListingFacts';
import { CATEGORY_LOOKUP_VERSION } from '@/lib/categoryLookup';
import { publicationBlock } from '@/lib/listingReadiness';
import type { useListingEditorDraft } from '@/hooks/useListingEditorDraft';
/** One read-only selection attempt per clean draft; never saves or publishes on the seller's behalf. */
export function useCoinCategoryAutoselect(draft: ReturnType<typeof useListingEditorDraft>, userId: string | undefined, tenantId: string | null, busy: boolean, suggest: (automatic?: boolean) => Promise<void>) {
  const attempted = useRef('');
  useEffect(() => {
    if (draft.loading || draft.dirty || !userId || !tenantId || !draft.item || busy || draft.form.publish_claim_id || publicationBlock(draft.form)) return;
    if (listingNicheId(draft.item) !== 'coins' || !coinListingCategoryIssue(draft.form, draft.item)) return;
    const facts = coinListingFacts(coinListingInput(draft.item, draft.form.item_specifics, String(draft.form.title || '')));
    const evidence = JSON.stringify(Object.entries(facts).map(([key, fact]) => [key, fact.value]));
    const key = `${CATEGORY_LOOKUP_VERSION}:${userId}:${tenantId}:${draft.form.id}:${draft.item.id}:${evidence}`;
    if (attempted.current === key || !facts.country) return;
    attempted.current = key;
    void suggest(true);
  }, [draft.loading, draft.dirty, draft.item?.id, draft.form.id, draft.form.category_id, userId, tenantId, busy, suggest]);
}
