import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const ts = createRequire(import.meta.url)('typescript');
test('NumisEdge frontend integration transpiles without syntax diagnostics', () => {
  const files = ['src/lib/numisEdge.ts', 'src/lib/numisEdgeContract.ts', 'src/lib/numisEdgeOriginal.ts', 'src/lib/numisEdgeInput.ts', 'src/lib/numisEdgePng.ts', 'src/lib/prepareListingCoinUpload.ts', 'src/lib/itemPhotos.ts', 'src/lib/itemStudio.ts', 'src/lib/coinStudioPair.ts', 'src/lib/coinStudioContract.ts', 'src/lib/coinStudioPersistence.ts', 'src/lib/quickCaptureFlow.ts', 'src/lib/listingEditorMetadata.ts', 'src/types/capture.ts', 'src/hooks/useCoinPhotoPreparation.ts', 'src/hooks/useItemStudio.ts', 'src/hooks/useListingCoinPhotoPreparation.ts', 'src/hooks/useListingPhotoUploads.ts', 'src/hooks/useListingEditorDraft.ts', 'src/components/features/CoinPresentation.tsx', 'src/components/features/ItemPhotoGallery.tsx', 'src/components/features/ListingCoinPhotoPreparation.tsx', 'src/components/features/ListingEditorPhotos.tsx', 'src/components/features/ListingPhotoLightbox.tsx', 'src/components/features/ListingReadySummary.tsx', 'src/pages/ListingEditor.tsx', 'src/pages/Identify.tsx'];
  for (const file of files) {
    const output = ts.transpileModule(readFileSync(file, 'utf8'), { fileName: file, reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX } });
    assert.deepEqual(output.diagnostics?.filter(d => d.category === ts.DiagnosticCategory.Error) || [], [], file);
  }
});
