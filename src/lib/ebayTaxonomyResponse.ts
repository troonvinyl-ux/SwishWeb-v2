/** Normalize shared SWISH/eBay transport shapes without inventing ancestry or leaf status. */
export interface TaxonomyRow { id: string; name: string; categoryPath: string; isLeaf?: boolean; }
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const text = (value: unknown) => typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
const LEAF_KEYS = ['isLeaf', 'is_leaf', 'isLeafCategory', 'is_leaf_category', 'leafCategoryTreeNode', 'LeafCategory', 'leaf'];
/** A negative server flag always wins over a cached/alternate positive flag. */
export function taxonomyLeafFlag(...sources: Record<string, unknown>[]): boolean | undefined {
  const flags = sources.flatMap(source => LEAF_KEYS.map(key => source[key]));
  if (flags.some(flag => flag === false || flag === 'false')) return false;
  if (flags.some(flag => flag === true || flag === 'true')) return true;
  return undefined;
}
export function taxonomyPayload(value: unknown): Record<string, unknown> {
  const root = record(value);
  if (root.success === false || root.error) return root;
  const nested = record(root.data);
  return Object.keys(nested).length ? { ...root, ...nested } : root;
}
function pathNames(value: unknown): string[] {
  if (typeof value === 'string') return value.split(/\s*(?:>|»)\s*|\s+\/\s+/).filter(Boolean);
  if (!Array.isArray(value)) return [];
  return [...value].sort((a, b) => Number(record(a).categoryTreeNodeLevel || 0) - Number(record(b).categoryTreeNodeLevel || 0)).map(raw => {
    const row = record(raw), category = record(row.category);
    return text(typeof raw === 'string' ? raw : row.name ?? row.categoryName ?? row.category_name ?? category.categoryName ?? category.name);
  }).filter(Boolean);
}
export function normalizeTaxonomyRow(value: unknown): TaxonomyRow | null {
  const raw = record(value), node = record(raw.categoryTreeNode);
  const row: Record<string, unknown> = { ...node, ...raw };
  const category = Object.keys(record(raw.category)).length ? record(raw.category) : record(node.category);
  const id = text(row.id ?? row.categoryId ?? row.category_id ?? category.categoryId ?? category.id);
  const name = text(row.name ?? row.categoryName ?? row.category_name ?? category.categoryName ?? category.name);
  if (!/^[1-9]\d*$/.test(id) || !name) return null;
  const ancestry = row.categoryPath ?? row.category_path ?? row.fullPath ?? row.fullName ?? row.path ?? row.breadcrumb ?? row.breadcrumbs ?? row.ancestors ?? row.categoryTreeNodeAncestors ?? category.categoryPath ?? category.path;
  const parts = pathNames(ancestry);
  if (parts.length && parts[parts.length - 1].toLowerCase() !== name.toLowerCase()) parts.push(name);
  const flag = taxonomyLeafFlag(raw, node, category);
  return { id, name, categoryPath: parts.join(' > '), ...(flag !== undefined ? { isLeaf: flag } : {}) };
}
export function taxonomyRows(value: unknown, kind: 'suggestions' | 'children'): TaxonomyRow[] {
  const payload = taxonomyPayload(value), marketplace = payload.marketplaceId ?? payload.marketplace_id;
  if (payload.success === false || payload.error || marketplace && marketplace !== 'EBAY_GB') return [];
  const keys = kind === 'suggestions' ? ['suggestions', 'categorySuggestions', 'categories', 'results'] : ['children', 'categories', 'childCategoryTreeNodes', 'results'];
  const subtree = record(payload.categorySubtreeNode ?? payload.categorySubtree), tree = record(payload.categoryTree);
  const entries = Array.isArray(value) ? value : keys.map(key => payload[key]).find(Array.isArray) ?? subtree.childCategoryTreeNodes ?? record(payload.rootCategoryNode ?? tree.rootCategoryNode).childCategoryTreeNodes;
  return Array.isArray(entries) ? entries.flatMap(raw => { const row = normalizeTaxonomyRow(raw); return row ? [row] : []; }) : [];
}
export function validatedTaxonomyRow(value: unknown, original: TaxonomyRow): TaxonomyRow {
  const payload = taxonomyPayload(value), validation = record(payload.validation), marketplace = payload.marketplaceId ?? payload.marketplace_id;
  const category = record(payload.category ?? validation.category), node = record(payload.categoryTreeNode);
  const markets = [marketplace, validation.marketplaceId, validation.marketplace_id, category.marketplaceId, category.marketplace_id].filter(value => value != null && value !== '');
  const ids = [payload.id, payload.categoryId, payload.category_id, validation.id, validation.categoryId, validation.category_id, category.id, category.categoryId, category.category_id, record(node.category).categoryId].map(text).filter(Boolean);
  if (payload.success === false || payload.error || payload.valid === false || payload.isValid === false || validation.valid === false || original.isLeaf === false || markets.some(value => value !== 'EBAY_GB') || ids.some(id => id !== original.id) || taxonomyLeafFlag(payload, validation, category, node) === false) return { ...original, isLeaf: false };
  // Authoritative flags precede original metadata; a cached true never masks the validator's false.
  const authoritative: Record<string, unknown> = { ...validation, ...category, ...payload, category };
  const leaf = taxonomyLeafFlag(payload, validation, category, node);
  if (leaf !== undefined) authoritative.isLeaf = leaf;
  const suppliedId = text(authoritative.id ?? authoritative.categoryId ?? authoritative.category_id ?? category.categoryId ?? category.id);
  if (suppliedId && suppliedId !== original.id) return { ...original, isLeaf: false };
  const candidate = normalizeTaxonomyRow({ ...authoritative, id: original.id, name: text(authoritative.name ?? authoritative.categoryName ?? authoritative.category_name ?? category.name ?? category.categoryName ?? category.category_name) || original.name });
  if (!candidate) return original;
  return { ...original, ...candidate, categoryPath: candidate.categoryPath || original.categoryPath, isLeaf: candidate.isLeaf ?? original.isLeaf };
}
