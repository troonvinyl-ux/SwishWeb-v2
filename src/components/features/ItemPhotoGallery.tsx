import { useState } from 'react';
import { Crop, ImageIcon } from 'lucide-react';
import ItemPhotoPreview from '@/components/features/ItemPhotoPreview';
import { itemPhotos } from '@/lib/itemPhotos';
import { getSpecialistIdsForNiche } from '@/lib/niche';
import { useItemStudio } from '@/hooks/useItemStudio';
import CoinPresentation from '@/components/features/CoinPresentation';
interface ItemPhotoGalleryProps { item: Record<string, unknown> | null; }
export default function ItemPhotoGallery({ item }: ItemPhotoGalleryProps) {
  const photos = itemPhotos(item), studio = useItemStudio(item);
  const coin = getSpecialistIdsForNiche('coins').includes(String(item?.specialist_id));
  const [original, setOriginal] = useState(false), [preview, setPreview] = useState<number | null>(null);
  return <section className="swish-card p-5 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Photos &amp; Smart Studio</h2><button type="button" className="btn-secondary" aria-pressed={original} onClick={() => setOriginal(value => !value)}><ImageIcon className="h-4 w-4" />{original ? 'Show prepared photos' : 'Show originals'}</button></div>
    <p className="text-muted-foreground leading-relaxed">{coin ? 'NumisEdge uses SWISH’s active production engine for transparent PNGs, rim and shadow handling, cropping and centring. Compare each result with its retained original; white PNG variants are available in listing photos. No live eBay listing changes. If processing fails, the original remains available and Retry NumisEdge uses the same shared engine.' : 'Prepared photos are shown only when the shared studio has verified them. Originals are always available.'}</p>
    {photos.length === 0 && <p className="text-muted-foreground">No saved original photographs are attached to this item.</p>}
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">{photos.map((photo, index) => <div key={photo.original} className="space-y-2">
      <button type="button" className="block w-full rounded-2xl focus-visible:ring-2 focus-visible:ring-primary" onClick={() => setPreview(index)} aria-label={`Preview photo ${index + 1}`}><CoinPresentation item={item} index={index} original={original} alt={`Photo ${index + 1}`} className="aspect-square" /></button>
      <p className="text-sm text-muted-foreground">Photo {index + 1} · {photo.prepared ? (coin ? 'NumisEdge + original' : 'Prepared + original') : 'Original'}</p>
      {coin && <button type="button" className="btn-secondary w-full justify-center" disabled={studio.isPending} onClick={() => studio.mutate({ original: photo.original, force: true })}><Crop className="h-4 w-4 shrink-0" />{studio.isPending && studio.variables?.original === photo.original ? 'Processing NumisEdge…' : photo.prepared ? 'Reprocess with NumisEdge' : 'Retry NumisEdge'}</button>}
    </div>)}</div>
    {studio.isPending && <div role="status" className="flex items-center justify-between gap-3"><p className="text-sm text-muted-foreground">Processing the archived original with shared NumisEdge. Your original remains safe.</p><button type="button" className="btn-ghost" onClick={studio.cancel}>Cancel</button></div>}
    {studio.error && <p role="alert" className="text-destructive text-sm">{studio.error.message}</p>}
    <ItemPhotoPreview item={item} index={preview} original={original} onClose={() => setPreview(null)} onToggle={() => setOriginal(value => !value)} />
  </section>;
}
