import { ScanLine } from 'lucide-react';
interface ListingCoinPhotoPreparationProps { busy: boolean; disabled: boolean; message: string; onPrepare: () => void; }
export default function ListingCoinPhotoPreparation({ busy, disabled, message, onPrepare }: ListingCoinPhotoPreparationProps) {
  return <section className="space-y-3 rounded-xl border border-primary/30 p-4">
    <h2 className="flex items-center gap-2 text-lg font-semibold"><ScanLine className="h-5 w-5 text-primary" />NumisEdge photographs</h2>
    <p className="text-base leading-7 text-muted-foreground">Both faces use SWISH’s shared production NumisEdge engine. Transparent PNGs and white eBay variants are saved alongside the retained originals. Inspect rims, shadows and irregular shapes against the original photographs; no local or older engine is used.</p>
    <button type="button" className="btn-secondary min-h-11" disabled={disabled || busy} onClick={onPrepare}>{busy ? 'Processing both faces…' : 'Prepare / retry NumisEdge'}</button>
    {message && <p role="status" className="text-base leading-7 text-muted-foreground">{message}</p>}
  </section>;
}
