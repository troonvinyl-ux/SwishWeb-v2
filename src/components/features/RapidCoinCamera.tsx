import { useState } from 'react';
import { toast } from 'sonner';
import { useRapidCoinCapture } from '@/hooks/useRapidCoinCapture';
import { useRapidCoinPhotoPreviews } from '@/hooks/useRapidCoinPhotoPreviews';
import { useRapidCoins } from '@/contexts/RapidCoinContext';
import SharedCaptureCamera from '@/components/features/SharedCaptureCamera';
import RapidCoinCaptureOptions from '@/components/forms/RapidCoinCaptureOptions';
interface RapidCoinCameraProps { batchId: string; mode: 'standard' | 'envelope'; onClose: () => void; }
export default function RapidCoinCamera({ batchId, mode, onClose }: RapidCoinCameraProps) {
  const capture = useRapidCoinCapture(batchId, mode), queue = useRapidCoins(), photos = useRapidCoinPhotoPreviews(capture.job);
  const [manual, setManual] = useState(''), [printVerified, setPrintVerified] = useState(false);
  const queued = queue.jobs.filter(job => job.batchId === batchId && job.enqueued).length;
  return <SharedCaptureCamera autoStart coin disabled={!queue.ready || capture.saving} label={capture.label} guidance={capture.label}
    detail={capture.job?.mode === 'envelope' || mode === 'envelope' ? 'Front → back → write stock reference → packet → optional precision label → Done / next coin.' : 'Front and back. Originals are retained before the next coin.'}
    photos={photos} canReview={Boolean(capture.job?.stockReference) && photos.length >= ((capture.job?.mode || mode) === 'envelope' ? 3 : 2)} onPhoto={file => capture.add([file], printVerified)} onImport={files => capture.add(files, printVerified)}
    onDone={() => void capture.enqueue().catch((cause: unknown) => toast.error(cause instanceof Error ? cause.message : 'Could not queue this coin.'))} onClose={onClose}
    selector={<span className="flex flex-wrap gap-2"><span className="studio-niche-pill font-mono" aria-live="polite">SKU {capture.job?.stockReference || "—"}</span><button type="button" className="studio-niche-pill" disabled={capture.saving} aria-pressed={capture.hold} onClick={() => capture.setHold(!capture.hold)}>{capture.hold ? 'Auto queue paused' : 'Add more evidence'}</button><button type="button" className="studio-niche-pill" onClick={onClose}>{queued} queued · Review</button></span>}
    tools={<><div className="space-y-2"><label htmlFor="rapid-stock-reference">Stock reference (four digits)</label><input id="rapid-stock-reference" className="input-field" inputMode="numeric" maxLength={4} value={manual} onChange={event => setManual(event.target.value)} disabled={capture.saving || photos.some(photo => photo.slotId === 'envelope')} /><button type="button" className="btn-secondary" disabled={capture.saving || photos.some(photo => photo.slotId === 'envelope')} onClick={() => void capture.assignReference(manual || undefined).then(() => setManual('')).catch(() => undefined)}>Reserve {manual ? "entered code" : "next code"}</button><label className="flex gap-2 items-center"><input type="checkbox" checked={printVerified} onChange={event => setPrintVerified(event.target.checked)}/>I checked both printed 0–40 mm NumisPrecision rulers.</label></div><button type="button" className="btn-secondary min-h-11 w-full" aria-pressed={capture.hold} onClick={() => capture.setHold(!capture.hold)}>{capture.hold ? 'Resume auto queue' : 'Add more evidence · Pause auto queue'}</button>
      <RapidCoinCaptureOptions key={capture.job?.id || 'next'} mode={capture.job?.mode || mode} answers={capture.job?.answers || {}} locked={Boolean(photos.length)} onApply={(mode, answers) => void capture.configure(mode, answers).catch((cause: unknown) => toast.error(cause instanceof Error ? cause.message : 'Capture details were not saved.'))} />
      {queue.error && <p role="alert">{queue.error}</p>}<p>Queued work continues while this coin stays in the camera. Keep this browser open for background processing; refresh resumes saved work.</p></>} />;
}
