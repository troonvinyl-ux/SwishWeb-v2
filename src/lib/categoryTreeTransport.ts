import { taxonomyPayload, taxonomyRows, type TaxonomyRow } from '@/lib/ebayTaxonomyResponse';
import type { InvokeCategory } from '@/lib/categoryLookup';
export class CategoryTreeError extends Error { constructor(message: string) { super(message); this.name = 'CategoryTreeError'; } }
interface ChildrenInput { tenantId: string; nicheId?: string; parentId: string | null; invoke: InvokeCategory; canRequest?: () => boolean; }
/** Read only the existing SWISH tree routes. Zero/null are root sentinels, never listing IDs. */
export async function readCategoryChildren(input: ChildrenInput): Promise<TaxonomyRow[]> {
  const failures: string[] = [];
  for (const parentId of input.parentId ? [input.parentId] : ['0', null]) {
    for (const endpoint of ['swish-ebay-category', 'swish-ebay-list']) {
      if (input.canRequest?.() === false) return [];
      const result = await input.invoke(endpoint, { route: 'get_category_children', tenantId: input.tenantId, ...(input.nicheId ? { nicheId: input.nicheId } : {}), parentId });
      if (result.error?.status === 401 || result.error?.status === 403) throw new Error(result.error.displayMessage || result.error.message);
      const payload = taxonomyPayload(result.data);
      if (result.error || payload.success === false || payload.error) {
        failures.push(result.error?.displayMessage || result.error?.message || String(payload.error || 'The eBay category tree is unavailable.')); continue;
      }
      const rows = taxonomyRows(result.data, 'children');
      if (rows.length) return rows;
    }
  }
  if (failures.length) throw new CategoryTreeError(failures[0]);
  return [];
}
/** Carry navigation ancestry from the service, not from coin titles or guessed category IDs. */
export function categoryTreeRow(row: TaxonomyRow, trail: string[]): TaxonomyRow {
  const browsed = [...trail, row.name].join(' > ');
  const hasFullPath = row.categoryPath.includes(' > ') && (!trail.length || row.categoryPath.toLowerCase().startsWith(trail[0].toLowerCase() + ' > '));
  return { ...row, categoryPath: hasFullPath ? row.categoryPath : browsed };
}

