import { captureRecord, captureText } from '@/lib/captureRequest';
/** User-facing classification only; never alters credentials, provider or module access. */
export function studioAnalysisError(cause: unknown): string {
  const row = captureRecord(cause), status = typeof row.status === 'number' ? row.status : 0;
  const message = cause instanceof Error ? cause.message : captureText(row.message);
  if (status === 401) return 'Your sign-in needs renewal. Sign in again, then retry Identify. Your photos are retained.';
  if (status === 403) return 'SWISH could not authorise this specialist workspace. Reopen the authorised workspace, then retry. Your photos are retained.';
  if (status === 402 || status === 429) return 'SWISH’s analysis allowance or rate limit was reached. Check your allowance or wait before retrying. Your photos are retained.';
  if (status >= 500 || /OnSpace AI:|could not connect|failed to fetch|network|could not reach|relay error/i.test(message)) return 'The shared SWISH photo-analysis service could not complete the request. Your photos are retained; retry Identify or continue to review. No identification was confirmed.';
  if (status === 404) return 'The shared SWISH identification endpoint is unavailable. Your photos are retained; retry when the service is restored.';
  return message || 'Evidence check unavailable. Your photos are retained; retry Identify or continue to review.';
}
