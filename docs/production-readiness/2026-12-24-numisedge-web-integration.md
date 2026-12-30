# SwishFlip Numis — shared NumisEdge frontend integration

Date: 2026-12-24

## Delivery status

Frontend integration implemented in this SwishFlip workspace. **Not a verified production release.** No NumisPath files, shared backend functions, engine algorithms, production settings, database schema or credentials were modified. No new backend, Edge Function or segmentation engine was created.

| Evidence | Result this session |
| --- | --- |
| SWISH production contract source inspection | Completed using public SWISH source and integration documentation |
| NumisPath adapter inspection (read-only) | Completed; `src/lib/sharedEdgeCoin.ts` references the same SWISH endpoint |
| Frontend integration and regression test code | Added/updated |
| Tests, TypeScript, build and lint execution | Not run; no shell/test runner available |
| Actual coin photographs processed | **0**; no attached test photographs or authenticated browser execution available |
| Authenticated production status/processing call | Not performed |
| Active deployed configuration | Not independently verified |
| Saved real PNG/inventory/listing readback | Not performed |
| Identical-photo NumisPath benchmark comparison | Not performed; no benchmark originals/results supplied |
| GitHub commit/hash/push | Not performed; no GitHub write or terminal capability |
| Production deployment/URL verification | Not performed; no publishing/deployment tool available |

Workspace changes can take effect in the editor preview. This is not proof of a commit, a successful build or production publication.

The latest retrieved SWISH verification record is dated **2026-12-20** and reports `productionEnabled:false`, `actualProcessingRuns:0`, no benchmark originals, and deployment not independently verified. This is historical source evidence, **not a live check on 2026-12-24**. The frontend intentionally retains originals if the deployed endpoint is absent/disabled or returns review/failure; it must not activate the production engine or route around authorization.

## Exact configured shared endpoint

`POST https://iwgaqieyoahmcjfziwga.backend.onspace.ai/functions/v1/swish-edge-remove-background`

Invoked through SwishFlip's existing singleton client and `callEdgeFunction`/`client.functions.invoke`. No second client, account or provider key was added. This is the existing main SWISH backend configured in `src/lib/supabase.ts`; it is not the separate Cloud backend attached to the website editor's provisioning context. No SQL or backend log tools were used to pretend to inspect the main backend through that unrelated attachment.

### Authentication and module contract

- Existing SWISH session JWT in `Authorization: Bearer <session.access_token>`; existing public project key in `apikey`, handled by the existing client.
- Verify the existing entitled `coins` module using `verifyModuleScope`. Existing navigation/module activation retains its `swish_open_module` protocol.
- Server checks current module, tenant membership, niche entitlement and photography quota. No client entitlement grant or quota bypass.
- 401/402/403/429 and all other failures stop processing; no legacy/local retry.

### Production request sequence

1. Inspect the original attached to the same tenant/item.
2. Call the SAME endpoint with `{route:'status'}` and require `enabled:true`, `built:true`, `versionId`, `sourceRevision`, and a valid `buildHashes[versionId]`.
3. Download the unchanged JPEG/PNG original and archive identical bytes in existing private bucket `swish-edge-originals` at `<userId>/<tenantId>/<raw-file-sha256>.jpg` or `.png`, with `upsert:false`. Read back and compare raw-byte SHA-256. No bucket or policy is created.
4. Produce only a transport copy: browser-decoded/EXIF-oriented JPEG, maximum 1600px longest side, JPEG quality 0.9, at most 3,000,000 encoded characters. This matches the inspected NumisPath shared adapter. This is not masking, rim tracing or a second image engine. The server independently prefers supported archived originals and selects `archived-original` versus `bounded-copy`.
5. Invoke the shared production endpoint with **only** `{tenantId,nicheId:'coins',originalPath,imageDataUrl}`. No `engine`, `versionId`, experimental route, segmentation parameter or client-side production override.
6. Require a ready response on the status-selected version AND build hash; validate source hash, immutable original path, processing input hash/mode, run ID, cache key and quality checks.
7. Validate exact original-scope output URLs, fetch the transparent PNG, inspect PNG header/dimensions and read its alpha to confirm foreground/transparency. The alpha read does not change, segment or save pixels.
8. Merge returned metadata into existing item attributes using tenant/specialist/version guards and readback. Never replace original media in the processor.

### Accepted response

