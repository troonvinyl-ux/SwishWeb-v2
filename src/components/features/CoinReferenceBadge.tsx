export default function CoinReferenceBadge({ code, error, retry }: { code: string; error?: string; retry?: () => unknown }) {
  return <div className="rounded-xl border border-primary/40 bg-card p-3 text-center" role="status">
    <p className="text-sm font-semibold text-muted-foreground">Coin reference · eBay Custom Label</p>
    {code ? <><p className="text-3xl font-bold font-mono tracking-wider text-primary">{code}</p><p className="text-sm">Write this on the coin packet.</p></> : <p>{error || 'Reserving your next coin reference…'} {error && retry && <button type="button" className="btn-secondary" onClick={() => void retry()}>Retry</button>}</p>}
  </div>;
}
