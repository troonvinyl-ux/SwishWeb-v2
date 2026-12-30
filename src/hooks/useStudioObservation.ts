import { useCallback, useEffect, useRef, useState } from 'react';
import { identifyStudioEvidence } from '@/lib/identifyStudioEvidence';
import { STUDIO_IDENTIFICATION_TIMEOUT } from '@/lib/studioObservationRequest';
import { studioAnalysisError } from '@/lib/studioAnalysisError';
import type { CaptureScope } from '@/types/capture';
import type { StudioObservation, StudioRetainedPhoto } from '@/types/listingStudio';
/** Existing read-only SWISH gateway, with explicit retry and original-photo retention. */
export function useStudioObservation(scope: CaptureScope | null, photos: StudioRetainedPhoto[], notes: string) {
  const [observation, setObservation] = useState<StudioObservation | null>(null), [processing, setProcessing] = useState(false), [error, setError] = useState('');
  const [retryVersion, setRetryVersion] = useState(0), generation = useRef(0);
  const latest = useRef({ scope, photos, processing }); latest.current = { scope, photos, processing };
  const key = scope ? `${scope.userId}:${scope.tenantId}:${scope.nicheId}:${scope.sessionId}` : '';
  const retry = useCallback(() => {
    if (!latest.current.scope || !latest.current.photos.length || latest.current.processing) return;
    setRetryVersion(value => value + 1);
  }, []);
  useEffect(() => {
    const token = ++generation.current, flight = new AbortController();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    setObservation(null); setError(''); setProcessing(false);
    if (!scope || !photos.length) return () => { generation.current++; flight.abort(); };
    const live = () => generation.current === token && scope.isCurrent() && !flight.signal.aborted;
    const timer = setTimeout(() => {
      if (!live()) return;
      setProcessing(true);
      timeout = setTimeout(() => {
        if (live()) { setError('SWISH photo analysis timed out. Your photos are retained; retry Identify or continue to review.'); setProcessing(false); }
        flight.abort();
      }, scope.nicheId === 'tunes_flip' ? STUDIO_IDENTIFICATION_TIMEOUT.music : STUDIO_IDENTIFICATION_TIMEOUT.other);
      void identifyStudioEvidence(scope, photos, notes, flight.signal).then(result => {
        if (live()) setObservation(result);
      }).catch((cause: unknown) => {
        if (live()) setError(studioAnalysisError(cause));
      }).finally(() => { clearTimeout(timeout); if (live()) setProcessing(false); });
    }, retryVersion ? 0 : 1800);
    return () => { clearTimeout(timer); clearTimeout(timeout); generation.current++; flight.abort(); };
  }, [key, photos, notes, retryVersion]);
  return { observation, processing, error, retry };
}
