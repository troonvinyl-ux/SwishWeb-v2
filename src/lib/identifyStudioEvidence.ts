import { assertCaptureScope, captureRecord, captureText } from '@/lib/captureRequest';
import { callEdgeFunction } from '@/lib/supabase';
import { prepareScanPhotos } from '@/lib/sharedScanPhotos';
import { studioObservationRequest } from '@/lib/studioObservationRequest';
import { parseStudioObservation } from '@/lib/listingStudioGuidance';
import type { CaptureScope } from '@/types/capture';
import type { StudioObservation, StudioRetainedPhoto } from '@/types/listingStudio';

function notAborted(signal: AbortSignal): void {
  if(signal.aborted) throw new DOMException('Photo analysis cancelled. Your originals are retained.', 'AbortError');
}
function assertUsableResponse(value: unknown): void {
  const row=captureRecord(value);
  if(row.success===false || row.unable_to_identify===true || row.unableToIdentify===true || row.error)
    throw new Error(captureText(row.error)||'SWISH could not confirm an identification. Your photos are retained.');
}
/** Restore the missing Studio adapter to the existing authorised gateway.
 * No writes, model replacement, image-engine change or automatic provider retry.
 */
export async function identifyStudioEvidence(scope:CaptureScope, photos:StudioRetainedPhoto[], notes:string, signal:AbortSignal):Promise<StudioObservation> {
  notAborted(signal);
  await assertCaptureScope(scope);
  if(!photos.length||photos.length>8) throw new Error('Add one to eight photos before identifying.');
  const prepared=await prepareScanPhotos(photos);
  notAborted(signal);
  const body=studioObservationRequest(scope,prepared,notes);
  await assertCaptureScope(scope);
  notAborted(signal);
  const {data,error}=await callEdgeFunction<Record<string,unknown>>('swish-identify',body,scope.client,{signal});
  if(error) throw error;
  notAborted(signal);
  await assertCaptureScope(scope);
  notAborted(signal);
  assertUsableResponse(data);
  const response=captureRecord(data), nested=captureRecord(response.result);
  assertUsableResponse(nested);
  assertUsableResponse(response.identification);
  assertUsableResponse(nested.identification);
  const observation=parseStudioObservation(data);
  if(!captureText(observation.title)) throw new Error('No usable identification returned. Your original photos are retained.');
  return observation;
}