- `status:'ready'`; `review` never replaces the original.
- `engineVersion`, `engineBuildHash`, `runId`, `sourceHash`, `processingInputHash`, `inputMode`, `cacheKey`, `originalPath`.
- `transparentUri` / `variants.transparentPng` for transparent preview and selection.
- `enhancedUri` / `variants.whitePng` for the server-produced white eBay variant.
- `maskUri`, other server variants and warnings retained as metadata.
- `quality.method:'pixelhoover'`, `quality.sourcePixelsOnly:true` and checks `sourceUnchanged`, `foregroundPresent`, `transparencyPresent`, `closeCrop` all true.
- The historical `version:'backgrounderase-3.0.0'` envelope is not an algorithm selector and is not used to claim the old BackgroundErase provider ran.

The frontend checks the server-selected production proof each new processing operation. It does not pin a production version or source revision. Approved Learning Lab updates therefore apply to subsequent processing/reprocessing without a frontend setting change, provided the shared contract remains compatible. Historical stored outputs are not silently reprocessed or claimed to belong to a newer build.

**Integrity qualification:** supported originals are sampled directly by the shared server. For `bounded-copy`, the engine samples a resized/re-encoded photographic copy; this is not byte-for-byte equivalence to a high-resolution sensor photograph. The original bytes are independently retained. No synthetic coin detail or colour enhancement is introduced by this integration. Accurate rims, cast-shadow removal and irregular outlines remain responsibilities of the unchanged shared engine and require real-photo verification, not frontend assurances.

## Workflow coverage / obsolete implementations replaced

| SwishFlip path | Integration |
| --- | --- |
| Coin scanner/device camera/gallery capture | Existing capture UI/identification retained. After original media are saved, `useCoinPhotoPreparation` and quick capture call shared NumisEdge. Scanner upload order is obverse/reverse first and saved paths are immutable content-addressed copies. |
| Rapid coin and normal quick capture | Existing item/draft path retained. Old coin-studio checkpoints without the shared endpoint marker are replaced by one NumisEdge preparation attempt, not a new draft or publisher. |
| Both faces | Sequential processing and persisted readback; a paired success requires both ready outputs on one production version/build. No mixed-engine or failed-second-face success. |
| Inventory processing/reprocessing | Same gallery/navigation; shared NumisEdge prepare/retry replaces old crop-canvas actions. Transparent PNG uses containment/checkerboard without flattening. |
| Listing gallery uploads | Original uploaded and attached to the existing coin; shared processing selects transparent PNG and exposes white variant. Failure leaves original selected and offers retry. |
| Coin image editing | Coin reprocess action uses the shared engine against the linked original; local brightness/contrast export is not used for Numis. Other niche editors remain on their original path. |
| eBay photo preparation | Transparent/white server outputs are selectable with existing save/preflight/publish workflow. No new eBay publisher; no live listing automatically changed. |
| Legacy saved coin image choices | Obsolete derivative selections recover the attached original, preserving empty selections, omissions and order. Retry uses NumisEdge, never the old provider. |
| Non-Numis niches | Existing `swish-coin-image-enhance` call is retained ONLY in the non-coins branch, with its existing transport/editor. |

Disconnected for Numis: legacy BackgroundErase gateway invocation, fixed 1600px/8% crop-canvas acceptance, Coin Snap provider-specific pair validation, legacy presentation automatic selection and local colour-edit export. Existing non-Numis constants/readers and dormant historical backend extension files remain untouched where needed for compatibility; none is used as a Numis processing fallback. No legacy backend route was deleted, because this is a frontend-only integration and other niches still use the existing gateway.

## Application files changed

New:
- `src/lib/numisEdge.ts`
- `src/lib/numisEdgeContract.ts`
- `src/lib/numisEdgeOriginal.ts`
- `src/lib/numisEdgeInput.ts`
- `src/lib/numisEdgePng.ts`
- `src/lib/prepareListingCoinUpload.ts`

Modified:
- `src/lib/itemStudio.ts`
- `src/lib/itemPhotos.ts`
- `src/lib/coinStudioPair.ts`
- `src/lib/coinStudioContract.ts`
- `src/lib/coinStudioPersistence.ts`
- `src/lib/quickCaptureFlow.ts`
- `src/lib/listingEditorMetadata.ts`
- `src/types/capture.ts`
- `src/hooks/useCoinPhotoPreparation.ts`
- `src/hooks/useItemStudio.ts`
- `src/hooks/useListingCoinPhotoPreparation.ts`
- `src/hooks/useListingPhotoUploads.ts`
- `src/hooks/useListingEditorDraft.ts`
- `src/components/features/CoinPresentation.tsx`
- `src/components/features/ItemPhotoGallery.tsx`
- `src/components/features/ListingCoinPhotoPreparation.tsx`
- `src/components/features/ListingEditorPhotos.tsx`
- `src/components/features/ListingPhotoLightbox.tsx`
- `src/components/features/ListingReadySummary.tsx`
- `src/pages/ListingEditor.tsx`
- `src/pages/Identify.tsx`
- `src/index.css`

