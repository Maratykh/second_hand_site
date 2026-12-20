import type { ProductCategory, ProductSize } from '../types/store';

export const CATALOG_RETURN_STORAGE_KEY = 'lavka_catalog_return_v1';

export interface CatalogReturnSnapshot {
  hash: string;
  scrollY?: number;
  visibleLimit?: number;
  category?: ProductCategory | 'all';
  categories?: ProductCategory[];
  subCategory?: string;
  sizeMode?: 'clothing' | 'shoes' | 'jeans';
  selectedSizes?: ProductSize[];
  minPrice?: string;
  maxPrice?: string;
  search?: string;
  sort?: 'newest' | 'price-asc' | 'price-desc';
  stockFilter?: 'all' | 'inStock' | 'sold';
}

export function normalizeCatalogHash(rawHash?: string): string {
  if (rawHash && rawHash.trim()) return rawHash.trim();
  if (typeof window === 'undefined') return '/catalog';
  return `${window.location.pathname}${window.location.search}` || '/catalog';
}

export function saveCatalogReturnSnapshot(snapshot: CatalogReturnSnapshot, storage?: Storage): void {
  const target = storage ?? (typeof window !== 'undefined' ? window.sessionStorage : undefined);
  if (!target) return;
  try {
    target.setItem(
      CATALOG_RETURN_STORAGE_KEY,
      JSON.stringify({
        ...snapshot,
        hash: normalizeCatalogHash(snapshot.hash),
      })
    );
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function readCatalogReturnSnapshot(expectedHash?: string, storage?: Storage): CatalogReturnSnapshot | null {
  const target = storage ?? (typeof window !== 'undefined' ? window.sessionStorage : undefined);
  if (!target) return null;
  try {
    const raw = target.getItem(CATALOG_RETURN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CatalogReturnSnapshot> | null;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.hash !== 'string') return null;
    if (expectedHash && parsed.hash !== normalizeCatalogHash(expectedHash)) return null;
    return parsed as CatalogReturnSnapshot;
  } catch {
    return null;
  }
}

/**
 * Updates scrollY / hash without erasing filter fields already saved by CatalogPage.
 */
export function mergeCatalogReturnScroll(currentHash: string, scrollY: number, storage?: Storage): void {
  const normalizedHash = normalizeCatalogHash(currentHash);
  const existing = readCatalogReturnSnapshot(normalizedHash, storage);
  saveCatalogReturnSnapshot(
    {
      ...(existing ?? { hash: normalizedHash }),
      hash: normalizedHash,
      scrollY: typeof existing?.scrollY === 'number' && existing.scrollY > 0 ? existing.scrollY : scrollY,
    },
    storage
  );
}

export function clearCatalogReturnSnapshot(storage?: Storage): void {
  const target = storage ?? (typeof window !== 'undefined' ? window.sessionStorage : undefined);
  if (!target) return;
  try {
    target.removeItem(CATALOG_RETURN_STORAGE_KEY);
  } catch {
    // Ignore storage failures
  }
}
