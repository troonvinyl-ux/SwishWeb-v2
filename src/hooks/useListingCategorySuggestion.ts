import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { getSupabaseClientAsync } from '@/lib/supabase';
import { getActiveNicheId } from '@/lib/niche';
import { listingNicheId } from '@/lib/listingSubmission';
import { lookupScopedListingCategory } from '@/lib/scopedCategoryLookup';
import { asRecord } from '@/lib/itemPhotos';
import { coinListingInput } from '@/lib/coinListingInput';
import { retainedCoinIdentitySpecifics } from '@/lib/listingCategorySelection';
import { publicationBlock } from '@/lib/listingReadiness';
import { useCoinCategoryAutoselect } from '@/hooks/useCoinCategoryAutoselect';
import { useListingCategoryBrowser } from '@/hooks/useListingCategoryBrowser';
import type { useListingEditorDraft } from '@/hooks/useListingEditorDraft';
import type { CategorySuggestion } from '@/lib/categoryLookup';
export function useListingCategorySuggestion(draft: ReturnType<typeof useListingEditorDraft>, userId: string | undefined, tenantId: string | null) {
  const [busy, setBusy] = useState(false), [suggestion, setSuggestion] = useState<CategorySuggestion | null>(null), [error, setError] = useState('');
  const flight = useRef(false), [progress, setProgress] = useState('');
  const applySelection = (result: CategorySuggestion) => {
    const changed = String(draft.formRef.current.category_id || '') !== result.id;
    const nicheId = draft.item ? listingNicheId(draft.item) : getActiveNicheId();
    const retained = nicheId === 'coins' ? retainedCoinIdentitySpecifics(draft.formRef.current.item_specifics) : {};
    setSuggestion(result); setError(''); setProgress('');
    draft.change('category', result.name); draft.change('category_id', result.id); draft.change('category_path', result.categoryPath || '');
    if (changed) { draft.change('condition_id', ''); draft.change('item_specifics', retained); }
    toast.success(changed ? 'Relevant eBay category selected. Check its condition and required specifics, then save.' : 'eBay category checked. Save and review before publishing.');
  };
  const activeNicheAtRender = getActiveNicheId(), renderNiche = draft.item ? listingNicheId(draft.item) : activeNicheAtRender;
  const browser = useListingCategoryBrowser({ userId, tenantId, nicheId: renderNiche, specialistId: String(draft.item?.specialist_id || ''), identity: String(draft.form.id || ''), revision: draft.revision,
    title: String(draft.form.title || ''), attributes: renderNiche === 'coins' && draft.item ? coinListingInput(draft.item, draft.form.item_specifics, String(draft.form.title || '')) : asRecord(draft.item?.attributes),
    disabled: busy || Boolean(publicationBlock(draft.form) || draft.form.publish_claim_id), isCurrent: () => draft.revisionRef.current === draft.revision && getActiveNicheId() === activeNicheAtRender, onSelect: applySelection });
  const suggest = async (automatic = false) => {
    const title = String(draft.form.title || '').trim(), revision = draft.revisionRef.current;
    if (title.length < 2 || !userId || !tenantId || busy || flight.current || publicationBlock(draft.form)) {
      if (!automatic) toast.error('Enter a title and open your SWISH workspace first.'); return;
    }
    if (draft.form.publish_claim_id) { if (!automatic) toast.error('Check the original submission before changing its category.'); return; }
    flight.current = true; setBusy(true); setSuggestion(null); setError(''); setProgress('Searching eBay category suggestions…');
    try {
      const client = await getSupabaseClientAsync(); if (!client) throw new Error('SWISH backend is not connected');
      const activeNiche = getActiveNicheId(), nicheId = draft.item ? listingNicheId(draft.item) : activeNiche;
      const attributes = nicheId === 'coins' && draft.item ? coinListingInput(draft.item, draft.formRef.current.item_specifics, title)
        : { ...asRecord(draft.item?.attributes), ...asRecord(draft.item?.attributesConfirmed) };
      const categoryText = String(draft.formRef.current.category || '').trim();
      const query = !automatic && !draft.formRef.current.category_id && categoryText.length >= 2 ? categoryText : undefined;
      const result = await lookupScopedListingCategory({ client, userId, tenantId, nicheId, specialistId: String(draft.item?.specialist_id || ''), title, query, attributes, isCurrent: () => getActiveNicheId() === activeNiche && draft.revisionRef.current === revision, onProgress: message => { if (draft.revisionRef.current === revision) setProgress(message); } });
      if (getActiveNicheId() !== activeNiche || draft.revisionRef.current !== revision) return;
      applySelection(result);
    } catch (cause) {
      if (draft.revisionRef.current === revision) {
        const message = cause instanceof Error ? cause.message : 'Could not suggest an eBay category';
        setError(message); if (!automatic) toast.error(message);
      }
    } finally { flight.current = false; setBusy(false); setProgress(''); }
  };
  useCoinCategoryAutoselect(draft, userId, tenantId, busy, suggest);
  return { busy: busy || browser.selecting, suggestion, error, suggest, progress, browser };
}
