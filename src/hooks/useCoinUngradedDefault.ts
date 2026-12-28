import { useEffect, useRef } from 'react';
import { ungradedCoinCondition } from '@/lib/coinCondition';
import type { EbayCondition } from '@/lib/ebayMusicContract';
import type { useListingEditorDraft } from '@/hooks/useListingEditorDraft';

export function useCoinUngradedDefault(draft: ReturnType<typeof useListingEditorDraft>, conditions: EbayCondition[] | undefined, nicheId: string, disabled: boolean) {
  const applied = useRef('');
  useEffect(() => {
    if (nicheId !== 'coins' || disabled || draft.loading || !draft.item || !draft.form.id || !draft.form.category_id || draft.form.external_listing_id || draft.form.publish_claim_id) return;
    const option = ungradedCoinCondition(conditions);
    if (!option) return;
    const key = `${draft.form.id}:${draft.form.category_id}`;
    if (applied.current === key) return;
    applied.current = key;
    const current = conditions?.find(value => value.id === String(draft.formRef.current.condition_id || ''));
    // Preserve explicit, valid grading decisions; generic Used/New is not a coin grading choice.
    if (current && /^(?:graded|professionally graded)\b/i.test(current.label)) return;
    if (String(draft.formRef.current.condition_id || '') !== option.id) draft.change('condition_id', option.id);
    if (draft.formRef.current.condition !== option.label) draft.change('condition', option.label);
  }, [draft.loading, draft.item?.id, draft.form.id, draft.form.category_id, draft.form.external_listing_id, draft.form.publish_claim_id, conditions, nicheId, disabled]);
}
