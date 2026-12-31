import { coinCategoryRank, type CoinCategoryContext } from '@/lib/coinCategoryContext';
import { coinNavigationPriority } from '@/lib/coinCategoryNavigation';
import { readCategoryChildren, categoryTreeRow, CategoryTreeError } from '@/lib/categoryTreeTransport';
import { verifyListingCategory, CategoryVerificationError } from '@/lib/verifyListingCategory';
import type { TaxonomyRow } from '@/lib/ebayTaxonomyResponse';
import type { NumismaticKind } from '@/lib/coinCategoryPolicy';
import type { CategorySuggestion, CategoryLookupContext, InvokeCategory } from '@/lib/categoryLookup';
interface BrowseInput { tenantId: string; nicheId?: string; context: CoinCategoryContext; kind: NumismaticKind; invoke: InvokeCategory; lookupContext?: CategoryLookupContext; isCurrent?: () => boolean; onServiceError?: (message: string) => void; }
interface Branch { id: string | null; path: string[]; priority: number; }
/** Native SWISH tree fallback after failed suggestions. No fixed leaf IDs, mutations or AI calls. */
export async function browseCoinCategory(input: BrowseInput): Promise<CategorySuggestion | null> {
  if (!input.context.country && !input.context.tradition && !['token', 'medal', 'exonumia'].includes(input.kind)) return null;
  const queue: Branch[] = [{ id: null, path: [], priority: 0 }], visited = new Set<string>(), leaves = new Map<string, TaxonomyRow>();
  let requests = 0;
  const assertCurrent = () => { if (input.isCurrent?.() === false) throw new Error('Your workspace or category search changed. Retry from the active item.'); };
  const invoke: InvokeCategory = async (endpoint, body) => {
    assertCurrent(); requests++;
    const response = await input.invoke(endpoint, body);
    assertCurrent(); return response;
  };
  while (queue.length && requests < 12) {
    queue.sort((a, b) => b.priority - a.priority || a.path.length - b.path.length);
    const parent = queue.shift()!, key = parent.id || 'root';
    if (visited.has(key) || parent.path.length > 7) continue;
    visited.add(key);
    const rows = await readCategoryChildren({ tenantId: input.tenantId, nicheId: input.nicheId, parentId: parent.id, invoke, canRequest: () => requests < 12 }).catch((cause: unknown) => {
      if (!(cause instanceof CategoryTreeError)) throw cause;
      input.onServiceError?.(cause.message); return [];
    });
    for (const raw of rows) {
      const row = categoryTreeRow(raw, parent.path), priority = coinNavigationPriority(row, input.context, input.kind, !parent.path.length);
      if (priority === null) continue;
      if (row.isLeaf === true) leaves.set(row.id, row);
      else queue.push({ id: row.id, path: row.categoryPath.split(' > '), priority });
    }
    // Prefer an identified-country/tradition leaf over generic Other; inspect remaining equally relevant branches.
    const best = Math.max(0, ...[...leaves.values()].map(row => coinCategoryRank({ ...row }, input.context)));
    if (best >= 40 && !queue.some(branch => branch.priority >= 60)) break;
  }
  const ranked = [...leaves.values()].sort((a, b) => coinCategoryRank({ ...b }, input.context) - coinCategoryRank({ ...a }, input.context));
  if (!ranked.length || ranked.length > 1 && coinCategoryRank({ ...ranked[0] }, input.context) === coinCategoryRank({ ...ranked[1] }, input.context)) return null;
  const context = { ...input.lookupContext, nicheId: input.nicheId || 'coins', isCurrent: input.isCurrent };
  const selected = await verifyListingCategory(input.tenantId, ranked[0], invoke, context).catch((cause: unknown) => {
    if (!(cause instanceof CategoryVerificationError)) throw cause;
    input.onServiceError?.(cause.message); return null;
  });
  if (selected) console.log('[SWISH category] Native tree selected', { country: input.context.country, categoryId: selected.id, requests });
  return selected;
}

