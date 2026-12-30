import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadRapidTypescript, rapidRecord } from './lib/load-rapid-typescript.mjs';
const requestDeps = {
  '@/lib/niche': { getDefaultSpecialistForNiche: niche => niche === 'coins' ? 'coins' : 'tech' },
  '@/lib/captureRequest': { captureRecord: rapidRecord },
  '@/lib/musicIdentificationRequest': { musicIdentificationRequest: photos => ({ ...photos, specialistId: 'vinyl_records', captureMode: 'music', acquisitionContext: 'Music photo evidence.', knownAttributes: { customNotes: 'Music rules', existingAttributes: {} } }) },
};
const request = loadRapidTypescript('src/lib/studioObservationRequest.ts', requestDeps);
const prepared = { images: ['data:image/jpeg;base64,/9j/'], imageLabels: ['Obverse'], slots: ['obverse'] };
const scope = { userId: 'seller', tenantId: 'tenant', nicheId: 'coins', isCurrent: () => true };
test('Studio uses the existing short coin contract and retains full research notes', () => {
  const notes = 'Collector evidence: '.repeat(180), body = request.studioObservationRequest(scope, prepared, notes);
  assert.equal(body.nicheId, 'coins'); assert.equal(body.specialistId, 'coins'); assert.ok(body.acquisitionContext.length < 200);
  assert.ok(body.knownAttributes.customNotes.includes(notes)); assert.deepEqual(body.images, prepared.images);
  assert.equal(request.STUDIO_IDENTIFICATION_TIMEOUT.other, 165000); assert.equal(request.STUDIO_IDENTIFICATION_TIMEOUT.music, 85000);
});
test('invalid photo counts, labels and oversized notes are rejected before a provider call', () => {
  assert.throws(() => request.studioObservationRequest(scope, { ...prepared, images: [] }, ''), /one to eight/);
  assert.throws(() => request.studioObservationRequest(scope, { ...prepared, images: Array(9).fill('copy') }, ''), /one to eight/);
  assert.throws(() => request.studioObservationRequest(scope, { ...prepared, images: ['x'.repeat(800001)] }, ''), /bounded/);
  assert.throws(() => request.studioObservationRequest(scope, { ...prepared, imageLabels: [] }, ''), /labels/);
  assert.throws(() => request.studioObservationRequest(scope, prepared, 'x'.repeat(30001)), /30 KB/);
});
test('music stays on its existing request contract, with seller notes added rather than discarded', () => {
  const body = request.studioObservationRequest({ ...scope, nicheId: 'tunes_flip' }, prepared, 'Seller notes');
  assert.equal(body.specialistId, 'vinyl_records'); assert.match(body.knownAttributes.customNotes, /Music rules.*\nSeller research notes/s);
});
function harness(data, providerError = null) {
  const photos = [{ slotId: 'obverse', label: 'Obverse', file: { name: 'original.jpg' } }], calls = [];
  const api = loadRapidTypescript('src/lib/identifyStudioEvidence.ts', {
    '@/lib/captureRequest': { captureRecord: rapidRecord, captureText: value => typeof value === 'string' ? value.trim() : '', assertCaptureScope: async value => { if (!value.isCurrent()) throw Error('Workspace changed'); } },
    '@/lib/supabase': { callEdgeFunction: async (name, body) => { calls.push({ name, body }); return { data, error: providerError }; } },
    '@/lib/sharedScanPhotos': { prepareScanPhotos: async () => prepared },
    '@/lib/studioObservationRequest': request,
    '@/lib/listingStudioGuidance': { parseStudioObservation: value => { const row = value.identification ?? value.result?.identification ?? value.result ?? value; return { title: row.canonicalTitle ?? row.title ?? '', result: row, next: '', warnings: [] }; } },
  });
  return { calls, photos, run: (value = scope) => api.identifyStudioEvidence(value, photos, 'notes', new AbortController().signal) };
}
test('valid evidence follows only the shared SWISH gateway and never mutates original photos', async () => {
  const h = harness({ identification: { canonicalTitle: 'Coin candidate' } }), before = [...h.photos];
  assert.equal((await h.run()).title, 'Coin candidate'); assert.equal(h.calls.length, 1); assert.equal(h.calls[0].name, 'swish-identify'); assert.deepEqual(h.photos, before);
});
test('provider failures are surfaced without an automatic paid replay or losing photographs', async () => {
  const error = new Error('OnSpace AI: photo analysis could not connect.'), h = harness(null, error);
  await assert.rejects(h.run(), /could not connect/); assert.equal(h.calls.length, 1); assert.equal(h.photos.length, 1);
});
test('false, empty and nested failed responses never become a successful observation', async () => {
  for (const data of [null, {}, { success: false, title: 'Wrong' }, { error: 'Service unavailable' }, { result: { success: false, title: 'Wrong' } }, { result: { unable_to_identify: true, title: 'Wrong' } }]) await assert.rejects(harness(data).run());
});
test('changed account scope stops before the shared function is called', async () => {
  const h = harness({ title: 'Coin candidate' }); await assert.rejects(h.run({ ...scope, isCurrent: () => false }), /Workspace changed/); assert.equal(h.calls.length, 0);
});
test('service and access errors give actionable feedback without routing around a denial', () => {
  const errors = loadRapidTypescript('src/lib/studioAnalysisError.ts', { '@/lib/captureRequest': { captureRecord: rapidRecord, captureText: value => typeof value === 'string' ? value : '' } });
  assert.match(errors.studioAnalysisError(new Error('OnSpace AI: photo analysis could not connect')), /shared SWISH/);
  assert.match(errors.studioAnalysisError({ status: 401 }), /Sign in again/); assert.match(errors.studioAnalysisError({ status: 403 }), /authorise/); assert.match(errors.studioAnalysisError({ status: 429 }), /allowance/);
});
test('retry is visible outside Tools, retains the capture, and timeouts are cancelled on cleanup', () => {
  const hook = readFileSync('src/hooks/useStudioObservation.ts', 'utf8'), page = readFileSync('src/pages/ListingStudio.tsx', 'utf8'), surface = readFileSync('src/components/features/StudioCameraSurface.tsx', 'utf8');
  assert.match(hook, /STUDIO_IDENTIFICATION_TIMEOUT/); assert.doesNotMatch(hook, /45000|notes\.slice/); assert.match(hook, /retryVersion/); assert.match(hook, /clearTimeout\(timeout\)/);
  assert.match(page, /StudioAnalysisStatus/); assert.match(page, /onRetry=\{research\.retry\}/); assert.match(surface, /\{props\.analysis\}/);
  const status = readFileSync('src/components/features/StudioAnalysisStatus.tsx', 'utf8'); assert.match(status, /Retry Identify/); assert.doesNotMatch(status, /\.insert\(|\.update\(|publish|setPhotos\(/);
  assert.match(surface, /studio-retained-preview/); assert.match(readFileSync('src/components/features/StudioCameraFallback.tsx', 'utf8'), /embedded \?/);
});
