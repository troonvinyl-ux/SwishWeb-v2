import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, AlertCircle, Camera, ScanLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrentTenantId } from '@/hooks/useCurrentTenantId';
import { useQuickCapture } from '@/hooks/useQuickCapture';
import { useCaptureEvidence } from '@/hooks/useCaptureEvidence';
import { useCoinSku } from '@/hooks/useCoinSku';
import { useListingStudioSession } from '@/contexts/ListingStudioContext';
import CoinReferenceBadge from '@/components/features/CoinReferenceBadge';
import { useStudioHandoff } from '@/hooks/useStudioHandoff';
import { getSupabaseClient } from '@/lib/supabase';
import { getSpecialistIdsForNiche, type SwishNicheId } from '@/lib/niche';
import { coinDraftReadiness } from '@/lib/coinListingGate';
import { PRODUCTS } from '@/lib/productContext';
import CaptureCamera from '@/components/features/CaptureCamera';
import CapturePhotoRail from '@/components/features/CapturePhotoRail';
import CaptureObservations from '@/components/features/CaptureObservations';
import CaptureDraftReview from '@/components/features/CaptureDraftReview';
import BarcodeCapture from '@/components/features/BarcodeCapture';
import NumistaReferenceEntry from '@/components/features/NumistaReferenceEntry';
import '@/components/features/captureCamera.css';
interface QuickCaptureWorkspaceProps { nicheId: SwishNicheId; }
export default function QuickCaptureWorkspace({ nicheId }: QuickCaptureWorkspaceProps) {
  const navigate = useNavigate(), { user } = useAuth(), { tenantId } = useCurrentTenantId(), flow = useQuickCapture(nicheId);
  const [handedOff, setHandedOff] = useState(false);
  const [handoffCode, setHandoffCode] = useState('');
  const { session } = useListingStudioSession();
  const reference = useCoinSku(user?.id, tenantId, flow.sessionId, nicheId === 'coins', handoffCode || (session?.handedOff && session.niche === 'coins' ? session.packCode : undefined));
  const locked = flow.busy || flow.captureLocked || (nicheId === 'coins' && !reference.code), evidence = useCaptureEvidence(nicheId, flow.sessionId, locked);
  const { profile, form, activeSlot, slots, photos, missing, captureMode } = evidence;
  const answers = form.watch(), coinReadiness = nicheId === 'coins' ? coinDraftReadiness(answers, photos) : null;
  const client = getSupabaseClient(), key = `${user?.id}:${tenantId}:${nicheId}:${flow.sessionId}`, current = useRef(key); current.current = key;
  const scope = client && user && tenantId ? { client, userId: user.id, tenantId, nicheId, sessionId: flow.sessionId, isCurrent: () => current.current === key } : null;
  useEffect(() => { localStorage.setItem('swish_active_niche', nicheId); document.documentElement.dataset.niche = nicheId; }, [nicheId]);
  useEffect(() => () => { current.current = ''; }, []);
  useStudioHandoff(profile.data ? nicheId : null, session => {
    session.photos.forEach(photo => evidence.addPhoto(evidence.slots.find(slot => slot.id === photo.slotId) || { id: photo.slotId, label: photo.label, description: 'Retained original', required: false }, photo.file));
    const missingViews = evidence.slots.filter(slot => slot.required && !session.photos.some(photo => photo.slotId === slot.id)).map(slot => slot.label);
    setHandoffCode(session.packCode || '');
    const answers = { ...(session.packCode ? { pack_code: session.packCode } : {}), notes: session.notes, studio_missing_views: missingViews.join(', ') }; form.reset(answers);
    setHandedOff(true);
    if (nicheId !== 'coins' || (session.packCode && coinDraftReadiness(answers, session.photos.map(photo => ({ ...photo, preview: '' }))).ready)) void flow.next({ photos: session.photos.map(photo => ({ ...photo, preview: '' })), specialistId: evidence.specialistId, mode: evidence.mode, answers });
  });
  useEffect(() => { if (flow.draft) navigate(`/listings/${flow.draft.listingId}/edit`, { replace: true }); }, [flow.draft?.listingId, navigate]);
  const next = form.handleSubmit(answers => { if (photos.length && (nicheId !== 'coins' || reference.code) && (!coinReadiness || coinReadiness.ready)) void flow.next({ photos, specialistId: evidence.specialistId, mode: evidence.mode, answers: { ...answers, ...(nicheId === 'coins' ? { pack_code: reference.code } : {}), studio_missing_views: missing.map(slot => slot.label).join(', ') }, lead: evidence.lead }); });
  if (profile.isPending) return <section role="status" className="swish-card p-6">Loading specialist capture…</section>;
  if (profile.error || !profile.data || !activeSlot) return <section role="alert" className="swish-card space-y-4 p-6"><h1 className="text-xl font-semibold">Scanner configuration unavailable</h1><p>{profile.error?.message || 'No registered evidence views returned.'}</p><Button variant="outline" onClick={() => void profile.refetch()}>Retry</Button></section>;
  if (handedOff && !flow.error && (flow.busy || flow.draft)) return <section className="swish-card mx-auto max-w-md p-6 text-center space-y-3" role="status"><h1 className="text-xl font-semibold">Getting your listing ready</h1><p>SWISH AI is doing the hard work for you.</p><p className="text-muted-foreground">{flow.message || 'Preparing your listing…'}</p></section>;
  const name = PRODUCTS.find(product => product.id === nicheId)?.shortName || 'Quick List';
  return <div className="quick-capture mx-auto min-w-0 w-full max-w-5xl space-y-4 pb-4">
    <header className="flex items-center gap-3 rounded-xl border border-border bg-card p-4"><Link to={`/workspace/${nicheId}`} aria-label="Close scanner" className="btn-ghost min-h-12 min-w-12"><ArrowLeft size={24} /></Link><div className="flex-1"><h1 className="text-xl font-semibold">{name}</h1><p className="mt-1 text-muted-foreground">{flow.draft ? 'Ready to list' : captureMode === 'barcode' ? 'Scan barcode · AI identification' : 'Photograph your item'}</p></div><span className="font-semibold text-primary">{flow.draft ? '2 / 2' : '1 / 2'}</span></header>
    {nicheId === 'coins' && <CoinReferenceBadge {...reference} />}
    {flow.error && <section role="alert" className="swish-card space-y-3 p-4"><p className="flex items-start gap-2 leading-7 text-destructive"><AlertCircle className="mt-1 h-5 w-5 shrink-0" />{flow.error}</p>{flow.itemId && <Link to={`/inventory/${flow.itemId}`} className="btn-secondary min-h-11">Inspect saved item</Link>}{flow.listingId && <Link to={`/listings/${flow.listingId}`} className="btn-secondary min-h-11">Inspect saved listing</Link>}</section>}
    {flow.draft && scope ? <CaptureDraftReview draft={flow.draft} scope={scope} /> : <>
      {profile.data.barcode !== 'disabled' && <div role="tablist" aria-label="Capture method" className="capture-methods">{['photo', 'barcode'].map(value => <Button key={value} type="button" role="tab" aria-selected={captureMode === value} variant="outline" disabled={locked} onClick={() => evidence.setCaptureMode(value)}>{value === 'photo' ? <Camera size={20} className="mr-2" /> : <ScanLine size={20} className="mr-2" />}{value === 'photo' ? 'Photo' : 'Scan barcode'}</Button>)}</div>}
      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]"><section className="min-w-0 space-y-4">{captureMode === 'barcode' && scope ? <BarcodeCapture scope={scope} disabled={locked} onLead={evidence.chooseLead} /> : <CaptureCamera slot={activeSlot} disabled={locked} onPhoto={evidence.addPhoto} complete={slots.filter(slot => photos.some(photo => photo.slotId === slot.id)).length} total={slots.length} thumbnail={photos[photos.length - 1]?.preview} />}<div className="swish-card space-y-2 p-4"><h2 className="text-lg font-semibold">{activeSlot.label}</h2><p className="leading-7 text-muted-foreground">{activeSlot.description}</p><p className="text-primary">{missing.length ? `${missing.length} required ${missing.length === 1 ? 'view' : 'views'} remaining` : 'Required views captured'}</p></div>{nicheId === 'coins' && <details className="min-w-0"><summary className="cursor-pointer py-3">Add coin details (optional)</summary><NumistaReferenceEntry form={form} disabled={locked} /></details>}</section><aside className="min-w-0 space-y-4"><CapturePhotoRail slots={evidence.railSlots} photos={photos} selected={activeSlot.id} disabled={locked} onSelect={evidence.setSelected} onRemove={evidence.remove} />{evidence.lead && <div className="swish-card p-4"><strong className="text-primary">Barcode product found</strong><p className="mt-2 leading-7">{String(evidence.lead.title || '')}</p><p className="mt-2 text-muted-foreground">Confirm the physical item, edition and condition in your photographs.</p></div>}<p className="px-2 leading-7 text-muted-foreground">{profile.data.focus}</p></aside></div>
      <details className="swish-card p-4"><summary className="min-h-12 cursor-pointer py-2 font-semibold">More options</summary><div className="mt-4 space-y-4">{!photos.length && <div className="flex flex-wrap gap-2" aria-label="Specialist">{getSpecialistIdsForNiche(nicheId).map(id => <Button key={id} type="button" variant="outline" className="min-h-12" disabled={locked} aria-pressed={evidence.specialistId === id} onClick={() => { evidence.setSpecialistId(id); evidence.setSelected(''); }}>{id.replace(/_/g, ' ')}</Button>)}</div>}{!photos.length && profile.data.modes.length > 1 && <div className="flex flex-wrap gap-2" aria-label="Specialist capture mode">{profile.data.modes.map(value => <Button key={value.id} type="button" variant="outline" className="min-h-12" aria-pressed={evidence.mode === value.id} disabled={locked} onClick={() => evidence.setMode(value.id)}>{value.label}</Button>)}</div>}<CaptureObservations fields={profile.data.fields.filter(field => nicheId !== 'coins' || !['weight', 'diameter', 'numista_number'].includes(field.key))} form={form} disabled={locked} nicheId={nicheId} /></div></details>
      {nicheId === 'tunes_flip' && evidence.mode === 'cd_box_set' && <div><label htmlFor="disc-count" className="mb-2 block">Discs physically present</label><input id="disc-count" type="number" min="1" max="5" className="input-field" disabled={locked} {...form.register('observed_disc_count')} /></div>}
      {(['numista_number', 'weight', 'diameter'] as const).map(key => form.formState.errors[key] ? <p key={key} role="alert" className="text-destructive">{form.formState.errors[key]?.message}</p> : null)}
      <div className="capture-next"><p className="mb-3 leading-7 text-muted-foreground" role="status">{flow.busy ? flow.message || 'Preparing your listing…' : coinReadiness?.message || (missing.length ? `Recommended evidence: ${missing.map(slot => slot.label).join(', ')}. A partial draft can still be prepared; unknowns need review.` : 'Build prepares market value, category, specifics and an editable listing. Nothing is published.')}</p><Button type="button" disabled={flow.busy || (nicheId === 'coins' && !reference.code) || !photos.length || !scope || Boolean(coinReadiness && !coinReadiness.ready)} onClick={() => void next()}>{flow.busy ? 'Preparing your listing…' : flow.error ? 'Retry preparation' : 'Build listing'}<ArrowRight size={20} className="ml-2" /></Button></div>
    </>}
    <Button type="button" variant="ghost" className="min-h-12" disabled={flow.busy} onClick={() => {setHandedOff(false); setHandoffCode(''); flow.reset();}}>New item</Button>
  </div>;
}