Tests added:
- `scripts/test/lib/numis-edge-fixtures.mjs`
- `scripts/test/numis-edge-contract.test.mjs`
- `scripts/test/numis-edge-original.test.mjs`
- `scripts/test/numis-edge-integration.test.mjs`
- `scripts/test/numis-edge-niche-routing.test.mjs`
- `scripts/test/numis-edge-photo-selection.test.mjs`
- `scripts/test/numis-edge-syntax.test.mjs`
- `scripts/test/numis-edge-draft-recovery.test.mjs`
- `scripts/test/numis-edge-png.test.mjs`
- `scripts/test/numis-edge-listing-uploads.test.mjs`
- `scripts/test/numis-edge-pair-build.test.mjs`

Tests updated:
- `scripts/test/coin-studio-client.test.mjs`
- `scripts/test/coin-studio-contract.test.mjs`
- `scripts/test/coin-studio-persistence.test.mjs`
- `scripts/test/item-detail-studio.test.mjs`
- `scripts/test/coin-photo-editor-recovery.test.mjs`
- `scripts/test/coin-studio-workflow.test.mjs`

All synthetic fixtures/mocked HTTP/decoder tests are explicitly not real photographic acceptance evidence.

## Required execution and release steps (not performed)

Run with the existing platform-managed dependencies:

```sh
node --test scripts/test/numis-edge-*.test.mjs
node --test scripts/test/*.test.mjs
npx tsc --noEmit -p tsconfig.app.json
npm run build
npm run lint
```

Use an authenticated, entitled SwishFlip coin session and supplied physical coin images:

1. Capture/upload identical obverse and reverse originals, including worn/holed/non-circular specimens.
2. Inspect network requests to confirm the exact endpoint; record status `versionId` and build hash and each face's `engineVersion`, `engineBuildHash`, `runId`, `inputMode` and source hash.
3. Verify original archive byte hashes, transparent alpha/rims/shadow removal and white variant; no generated replacements.
4. Open the same inventory item and draft; verify original media unchanged, metadata persisted, both variants selectable, and save/readback works without publishing.
5. Verify explicit selection omissions/empty selection, old derivative recovery, scope changes and failure/disabled/quota retry behavior.
6. Check a representative other niche's upload/edit/listing flow uses its original gateway.
7. Compare identical original hashes and same production build with NumisPath benchmark outputs if provided; bounded-copy platform decoding may need separate analysis rather than an unsupported exact-PNG parity claim.
8. Only after successful tests, use the existing GitHub connection to commit/push and review CI, then the existing approved publishing process/OnSpace Publish. Existing GitHub release workflow produces an approval candidate; it explicitly does not deploy.
9. Verify the actual published URL and scanner there. Record commit hash, deployment ID and measured photographic results. No engine activation/settings change is part of this frontend task.

## Read-only authoritative sources inspected

- https://raw.githubusercontent.com/troonvinyl-ux/SWISH/main/supabase/functions/swish-edge-remove-background/index.ts
- https://raw.githubusercontent.com/troonvinyl-ux/SWISH/main/supabase/functions/_shared/swishEdgeAuthorization.ts
- https://raw.githubusercontent.com/troonvinyl-ux/SWISH/main/supabase/functions/_shared/swishEdgeStorage.ts
- https://raw.githubusercontent.com/troonvinyl-ux/SWISH/main/supabase/functions/_shared/swishEdgeInput.ts
- https://raw.githubusercontent.com/troonvinyl-ux/SWISH/main/docs/production/SWISH_EDGE_INTEGRATION_CONTRACT.md
- https://raw.githubusercontent.com/troonvinyl-ux/SWISH/main/docs/production/swish-edge-verification.json
- https://raw.githubusercontent.com/troonvinyl-ux/NumisPath/main/src/lib/sharedEdgeCoin.ts

Where the older shared documentation suggests legacy rollback, this implementation follows the user's explicit instruction instead: **retain the original and retry the shared engine; never use an older/local algorithm**.
