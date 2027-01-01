# NumisEdge listing photo compatibility — 28 December 2026

## Root cause

The web listing photo picker uses `itemPhotos()` and `usableNumisEdge()` to display verified transparent and white PNGs stored in `_smart_studio_images`. `saveSharedListingEditor()` sends the selection to the canonical `swish_save_listing_editor` RPC. Native SWISH main (`b5040fe2a714559595ae1afa0dc772bb06ff1879`) defines its photo predicate in `supabase/migrations/20261107_clean_listing_photo_guard.sql`, replaced by `20261110_backgrounderase_server_pipeline.sql`. The latter permits original `items.media` URLs and legacy BackgroundErase presentations, not the new `pixelhoover`/NumisEdge variants. The error is emitted before marketplace submission. The native publisher also has a separate photo eligibility check in `_shared/smartStudio.ts` and `swish-ebay-list/index.ts`; SQL acceptance alone would not prove publishability.

## Web compatibility repair

- The picker asks the existing, read-only `swish_listing_photo_allowed` predicate about verified NumisEdge candidates. Rejected variants remain visible as inventory images, but cannot be newly selected for listing; the listing button is gated when a rejected variant is selected. Save and clean-draft publish both recheck the predicate rather than relying on cached UI results.
- A seller can explicitly choose **Use saved original photos** to recover only the selected faces, in the same order, without duplicate variants. No automatic substitution, image mutation, new stock row, new listing or marketplace call occurs on recovery.
- Original and prepared images remain distinct. The atomic RPC, shared eBay publisher, tenant scope, provenance checks, publication claims and canonical inventory remain unchanged. A missing or failing predicate fails closed for prepared images; originals remain available.

## Verification and deployment boundary

The new tests simulate the old and compatible predicate, reject unrelated or unverified recovery candidates, test the actual atomic-save entry point and verify that both original and prepared metadata are retained. No live RPC, eBay submission, OnSpace deployment, migration or paid service was invoked during development. Local TypeScript, build, lint (warnings only), niche-map and focused regressions passed. The baseline full suite had 24 failures before this change; those are separate release blockers, not waived by this repair.

The compatibility path is deliberately not a backend expansion. Full NumisEdge marketplace support requires a coordinated change in SWISH main to the SQL predicate and the shared publication eligibility/provenance checks, with a versioned migration, live validation and approved deployment to the existing OnSpace backend. Do not publish by relabelling derivatives as originals or bypassing the atomic guard.

## 2027-01-01: saved-photo validation repair (NP045 report)
The photo picker now permits selection of technically eligible updated/previously checked variants even after a cached rejection. Retry photo validation rereads the item's current proof metadata without clearing unsaved choices. The new read-only `swish_listing_photo_eligibility` RPC reads the actual stored item under tenant RLS; older clients still use the existing predicate. Draft save and clean-draft publication always recheck and fail closed. The shared atomic save stores the exact ordered `ebay_listing_media` as explicit seller approval; no original references are changed. Deploy SWISH's existing December 30 approval migrations (if absent), then `20270101001000_listing_photo_validator_reconcile.sql` and updated `swish-ebay-list` with dependencies, then sync/publish Web v2. The reconciliation protects evidence and reestablishes both proof branches if overwritten by an older guard. No OnSpace call or real eBay submission was made; NP045's actual stored proof/history needs read-only verification after deployment.
