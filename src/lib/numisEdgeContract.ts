/** Transport/provenance only. Segmentation and production settings belong to SWISH. */
export const NUMIS_EDGE_FUNCTION = 'swish-edge-remove-background';
export interface NumisEdgeScope { userId: string; tenantId: string; }
export interface NumisEdgeProduction { versionId: string; buildHash: string; sourceRevision: string; }
export const edgeRecord = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
export const edgeHex = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
export function readNumisEdgeProduction(value: unknown): NumisEdgeProduction {
  const row = edgeRecord(value), hashes = edgeRecord(row.buildHashes);
  if (row.enabled !== true || row.built !== true || typeof row.versionId !== 'string' || !row.versionId || !edgeHex(hashes[row.versionId]) || typeof row.sourceRevision !== 'string' || !row.sourceRevision) throw new Error('NumisEdge production is not available. Original retained; retry when the shared engine is active.');
  return { versionId: row.versionId, buildHash: String(hashes[row.versionId]), sourceRevision: row.sourceRevision };
}
function artifact(value: unknown, backend: string, scope: NumisEdgeScope, key: string, name: string): boolean {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value), root = new URL(backend);
    return url.origin === root.origin && !url.username && !url.password && !url.search && !url.hash && url.pathname === `/storage/v1/object/public/item-images/${scope.tenantId}/studio/${scope.userId}/coins/edge/${key}/${name}`;
  } catch { return false; }
}
export function validateNumisEdgeResult(value: unknown, backend: string, scope: NumisEdgeScope, production: NumisEdgeProduction, sourceHash: string, originalPath: string): Record<string, unknown> {
  const row = edgeRecord(value), quality = edgeRecord(row.quality), checks = edgeRecord(quality.checks), variants = edgeRecord(row.variants);
  const valid = ['ready','review'].includes(String(row.status)) && quality.method === 'pixelhoover' && quality.sourcePixelsOnly === true && row.sourceHash === sourceHash && row.originalPath === originalPath
    && row.engineVersion === production.versionId && row.engineBuildHash === production.buildHash && edgeHex(row.cacheKey) && edgeHex(row.processingInputHash) && typeof row.runId === 'string' && Boolean(row.runId)
    && ['archived-original', 'bounded-copy'].includes(String(row.inputMode)) && (row.inputMode !== 'archived-original' || row.processingInputHash === sourceHash)
    && ['sourceUnchanged', 'foregroundPresent', 'transparencyPresent', 'closeCrop'].every(key => checks[key] === true);
  if (!valid || !artifact(row.transparentUri, backend, scope, String(row.cacheKey), 'transparent.png') || !artifact(row.enhancedUri, backend, scope, String(row.cacheKey), 'presentation.png') || !artifact(row.maskUri, backend, scope, String(row.cacheKey), 'mask.png') || variants.transparentPng !== row.transparentUri || variants.whitePng !== row.enhancedUri) throw new Error('NumisEdge did not return a ready, production-verified coin cutout. Original retained; retry NumisEdge.');
  return { ...row, engineEndpoint: NUMIS_EDGE_FUNCTION, productionVerified: true, productionSourceRevision: production.sourceRevision };
}
/** Read persisted verified metadata without pinning a frontend algorithm/version. */
export function usableNumisEdge(value: unknown): boolean {
  const row = edgeRecord(value), quality = edgeRecord(row.quality), checks = edgeRecord(quality.checks);
  if (!(row.restored !== true && row.engineEndpoint === NUMIS_EDGE_FUNCTION && row.productionVerified === true && ['ready','review'].includes(String(row.status)) && quality.method === 'pixelhoover' && quality.sourcePixelsOnly === true
    && typeof row.engineVersion === 'string' && row.engineVersion && edgeHex(row.engineBuildHash) && edgeHex(row.sourceHash) && edgeHex(row.cacheKey)
    && typeof row.runId === 'string' && row.runId && typeof row.transparentUri === 'string' && typeof row.enhancedUri === 'string'
    && ['sourceUnchanged', 'foregroundPresent', 'transparencyPresent', 'closeCrop'].every(key => checks[key] === true))) return false;
  try {
    const transparent = new URL(String(row.transparentUri)), white = new URL(String(row.enhancedUri));
    // Persisted proof was minted only after exact backend/user/tenant checks above.
    return transparent.protocol === 'https:' && white.origin === transparent.origin && !transparent.username && !transparent.password && !white.username && !white.password && !transparent.search && !transparent.hash && !white.search && !white.hash && /\.png$/.test(transparent.pathname) && /\.png$/.test(white.pathname);
  } catch { return false; }
}

/** Human-confirmed evidence is distinct from production detector output. The backend revalidates proof on listing. */
export function usableManualPrecision(value:unknown):boolean{
 const r=edgeRecord(value),q=edgeRecord(r.quality),c=edgeRecord(q.checks),v=edgeRecord(r.variants);
 if(!(r.status==='ready'&&r.approved===true&&r.manualVerified===true&&r.engineEndpoint===NUMIS_EDGE_FUNCTION&&q.method==='manual-outline'&&q.sourcePixelsOnly===true&&q.presentationVersion==='precision-presentation-v1'&&edgeHex(r.cacheKey)&&edgeHex(r.sourceHash)&&typeof r.correctionId==='string'&&typeof r.originalUri==='string'&&typeof r.transparentUri==='string'&&typeof r.enhancedUri==='string'&&v.transparentPng===r.transparentUri&&v.whitePng===r.enhancedUri&&['sourceUnchanged','foregroundPresent','transparencyPresent','closeCrop'].every(k=>c[k]===true)))return false;
 try{const a=new URL(r.transparentUri),b=new URL(r.enhancedUri),o=new URL(r.originalUri);const root=a.pathname.slice(0,-'transparent.png'.length);return a.protocol==='https:'&&a.origin===b.origin&&a.origin===o.origin&&!a.search&&!a.hash&&!b.search&&!b.hash&&!a.username&&!b.username&&!a.password&&!b.password&&/^\/storage\/v1\/object\/public\/item-images\/[^/]+\/studio\/[^/]+\/coins\/precision\/[a-f0-9]{64}\/$/.test(root)&&root.endsWith('/'+r.cacheKey+'/')&&a.pathname===root+'transparent.png'&&b.pathname===root+'presentation.png';}catch{return false;}
}

