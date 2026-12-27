// Synthetic production-proof metadata used only in local regression tests.
export function numisEdgeFace(originalUri, side, patch={}) {
 const key = (side === 'obverse' ? 'b' : 'c').repeat(64);
 const root = 'https://example.test/studio/' + side;
 return { originalUri, side, status: 'ready', version: 'numisedge-fixture', engineEndpoint: 'swish-edge-remove-background', productionVerified: true, engineVersion: 'fixture-production', engineBuildHash: 'd'.repeat(64), sourceHash: key, cacheKey: key, runId: 'fixture-' + side, pairKey: 'a'.repeat(64), presentationVersion: 'coin-white-centered-v2-fill-canvas', enhancedUri: root + '.png', transparentUri: root + '-transparent.png', maskUri: root+'-mask.png', quality: { method:'pixelhoover', sourcePixelsOnly:true, checks:{sourceUnchanged:true,foregroundPresent:true,transparencyPresent:true,closeCrop:true} }, ...patch };
}
