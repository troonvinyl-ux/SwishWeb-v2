import { useEffect, useRef } from 'react';
import { coinListingInput } from '@/lib/coinListingInput';
import { prefillEbaySpecifics } from '@/lib/scanListingEnrichment';
import { listingSpecifics } from '@/lib/listingEditorData';
import type { EbayAspect } from '@/lib/ebayMusicContract';
import type { useListingEditorDraft } from '@/hooks/useListingEditorDraft';
/** Once per current category: fill empty live aspects, never replace or repeatedly refill seller edits. */
export function useCoinSpecificPrefill(draft: ReturnType<typeof useListingEditorDraft>, aspects: EbayAspect[] | undefined, nicheId: string, disabled: boolean) {
  const applied = useRef('');
  useEffect(() => {
    if (nicheId !== 'coins' || disabled || draft.loading || !draft.item || !aspects?.length || !draft.form.category_id) return;
    const key = `${draft.form.id}:${draft.item.id}:${draft.form.category_id}`;
    if (applied.current === key) return;
    applied.current = key;
    const attributes = coinListingInput(draft.item, draft.formRef.current.item_specifics, String(draft.form.title || ''));
    const filled = prefillEbaySpecifics(attributes, aspects).specifics;
    const current = listingSpecifics(draft.formRef.current.item_specifics), next = { ...current };
    for (const specific of filled) if (!Object.keys(current).some(name => name.toLowerCase() === specific.name.toLowerCase())) next[specific.name] = specific.value;
    if (JSON.stringify(next) !== JSON.stringify(current)) draft.change('item_specifics', next);
  }, [draft.loading, draft.item?.id, draft.form.id, draft.form.category_id, aspects, nicheId, disabled]);
}
