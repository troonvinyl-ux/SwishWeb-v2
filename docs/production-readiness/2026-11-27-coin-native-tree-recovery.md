# Native coin category-tree recovery — 2026-11-27

## Report and evidence

The seller's screenshot retains Publications, category ID 548, with no replacement found. Live Preview returned no network requests. Builder Cloud logs could not find `swish-ebay-category`; a read-only identity query found no category cache/listing tables there. The application remains bound to the separate authoritative SWISH backend in `src/lib/supabase.ts`; no backend binding, seller records or schemas were changed.

Code inspection found that `lookupListingCategory` exhausts two title/country searches against the two existing service endpoints and throws. Its previously created category browser had no caller. That browser also refused ancient coins and excluded British parents for India. Blocking Publications alone could therefore leave an identified coin with no usable recovery workflow.

The native source was inspected through `services/listingEditorService.ts` and `services/quickListService.ts`. Native lookup uses `swish-ebay-category/get_category_suggestions`, followed by live `get_category_aspects`. The existing category-service route documentation includes `get_category_children`. The source retrieval was truncated before the complete tree handler; exact authenticated production responses are not claimed.

## Implementation

- Keep matching normal suggestions and selected-ID requirements on their existing fast path.
- When no matching leaf is returned, use the existing SWISH `get_category_children` routes, not another provider or AI resolver. Traverse at most 12 child requests, protect against cycles, and accept only service-returned numeric IDs.
- Root zero/null are navigation sentinels only. Root IDs are never used as listing category IDs. All actual branch and leaf IDs come from the service.
- Allow a British navigation parent to contain an Indian child; do not reinterpret a British-only leaf as India. Support ancient issuing-tradition navigation. Retain country/date, single-versus-lot, object-kind and Publications/accessory safeguards.
- Preserve the hierarchy discovered during navigation and verify the selected exact ID through live requirements before applying it. Conflicting IDs, foreign marketplaces and explicit non-leaf flags are rejected.
- Do not automatically choose between equally ranked country leaves. Expose **Browse eBay coin categories** in the existing editor so the seller can navigate and select a verified leaf. The browser is opt-in and uses React Query with scoped query keys and explicit error/retry states.
- Apply successful selections only to the current local draft. Keep seller copy, attribution, prices and photos; reset only category-dependent condition/specifics, preserving supported coin identity specifics. No save, new draft or publish is triggered by category lookup.
- Browser requests verify the existing signed-in tenant/niche before and after calls, have a 12-second request deadline, and reject stale editor scopes. Claimed/live publications remain protected.
- Treat 548 as the specifically reported EBAY_GB Publications exclusion, never a destination fallback, even if a local label is misleading.
- Show tree-search progress and preserve service failures. Increment the category lookup version for clean reopened drafts/checkpoints.

## Verification status

Added `coin-native-tree-recovery.test.mjs` and `coin-category-browser.test.mjs` covering Publications-only suggestions, British/Indian navigation, Russian date branches, ancient branches, ambiguous leaves, live verification failures, raw subtree/root responses, authorization/scope protection, read-only browser selection and bounded cycles. Updated relevant legacy assertions for the new native-tree fallback and browser dependency.

These tests, TypeScript checking, build, production deployment and authenticated eBay acceptance were **not executed**: no command runner or authenticated production session was available.

```sh
node --test scripts/test/coin-native-tree-recovery.test.mjs scripts/test/coin-category-browser.test.mjs scripts/test/coin-category-tree-fallback.test.mjs scripts/test/coin-category-leaf-proof.test.mjs scripts/test/coin-publications-category.test.mjs scripts/test/coin-publications-submission.test.mjs scripts/test/coin-category-manual-search.test.mjs scripts/test/coin-category-editor.test.mjs scripts/test/coin-category-reopen.test.mjs scripts/test/shared-category-syntax.test.mjs
npx tsc --noEmit -p tsconfig.app.json
npm run build
```

After deployment, reopen the same unresolved draft. Confirm automatic country-leaf recovery or use Browse eBay coin categories, then confirm the live condition/specifics and save the same draft. Capture the authenticated tree response if the browser itself returns no branches; that would need verification on the authoritative SWISH service rather than another frontend filter. Do not create or republish an item to test category lookup. Existing live listings are untouched.
