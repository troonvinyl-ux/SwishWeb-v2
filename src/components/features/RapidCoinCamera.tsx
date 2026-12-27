import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { useRapidCoinCapture } from '@/hooks/useRapidCoinCapture';
import { useRapidCoinPhotoPreviews } from '@/hooks/useRapidCoinPhotoPreviews';
import { useRapidCoins } from '@/contexts/RapidCoinContext';
import SharedCaptureCamera from '@/components/features/SharedCaptureCamera';
import RapidCoinCaptureOptions from '@/components/forms/RapidCoinCaptureOptions';
interface RapidCoinCameraProps { batchId: string; mode: 'standard' | 'envelope'; onClose: () => void; }
export default function RapidCoinCamera({ batchId, mode, onClose }: RapidCoinCameraProps) {
  const capture = useRapidCoinCapture(batchId, mode), queue = useRapidCoins(), photos = useRapidCoinPhotoPreviews(capture.job);
  const reference = capture.job?.answers.pack_code || '';
  const [manual, setManual] = useState('');
  useEffect(() => setManual(reference), [reference, capture.job?.id]);
  const packetCaptured = !!capture.job?.photos.some(photo => photo.slotId === 'envelope');
  const queued = queue.jobs.filter(job => job.batchId === batchId && job.enqueued).length;
  return <SharedCaptureCamera autoStart coin disabled={!queue.ready || capture.saving} label={capture.label} guidance={capture.label}
    detail={capture.job && capture.job.photos.length >= 3 && !capture.hold ? 'Queued automatically in 2.5 seconds. Choose Add more evidence to keep this coin open.' : 'Obverse → reverse → envelope. Originals are retained on this device before the next coin.'}
    photos={photos} canReview={photos.length >= 2} onPhoto={file => { if (photos.length === 2 && manual !== reference) { toast.error('Set the reference before photographing the packet.'); return; } capture.add([file]); }} onImport={files => { if (photos.length === 2 && manual !== reference) { toast.error('Set the reference before importing the packet.'); return; } capture.add(files); }}
    onDone={() => void capture.enqueue().catch((cause: unknown) => toast.error(cause instanceof Error ? cause.message : 'Could not queue this coin.'))} onClose={onClose}
    selector={<span className="flex flex-wrap gap-2"><span className="studio-niche-pill" aria-live="polite">Stock ref: <strong>{reference || '—'}</strong></span><button type="button" className="studio-niche-pill" disabled={capture.saving} aria-pressed={capture.hold} onClick={() => capture.setHold(!capture.hold)}>{capture.hold ? 'Auto queue paused' : 'Add more evidence'}</button><button type="button" className="studio-niche-pill" onClick={onClose}>{queued} queued · Review</button></span>}
    analysis={photos.length === 2 && capture.job?.mode === 'envelope' && <div className="flex items-center gap-2 rounded-lg bg-black/80 p-2 text-white"><label htmlFor="rapid-pack-code" className="shrink-0">Stock ref</label><input id="rapid-pack-code" aria-label="Four-digit stock reference" className="min-w-0 w-24 rounded border bg-black p-2 text-center text-xl font-bold text-white" inputMode="numeric" maxLength={4} value={manual} disabled={capture.saving || packetCaptured} onChange={event => setManual(event.target.value.replace(/\D/g, '').slice(0, 4))} /><button type="button" className="btn-secondary" disabled={capture.saving || packetCaptured || !/^\d{4}$/.test(manual) || manual === reference} onClick={() => void capture.setReference(manual).catch(() => undefined)}>Set code</button></div>}
    tools={<><button type="button" className="btn-secondary min-h-11 w-full" aria-pressed={capture.hold} onClick={() => capture.setHold(!capture.hold)}>{capture.hold ? 'Resume auto queue' : 'Add more evidence · Pause auto queue'}</button>
      <RapidCoinCaptureOptions key={capture.job?.id || 'next'} mode={capture.job?.mode || mode} answers={capture.job?.answers || {}} locked={Boolean(photos.length)} onApply={(mode, answers) => void capture.configure(mode, answers).catch((cause: unknown) => toast.error(cause instanceof Error ? cause.message : 'Capture details were not saved.'))} />
      {queue.error && <p role="alert">{queue.error}</p>}<p>Queued work continues while this coin stays in the camera. Keep this browser open for background processing; refresh resumes saved work.</p></>} />;
}
