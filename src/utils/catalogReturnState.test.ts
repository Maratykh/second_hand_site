import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearCatalogReturnSnapshot,
  mergeCatalogReturnScroll,
  readCatalogReturnSnapshot,
  saveCatalogReturnSnapshot,
} from './catalogReturnState';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

test('mergeCatalogReturnScroll preserves category, subcategory, sizes, search, and scrollY', () => {
  const storage = createMemoryStorage();
  saveCatalogReturnSnapshot(
    {
      hash: '/catalog',
      scrollY: 1240,
      visibleLimit: 96,
      category: 'all',
      categories: ['jackets', 'sport_pants'],
      subCategory: 'all',
      sizeMode: 'clothing',
      selectedSizes: ['L', 'XL'],
      minPrice: '40',
      maxPrice: '120',
      search: 'nike',
      sort: 'price-asc',
      stockFilter: 'inStock',
    },
    storage
  );

  // Simulate App.tsx navigate hook running right after CatalogPage.handleSelectProduct
  mergeCatalogReturnScroll('/catalog', 1240, storage);

  const restored = readCatalogReturnSnapshot('/catalog', storage);
  assert.ok(restored);
  assert.equal(restored.category, 'all');
  assert.deepEqual(restored.categories, ['jackets', 'sport_pants']);
  assert.equal(restored.subCategory, 'all');
  assert.deepEqual(restored.selectedSizes, ['L', 'XL']);
  assert.equal(restored.minPrice, '40');
  assert.equal(restored.maxPrice, '120');
  assert.equal(restored.search, 'nike');
  assert.equal(restored.sort, 'price-asc');
  assert.equal(restored.visibleLimit, 96);
  assert.equal(restored.scrollY, 1240);

  clearCatalogReturnSnapshot(storage);
  assert.equal(readCatalogReturnSnapshot('/catalog', storage), null);
});
