import React, { useMemo, useState } from 'react';
import { ArrowUpDown, CheckCircle2, Clock, CornerDownRight, GripVertical, MessageCircle, RotateCcw, Search, ShoppingBag, SlidersHorizontal, X, XCircle } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { ProductCategory, ProductSize } from '../types/store';
import { BRAND_INFO, CATEGORY_LABELS, CATEGORY_SUBCATEGORIES, CLOTHING_SIZES, JEANS_SIZE_FILTERS, matchesProductSubCategory, PRODUCT_CATEGORIES, SHOE_SIZES } from '../types/store';
import { CurrencyToggle } from '../components/CurrencyToggle';
import { ProductCard } from '../components/ProductCard';
import { buildCartOrderMessage, buildCartOrderTelegramUrl, BYN_TO_RUB_RATE, convertPrice, copyTextQuietly, extractWaistNumber, formatPrice, matchesSizeFilter } from '../utils/storeLogic';
import {
  clearCatalogReturnSnapshot,
  normalizeCatalogHash,
  readCatalogReturnSnapshot,
  saveCatalogReturnSnapshot,
  type CatalogReturnSnapshot,
} from '../utils/catalogReturnState';
import type { AppRoute } from '../components/Header';

interface CatalogPageProps {
  initialCategory?: string;
  initialSearch?: string;
  initialInStock?: boolean;
  initialSaleOnly?: boolean;
  onNavigate: (route: AppRoute) => void;
}

export const CatalogPage: React.FC<CatalogPageProps> = ({
  initialCategory,
  initialSearch = '',
  initialInStock,
  initialSaleOnly = false,
  onNavigate,
}) => {
  const { products, productsLoading, fittingIds, fittingNotes, isAdmin, currency, customSortOrder, saveCatalogOrder, saleSettings, saleActive, trackAnalyticsEvent } = useStore();
  const [saleOnly, setSaleOnly] = useState<boolean>(Boolean(initialSaleOnly && saleActive));
  const [selectedSaleTier, setSelectedSaleTier] = useState<number | null>(null);

  const validInitialCat: ProductCategory | 'all' = PRODUCT_CATEGORIES.some(
    (c) => c.key === initialCategory
  )
    ? (initialCategory as ProductCategory)
    : 'all';

  const [savedCatalogSnapshot] = useState<CatalogReturnSnapshot | null>(() => {
    const curHash = normalizeCatalogHash();
    return readCatalogReturnSnapshot(curHash);
  });

  const savedCategories: ProductCategory[] | undefined = Array.isArray(savedCatalogSnapshot?.categories)
    ? savedCatalogSnapshot.categories.filter((c): c is ProductCategory =>
        PRODUCT_CATEGORIES.some((pc) => pc.key === c)
      )
    : savedCatalogSnapshot?.category &&
      PRODUCT_CATEGORIES.some((c) => c.key === savedCatalogSnapshot.category)
    ? [savedCatalogSnapshot.category as ProductCategory]
    : undefined;

  const [selectedCategories, setSelectedCategories] = useState<ProductCategory[]>(
    savedCategories ?? (validInitialCat !== 'all' ? [validInitialCat] : [])
  );
  const singleCategory: ProductCategory | null =
    selectedCategories.length === 1 ? selectedCategories[0] : null;
  const [subCategory, setSubCategory] = useState<string>(savedCatalogSnapshot?.subCategory || 'all');
  const [sizeMode, setSizeMode] = useState<'clothing' | 'shoes' | 'jeans'>(() => {
    if (savedCatalogSnapshot?.sizeMode) return savedCatalogSnapshot.sizeMode;
    const initCats = savedCategories ?? (validInitialCat !== 'all' ? [validInitialCat] : []);
    if (initCats.length === 1 && initCats[0] === 'shoes') return 'shoes';
    if (initCats.length === 1 && initCats[0] === 'pants') return 'jeans';
    return 'clothing';
  });
  const [selectedSizes, setSelectedSizes] = useState<ProductSize[]>(
    Array.isArray(savedCatalogSnapshot?.selectedSizes) ? savedCatalogSnapshot.selectedSizes : []
  );
  const [minPrice, setMinPrice] = useState<string>(savedCatalogSnapshot?.minPrice || '');
  const [maxPrice, setMaxPrice] = useState<string>(savedCatalogSnapshot?.maxPrice || '');
  const [search, setSearch] = useState(savedCatalogSnapshot?.search ?? initialSearch);
  const [sort, setSort] = useState<'newest' | 'price-asc' | 'price-desc'>(
    savedCatalogSnapshot?.sort || 'newest'
  );
  const [stockFilter, setStockFilter] = useState<'all' | 'inStock' | 'sold'>(
    savedCatalogSnapshot?.stockFilter ?? (isAdmin && initialInStock === false ? 'all' : 'inStock')
  );
  const effectiveStockFilter: 'all' | 'inStock' | 'sold' = isAdmin ? stockFilter : 'inStock';

  const catalogCacheKey = useMemo(() => {
    const hash = typeof window !== 'undefined' ? (`${window.location.pathname}${window.location.search}` || '/catalog') : '/catalog';
    return `lavka_cat_limit_${hash}`;
  }, []);

  const [visibleLimit, setVisibleLimit] = useState<number>(() => {
    if (typeof savedCatalogSnapshot?.visibleLimit === 'number' && savedCatalogSnapshot.visibleLimit >= 48) {
      return savedCatalogSnapshot.visibleLimit;
    }
    try {
      const saved = window.sessionStorage.getItem(catalogCacheKey);
      const parsed = saved ? parseInt(saved, 10) : 48;
      return Number.isFinite(parsed) && parsed >= 48 ? parsed : 48;
    } catch {
      return 48;
    }
  });
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [reorderMode, setReorderMode] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const didMountFiltersRef = React.useRef(false);

  const canReorder = isAdmin && sort === 'newest';

  const commitReorderMove = (sourceId: string, targetId: string) => {
    if (!canReorder || sourceId === targetId) return;
    const orderedIds = products.map((p) => p.id);
    const fromIdx = orderedIds.indexOf(sourceId);
    const toIdx = orderedIds.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;

    const nextIds = orderedIds.slice();
    nextIds.splice(fromIdx, 1);
    nextIds.splice(toIdx, 0, sourceId);

    const prefixLen = Math.min(2000, Math.max(customSortOrder.length, fromIdx + 1, toIdx + 1));
    void saveCatalogOrder(nextIds.slice(0, prefixLen));
  };

  const commitStepMove = (sourceId: string, delta: -1 | 1) => {
    const visibleIds = filteredProducts.slice(0, visibleLimit).map((p) => p.id);
    const idx = visibleIds.indexOf(sourceId);
    if (idx === -1) return;
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= visibleIds.length) return;
    commitReorderMove(sourceId, visibleIds[nextIdx]);
  };

  // Save current filters + pagination + scrollY before navigating to a product card
  const handleSelectProduct = (productId: string) => {
    saveCatalogReturnSnapshot({
      hash: normalizeCatalogHash(),
      scrollY: window.scrollY,
      visibleLimit,
      category: singleCategory ?? 'all',
      categories: selectedCategories,
      subCategory,
      sizeMode,
      selectedSizes,
      minPrice,
      maxPrice,
      search,
      sort,
      stockFilter,
    });
    onNavigate({ page: 'product', productId });
  };

  // Restore catalog scroll position after returning from a product page
  React.useEffect(() => {
    if (productsLoading || !savedCatalogSnapshot) return;
    clearCatalogReturnSnapshot();
    if (typeof savedCatalogSnapshot.scrollY === 'number' && savedCatalogSnapshot.scrollY > 0) {
      const y = savedCatalogSnapshot.scrollY;
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          window.scrollTo({ top: y, left: 0, behavior: 'instant' });
        });
      });
    }
  }, [productsLoading, savedCatalogSnapshot]);

  React.useEffect(() => {
    try {
      window.sessionStorage.setItem(catalogCacheKey, String(visibleLimit));
    } catch {}
  }, [catalogCacheKey, visibleLimit]);

  const prevCurrencyRef = React.useRef(currency);
  React.useEffect(() => {
    const prev = prevCurrencyRef.current;
    if (prev === currency) return;
    prevCurrencyRef.current = currency;

    const convertInput = (raw: string): string => {
      const trimmed = raw.trim();
      if (!trimmed) return '';
      const val = parseFloat(trimmed);
      if (!Number.isFinite(val)) return '';
      if (currency === 'RUB') {
        return String(Math.round(val * BYN_TO_RUB_RATE));
      }
      const byn = Math.round((val / BYN_TO_RUB_RATE) * 10) / 10;
      return String(byn);
    };

    setMinPrice((cur) => convertInput(cur));
    setMaxPrice((cur) => convertInput(cur));
  }, [currency]);

  const isJeansSizeToken = (s: ProductSize): boolean =>
    JEANS_SIZE_FILTERS.includes(s) || extractWaistNumber(s) !== null;

  const isShoeSizeToken = (s: ProductSize): boolean => SHOE_SIZES.includes(s);

  const pruneSizesForMode = (mode: 'clothing' | 'shoes' | 'jeans') => {
    setSelectedSizes((prev) =>
      prev.filter((sz) => {
        if (mode === 'jeans') return isJeansSizeToken(sz);
        if (mode === 'shoes') return isShoeSizeToken(sz);
        return !isJeansSizeToken(sz) && !isShoeSizeToken(sz);
      })
    );
  };

  const handleSetSizeMode = (mode: 'clothing' | 'shoes' | 'jeans') => {
    setSizeMode(mode);
    pruneSizesForMode(mode);
  };

  const handleSelectCategory = (newCat: ProductCategory | 'all') => {
    setSubCategory('all');
    if (newCat === 'all') {
      setSelectedCategories([]);
      if (sizeMode === 'jeans') {
        setSizeMode('clothing');
        pruneSizesForMode('clothing');
      }
      return;
    }

    setSelectedCategories((prev) => {
      const exists = prev.includes(newCat);
      const next = exists ? prev.filter((c) => c !== newCat) : [...prev, newCat];
      if (next.length === 1 && next[0] === 'shoes') {
        setSizeMode('shoes');
        pruneSizesForMode('shoes');
      } else if (next.length === 1 && next[0] === 'pants') {
        setSizeMode('jeans');
        pruneSizesForMode('jeans');
      } else if (!next.includes('shoes') && !next.includes('pants')) {
        setSizeMode('clothing');
        pruneSizesForMode('clothing');
      } else if (!next.includes('shoes') && sizeMode === 'shoes') {
        setSizeMode('clothing');
        pruneSizesForMode('clothing');
      } else if (!next.includes('pants') && sizeMode === 'jeans') {
        setSizeMode('clothing');
        pruneSizesForMode('clothing');
      }
      return next;
    });
  };

  const activeSizeMode: 'clothing' | 'shoes' | 'jeans' =
    singleCategory === 'shoes'
      ? 'shoes'
      : singleCategory === 'pants'
      ? 'jeans'
      : sizeMode;

  const activeSizeOptions: ProductSize[] =
    activeSizeMode === 'shoes'
      ? SHOE_SIZES
      : activeSizeMode === 'jeans'
      ? JEANS_SIZE_FILTERS
      : CLOTHING_SIZES;

  const showSizeModeSwitcher =
    selectedCategories.length === 0 ||
    (selectedCategories.length > 1 &&
      (selectedCategories.includes('shoes') || selectedCategories.includes('pants')));

  const activeSizeLabel =
    activeSizeMode === 'shoes'
      ? 'Размеры обуви (EU)'
      : activeSizeMode === 'jeans'
      ? 'Размеры джинс (W)'
      : 'Размеры';

  const handleToggleSize = (sz: ProductSize) => {
    setSelectedSizes((prev) =>
      prev.includes(sz) ? prev.filter((s) => s !== sz) : [...prev, sz]
    );
  };

  const handlePricePreset = (min: string, max: string) => {
    if (minPrice === min && maxPrice === max) {
      setMinPrice('');
      setMaxPrice('');
    } else {
      setMinPrice(min);
      setMaxPrice(max);
    }
  };

  // Sub-tabs calculation for active single category
  const activeCategorySubTabs = useMemo(() => {
    if (!singleCategory) return [];
    const subDefs = CATEGORY_SUBCATEGORIES[singleCategory] || [];
    const catProducts = products.filter((p) => {
      if (p.category !== singleCategory) return false;
      if (effectiveStockFilter === 'inStock') return p.inStock;
      if (effectiveStockFilter === 'sold') return !p.inStock;
      return true;
    });

    const list = subDefs.map((def) => {
      const count = catProducts.filter((p) => matchesProductSubCategory(p, def)).length;
      return {
        key: def.key,
        label: def.label,
        count,
      };
    });

    return [
      { key: 'all', label: 'Все', count: catProducts.length },
      ...list,
    ];
  }, [singleCategory, products, effectiveStockFilter]);

  const filteredProducts = useMemo(() => {
    let result = products.slice();

    // Categories (supports multi-select)
    if (selectedCategories.length > 0) {
      result = result.filter((p) => selectedCategories.includes(p.category));
    }

    // Sub-category (подвкладка, active when a single category is chosen)
    if (singleCategory && subCategory !== 'all') {
      const subDefs = CATEGORY_SUBCATEGORIES[singleCategory];
      const selectedDef = subDefs?.find((s) => s.key === subCategory);
      if (selectedDef) {
        result = result.filter((p) => matchesProductSubCategory(p, selectedDef));
      }
    }

    // Sizes (Multi-select: match items containing ANY of the selected sizes / W-ranges)
    if (selectedSizes.length > 0) {
      result = result.filter((p) => selectedSizes.some((f) => matchesSizeFilter(p.sizes, f)));
    }

    // Price Filter (Min and/or Max in active display currency)
    if (minPrice.trim() !== '') {
      const min = parseFloat(minPrice);
      if (!isNaN(min)) {
        result = result.filter((p) => convertPrice(p.price, currency) >= min);
      }
    }
    if (maxPrice.trim() !== '') {
      const max = parseFloat(maxPrice);
      if (!isNaN(max)) {
        result = result.filter((p) => convertPrice(p.price, currency) <= max);
      }
    }

    // Stock (only available items are shown to non-admin users)
    if (effectiveStockFilter === 'inStock') {
      result = result.filter((p) => p.inStock);
    } else if (effectiveStockFilter === 'sold') {
      result = result.filter((p) => !p.inStock);
    }

    // Active sale filter (only when sale is active)
    if (saleActive && saleOnly) {
      result = result.filter(
        (p) => typeof p.originalPrice === 'number' && p.originalPrice > p.price
      );
      if (selectedSaleTier !== null) {
        result = result.filter((p) => Math.round(p.price) === selectedSaleTier);
      }
    }

    // Search (title, description, era, sizes) - multi-word match
    const q = search.trim().toLowerCase();
    if (q) {
      const words = q.split(/\s+/).filter(Boolean);
      result = result.filter((p) => {
        const text = `${p.title} ${p.description} ${p.era} ${p.condition} ${p.sizes.join(' ')}`.toLowerCase();
        return words.every((w) => text.includes(w));
      });
    }

    // Sort
    if (sort === 'price-asc') {
      result.sort((a, b) => a.price - b.price);
    } else if (sort === 'price-desc') {
      result.sort((a, b) => b.price - a.price);
    }

    return result;
  }, [products, selectedCategories, singleCategory, subCategory, selectedSizes, minPrice, maxPrice, effectiveStockFilter, saleActive, saleOnly, selectedSaleTier, search, sort, currency]);

  const saleItemsCount = useMemo(
    () =>
      saleActive
        ? products.filter(
            (p) => p.inStock && typeof p.originalPrice === 'number' && p.originalPrice > p.price
          ).length
        : 0,
    [products, saleActive]
  );

  const activeSaleTierCounts = useMemo(() => {
    if (!saleActive) return [] as Array<{ price: number; count: number }>;
    const counts = new Map<number, number>();
    for (const p of products) {
      if (!p.inStock) continue;
      if (typeof p.originalPrice !== 'number' || p.originalPrice <= p.price) continue;
      const tier = Math.round(p.price);
      counts.set(tier, (counts.get(tier) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([price, count]) => ({ price, count }))
      .sort((a, b) => a.price - b.price);
  }, [products, saleActive]);

  // Reset pagination limit only when filters change after initial mount
  React.useEffect(() => {
    if (!didMountFiltersRef.current) {
      didMountFiltersRef.current = true;
      return;
    }
    setVisibleLimit(48);
  }, [selectedCategories, subCategory, selectedSizes, minPrice, maxPrice, effectiveStockFilter, search, sort]);

  const inStockCount = useMemo(() => products.filter((p) => p.inStock).length, [products]);
  const soldCount = useMemo(() => products.filter((p) => !p.inStock).length, [products]);

  const inStockCartProducts = useMemo(
    () =>
      fittingIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p && p.inStock)),
    [fittingIds, products]
  );

  const cartTotalByn = useMemo(
    () =>
      inStockCartProducts.reduce(
        (sum, item) => sum + (Number.isFinite(item.price) ? Math.max(0, item.price) : 0),
        0
      ),
    [inStockCartProducts]
  );

  const cartOrderTelegramUrl = useMemo(
    () => buildCartOrderTelegramUrl(inStockCartProducts, currency, BRAND_INFO.supportUrl, fittingNotes),
    [inStockCartProducts, currency, fittingNotes]
  );

  const cartOrderMessage = useMemo(
    () => buildCartOrderMessage(inStockCartProducts, currency, fittingNotes),
    [inStockCartProducts, currency, fittingNotes]
  );

  const priceMultiplier = currency === 'RUB' ? BYN_TO_RUB_RATE : 1;
  const priceTier1 = String(50 * priceMultiplier);
  const priceTier2 = String(100 * priceMultiplier);
  const pricePlaceholderMax = String(340 * priceMultiplier);
  const priceTier1Label = currency === 'RUB' ? '1 500' : '50';
  const priceTier2Label = currency === 'RUB' ? '3 000' : '100';

  const resetFilters = () => {
    setSelectedCategories([]);
    setSubCategory('all');
    setSelectedSizes([]);
    setMinPrice('');
    setMaxPrice('');
    setSearch('');
    setSort('newest');
    setStockFilter('inStock');
  };

  const hasActiveFilters =
    selectedCategories.length > 0 ||
    subCategory !== 'all' ||
    selectedSizes.length > 0 ||
    minPrice.trim() !== '' ||
    maxPrice.trim() !== '' ||
    search.trim().length > 0 ||
    (isAdmin && stockFilter !== 'inStock');

  const mobileFilterCount =
    selectedSizes.length +
    (minPrice.trim() !== '' || maxPrice.trim() !== '' ? 1 : 0) +
    (isAdmin && stockFilter !== 'inStock' ? 1 : 0);

  return (
    <div
      className={`max-w-[1280px] mx-auto px-2.5 sm:px-6 lg:px-8 py-5 sm:py-10 space-y-4 sm:space-y-8 ${
        inStockCartProducts.length > 0 ? 'pb-24 sm:pb-24' : ''
      }`}
    >
      {/* Header with Title and Fast Count */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-2 sm:gap-4 border-b border-zinc-800/80 pb-4 sm:pb-6">
        <div>
          <p className="text-[11px] sm:text-xs text-zinc-500 tracking-[0.08em] uppercase">
            Вещи в шоуруме · Минск
          </p>
          <h1 className="font-display text-2xl sm:text-5xl font-bold text-white uppercase tracking-tight mt-0.5 sm:mt-1">
            Каталог винтажа
          </h1>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono">
          <span className="text-[#A3E635] flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#A3E635] inline-block animate-pulse" />
            В наличии: {inStockCount}
          </span>
          {isAdmin && (
            <>
              <span className="text-zinc-500">|</span>
              <span className="text-zinc-400">Продано: {soldCount}</span>
            </>
          )}
        </div>
      </div>

      {/* Main Fast Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 sm:w-5 sm:h-5 text-[#A3E635] absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Поиск: бренд, вещь, размер (Ellesse, джинсы, XL)..."
          className="w-full pl-10 sm:pl-12 pr-10 sm:pr-12 py-2.5 sm:py-3.5 bg-[#111114] border border-zinc-800 text-sm sm:text-base text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#A3E635] transition-colors"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label="Очистить поиск"
            className="absolute right-3.5 sm:right-4 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Filter Controls Bar */}
      <section aria-label="Фильтры каталога" className="space-y-3 md:space-y-5 md:bg-[#111114] md:border md:border-zinc-800/80 md:p-5">
        <div className="flex flex-col lg:flex-row gap-3 md:gap-4 lg:items-center justify-between">
          {/* Category Filter Buttons: single-line horizontal swipe on mobile, wrap on desktop */}
          <div
            className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-1 md:pb-0 md:flex-wrap"
            role="group"
            aria-label="Категории"
          >
            <button
              type="button"
              aria-pressed={selectedCategories.length === 0}
              onClick={() => handleSelectCategory('all')}
              className={`px-3 sm:px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategories.length === 0
                  ? 'bg-[#A3E635] text-[#09090B] font-semibold'
                  : 'bg-[#18181B] text-zinc-300 hover:text-white border border-zinc-800'
              }`}
            >
              Все категории
            </button>
            {PRODUCT_CATEGORIES.map((cat) => {
              const isSelected = selectedCategories.includes(cat.key);
              return (
                <button
                  key={cat.key}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectCategory(cat.key)}
                  className={`px-3 sm:px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-[#A3E635] text-[#09090B] font-semibold'
                      : 'bg-[#18181B] text-zinc-300 hover:text-white border border-zinc-800'
                  }`}
                >
                  {CATEGORY_LABELS[cat.key]}
                </button>
              );
            })}
            {saleActive && saleSettings.showDiscountFilter && saleItemsCount > 0 && (
              <button
                type="button"
                aria-pressed={saleOnly}
                onClick={() => {
                  setSaleOnly((prev) => !prev);
                  setSelectedSaleTier(null);
                }}
                className={`px-3 sm:px-3.5 py-2 text-xs font-bold uppercase transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                  saleOnly
                    ? 'bg-[#A3E635] border-[#A3E635] text-[#09090B]'
                    : 'bg-[#A3E635]/10 border-[#A3E635]/50 text-[#A3E635] hover:bg-[#A3E635]/20'
                }`}
              >
                {saleSettings.badgeText || 'SALE'} ({saleItemsCount})
              </button>
            )}
          </div>

          {/* Admin-only Stock Filter Pills on Desktop */}
          {isAdmin && (
            <div className="hidden md:flex items-center gap-2 shrink-0 border-l border-zinc-800 pl-0 lg:pl-4">
              <button
                type="button"
                onClick={() => setStockFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  stockFilter === 'all'
                    ? 'bg-zinc-200 text-[#09090B] font-bold'
                    : 'bg-[#18181B] text-zinc-400 hover:text-white'
                }`}
              >
                Все
              </button>
              <button
                type="button"
                onClick={() => setStockFilter('inStock')}
                className={`px-3 py-1.5 text-xs font-medium transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                  stockFilter === 'inStock'
                    ? 'bg-[#A3E635] text-[#09090B] font-bold'
                    : 'bg-[#18181B] text-lime-400 hover:bg-lime-950/40'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>В наличии ({inStockCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setStockFilter('sold')}
                className={`px-3 py-1.5 text-xs font-medium transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                  stockFilter === 'sold'
                    ? 'bg-zinc-600 text-white font-bold'
                    : 'bg-[#18181B] text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Продано ({soldCount})</span>
              </button>
            </div>
          )}
        </div>

        {/* Sale Price Tier Chips (shown only when sale is active, filter is on, and showPriceChips is enabled) */}
        {saleActive && saleOnly && saleSettings.showPriceChips && activeSaleTierCounts.length > 0 && (
          <div className="pt-2.5 md:pt-3.5 border-t border-zinc-800/80 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 md:pb-0 md:flex-wrap">
            <span className="hidden sm:flex text-[11px] font-mono uppercase tracking-wider text-zinc-400 shrink-0 items-center gap-1.5 mr-1">
              <span>Фикс-цены:</span>
            </span>
            <div className="flex items-center gap-1.5 flex-nowrap md:flex-wrap">
              <button
                type="button"
                onClick={() => setSelectedSaleTier(null)}
                className={`px-3 py-1.5 text-xs font-mono font-medium whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                  selectedSaleTier === null
                    ? 'bg-[#A3E635] border-[#A3E635] text-[#09090B] font-bold'
                    : 'bg-[#18181B] border-zinc-800 text-zinc-300 hover:text-white'
                }`}
              >
                Все ({saleItemsCount})
              </button>
              {activeSaleTierCounts.map((tier) => {
                const isSelected = selectedSaleTier === tier.price;
                return (
                  <button
                    key={tier.price}
                    type="button"
                    onClick={() => setSelectedSaleTier((prev) => (prev === tier.price ? null : tier.price))}
                    className={`px-3 py-1.5 text-xs font-mono font-medium whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                      isSelected
                        ? 'bg-[#A3E635] border-[#A3E635] text-[#09090B] font-bold'
                        : 'bg-[#18181B] border-zinc-800 text-zinc-300 hover:text-white'
                    }`}
                  >
                    {formatPrice(tier.price, currency)} ({tier.count})
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Dynamic Sub-tabs Row (Подвкладка: horizontal swipe on mobile) */}
        {activeCategorySubTabs.length > 0 && (
          <div className="pt-2.5 md:pt-3.5 border-t border-zinc-800/80 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 md:pb-0 md:flex-wrap">
            <span className="hidden sm:flex text-[11px] font-mono uppercase tracking-wider text-zinc-400 shrink-0 items-center gap-1.5 mr-1">
              <CornerDownRight className="w-3.5 h-3.5 text-[#A3E635]" aria-hidden="true" />
              <span>Подвкладка:</span>
            </span>
            <div className="flex items-center gap-1.5 flex-nowrap md:flex-wrap">
              {activeCategorySubTabs.map((sub) => {
                const isSelected = subCategory === sub.key;
                return (
                  <button
                    key={sub.key}
                    type="button"
                    onClick={() => setSubCategory(sub.key)}
                    className={`px-3 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-[#A3E635] text-[#09090B] font-bold shadow-sm shadow-lime-950/50'
                        : 'bg-[#18181B] text-zinc-300 hover:text-white hover:bg-zinc-800 border border-zinc-800'
                    }`}
                  >
                    <span>{sub.label}</span>
                    <span
                      className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-full ${
                        isSelected
                          ? 'bg-[#09090B]/25 text-[#09090B] font-bold'
                          : 'bg-zinc-800/90 text-zinc-400'
                      }`}
                    >
                      {sub.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Mobile Compact Filter & Sort Toolbar */}
        <div className="md:hidden flex items-center gap-1.5 pt-1 min-w-0">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className="flex-1 min-w-0 min-h-[38px] px-2.5 py-2 bg-[#111114] border border-zinc-800 text-xs font-medium text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#A3E635] shrink-0" />
            <span className="truncate">Фильтры</span>
            {mobileFilterCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-[#A3E635] text-[#09090B] rounded-full shrink-0">
                {mobileFilterCount}
              </span>
            )}
          </button>

          <select
            aria-label="Сортировка товаров"
            value={sort}
            onChange={(e) => setSort(e.target.value as 'newest' | 'price-asc' | 'price-desc')}
            className="min-w-0 max-w-[132px] min-h-[38px] px-2 py-2 bg-[#111114] border border-zinc-800 text-[11px] text-zinc-200 focus:outline-none focus:border-[#A3E635] cursor-pointer"
          >
            <option value="newest">Сначала новые</option>
            <option value="price-asc">Дешевле</option>
            <option value="price-desc">Дороже</option>
          </select>

          <div className="shrink-0">
            <CurrencyToggle />
          </div>
        </div>

        {/* Admin Reorder Bar (mobile & desktop) */}
        {isAdmin && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800/70">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!canReorder}
                onClick={() => setReorderMode((v) => !v)}
                className={`px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  reorderMode && canReorder
                    ? 'bg-[#A3E635] border-[#A3E635] text-[#09090B] font-bold'
                    : 'bg-[#18181B] border-zinc-700 text-zinc-200 hover:border-[#A3E635]'
                }`}
              >
                <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
                <span>{reorderMode && canReorder ? 'Перетаскивание включено (Готово)' : 'Изменить порядок (перетаскиванием)'}</span>
              </button>

              {customSortOrder.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('Сбросить ручной порядок товаров к стандартному?')) {
                      void saveCatalogOrder([]);
                    }
                  }}
                  className="px-2.5 py-1.5 text-xs font-mono text-zinc-400 hover:text-red-400 border border-zinc-800 bg-[#18181B] inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Сбросить порядок</span>
                </button>
              )}
            </div>

            {reorderMode && canReorder && (
              <span className="text-[11px] font-mono text-[#A3E635] inline-flex items-center gap-1">
                <GripVertical className="w-3.5 h-3.5 shrink-0" />
                <span>Зажмите карточку и перетащите (или стрелки ← →) — порядок сохраняется для всех</span>
              </span>
            )}
          </div>
        )}

        {/* Desktop Size & Price Filters Bar */}
        <div className="hidden md:block pt-4 border-t border-zinc-800/80 space-y-3.5">
          {/* Row 1: Multi-select Sizes & Sort */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Размеры">
              {showSizeModeSwitcher && (
                <div className="inline-flex rounded border border-zinc-800 p-0.5 bg-[#09090B] mr-2">
                  <button
                    type="button"
                    onClick={() => handleSetSizeMode('clothing')}
                    className={`px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                      sizeMode === 'clothing' ? 'bg-zinc-700 text-white font-bold' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Одежда
                  </button>
                  {(selectedCategories.length === 0 || selectedCategories.includes('shoes')) && (
                    <button
                      type="button"
                      onClick={() => handleSetSizeMode('shoes')}
                      className={`px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                        sizeMode === 'shoes' ? 'bg-[#A3E635] text-[#09090B] font-bold' : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Обувь (EU)
                    </button>
                  )}
                  {selectedCategories.length > 1 && selectedCategories.includes('pants') && (
                    <button
                      type="button"
                      onClick={() => handleSetSizeMode('jeans')}
                      className={`px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                        sizeMode === 'jeans' ? 'bg-[#A3E635] text-[#09090B] font-bold' : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Джинсы (W)
                    </button>
                  )}
                </div>
              )}

              <span className="text-xs font-medium text-zinc-400 mr-1 flex items-center gap-1.5">
                <span>{activeSizeLabel}:</span>
                {selectedSizes.length > 0 && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 bg-[#A3E635] text-[#09090B] font-bold rounded">
                    {selectedSizes.length}
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={() => setSelectedSizes([])}
                className={`px-2.5 py-1 text-xs font-mono transition-colors cursor-pointer ${
                  selectedSizes.length === 0
                    ? 'bg-zinc-100 text-[#09090B] font-bold'
                    : 'bg-[#18181B] text-zinc-400 hover:text-white border border-zinc-800'
                }`}
              >
                Все
              </button>
              {activeSizeOptions.map((sz) => {
                const isSelected = selectedSizes.includes(sz);
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => handleToggleSize(sz)}
                    className={`px-2.5 py-1 text-xs font-mono transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#A3E635] text-[#09090B] font-bold shadow-sm shadow-lime-950/40 ring-1 ring-[#A3E635]'
                        : 'bg-[#18181B] text-zinc-400 hover:text-white border border-zinc-800'
                    }`}
                  >
                    {sz}
                  </button>
                );
              })}
              {selectedSizes.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedSizes([])}
                  className="text-[11px] text-zinc-500 hover:text-[#A3E635] ml-1 underline cursor-pointer"
                >
                  сбросить размеры
                </button>
              )}
            </div>

            <div className="flex items-center gap-3 self-end lg:self-auto shrink-0">
              <span className="text-xs text-zinc-500">Сортировка:</span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as any)}
                className="px-3 py-1.5 bg-[#09090B] border border-zinc-800 text-xs text-zinc-200 focus:outline-none focus:border-[#A3E635] cursor-pointer"
              >
                <option value="newest">Сначала новые</option>
                <option value="price-asc">Сначала дешевле</option>
                <option value="price-desc">Сначала дороже</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs text-zinc-400 hover:text-[#A3E635] underline cursor-pointer whitespace-nowrap"
                >
                  Сбросить всё
                </button>
              )}
            </div>
          </div>

          {/* Row 2: Price Range Filter & Presets */}
          <div className="pt-3 border-t border-zinc-800/60 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-zinc-400">Цена:</span>
              <CurrencyToggle />
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center bg-[#09090B] border border-zinc-800 px-2.5 py-1 focus-within:border-[#A3E635]">
                <span className="text-xs text-zinc-500 mr-1.5 font-mono">от</span>
                <input
                  type="number"
                  min="0"
                  max={currency === 'RUB' ? 100000 : 10000}
                  placeholder="0"
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  className="w-16 bg-transparent text-xs text-white focus:outline-none font-mono"
                />
              </div>

              <span className="text-zinc-600">—</span>

              <div className="flex items-center bg-[#09090B] border border-zinc-800 px-2.5 py-1 focus-within:border-[#A3E635]">
                <span className="text-xs text-zinc-500 mr-1.5 font-mono">до</span>
                <input
                  type="number"
                  min="0"
                  max={currency === 'RUB' ? 100000 : 10000}
                  placeholder={pricePlaceholderMax}
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  className="w-16 bg-transparent text-xs text-white focus:outline-none font-mono"
                />
              </div>
            </div>

            {/* Quick Price Presets */}
            <div className="flex flex-wrap items-center gap-1.5 ml-0 sm:ml-2">
              <button
                type="button"
                onClick={() => handlePricePreset('', priceTier1)}
                className={`px-2.5 py-1 text-xs font-mono transition-colors cursor-pointer ${
                  minPrice === '' && maxPrice === priceTier1
                    ? 'bg-[#A3E635] text-[#09090B] font-bold'
                    : 'bg-[#18181B] text-zinc-400 hover:text-white border border-zinc-800'
                }`}
              >
                до {priceTier1Label} {currency}
              </button>
              <button
                type="button"
                onClick={() => handlePricePreset(priceTier1, priceTier2)}
                className={`px-2.5 py-1 text-xs font-mono transition-colors cursor-pointer ${
                  minPrice === priceTier1 && maxPrice === priceTier2
                    ? 'bg-[#A3E635] text-[#09090B] font-bold'
                    : 'bg-[#18181B] text-zinc-400 hover:text-white border border-zinc-800'
                }`}
              >
                {priceTier1Label} – {priceTier2Label} {currency}
              </button>
              <button
                type="button"
                onClick={() => handlePricePreset(priceTier2, '')}
                className={`px-2.5 py-1 text-xs font-mono transition-colors cursor-pointer ${
                  minPrice === priceTier2 && maxPrice === ''
                    ? 'bg-[#A3E635] text-[#09090B] font-bold'
                    : 'bg-[#18181B] text-zinc-400 hover:text-white border border-zinc-800'
                }`}
              >
                от {priceTier2Label} {currency}
              </button>
              {(minPrice !== '' || maxPrice !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    setMinPrice('');
                    setMaxPrice('');
                  }}
                  className="text-[11px] text-zinc-500 hover:text-[#A3E635] ml-1 underline cursor-pointer"
                >
                  очистить цену
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Mobile Filters Bottom Sheet */}
      {mobileFiltersOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Фильтры каталога"
          className="md:hidden fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-end"
          onClick={() => setMobileFiltersOpen(false)}
        >
          <div
            className="w-full max-h-[82vh] bg-[#0D0D10] border-t border-zinc-700 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#A3E635]" />
                <span className="font-display text-lg font-bold text-white uppercase">Фильтры</span>
              </div>
              <div className="flex items-center gap-3">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-xs text-zinc-400 hover:text-[#A3E635] underline cursor-pointer"
                  >
                    Сбросить
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  aria-label="Закрыть фильтры"
                  className="p-1.5 border border-zinc-800 text-zinc-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto px-4 py-4 space-y-5">
              {/* Sizes */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-zinc-300">
                    {activeSizeLabel}
                  </span>
                  {showSizeModeSwitcher && (
                    <div className="inline-flex border border-zinc-800 p-0.5 bg-[#09090B]">
                      <button
                        type="button"
                        onClick={() => handleSetSizeMode('clothing')}
                        className={`px-2 py-0.5 text-[10px] font-medium cursor-pointer ${
                          sizeMode === 'clothing' ? 'bg-zinc-700 text-white font-bold' : 'text-zinc-400'
                        }`}
                      >
                        Одежда
                      </button>
                      {(selectedCategories.length === 0 || selectedCategories.includes('shoes')) && (
                        <button
                          type="button"
                          onClick={() => handleSetSizeMode('shoes')}
                          className={`px-2 py-0.5 text-[10px] font-medium cursor-pointer ${
                            sizeMode === 'shoes' ? 'bg-[#A3E635] text-[#09090B] font-bold' : 'text-zinc-400'
                          }`}
                        >
                          Обувь
                        </button>
                      )}
                      {selectedCategories.length > 1 && selectedCategories.includes('pants') && (
                        <button
                          type="button"
                          onClick={() => handleSetSizeMode('jeans')}
                          className={`px-2 py-0.5 text-[10px] font-medium cursor-pointer ${
                            sizeMode === 'jeans' ? 'bg-[#A3E635] text-[#09090B] font-bold' : 'text-zinc-400'
                          }`}
                        >
                          Джинсы
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedSizes([])}
                    className={`px-3 py-1.5 text-xs font-mono cursor-pointer ${
                      selectedSizes.length === 0
                        ? 'bg-zinc-100 text-[#09090B] font-bold'
                        : 'bg-[#18181B] text-zinc-400 border border-zinc-800'
                    }`}
                  >
                    Все
                  </button>
                  {activeSizeOptions.map((sz) => {
                    const isSelected = selectedSizes.includes(sz);
                    return (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => handleToggleSize(sz)}
                        className={`px-3 py-1.5 text-xs font-mono cursor-pointer ${
                          isSelected
                            ? 'bg-[#A3E635] text-[#09090B] font-bold'
                            : 'bg-[#18181B] text-zinc-300 border border-zinc-800'
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Price */}
              <div className="space-y-2.5 border-t border-zinc-800 pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-zinc-300">Цена</span>
                  <CurrencyToggle />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex items-center bg-[#09090B] border border-zinc-800 px-3 py-2 focus-within:border-[#A3E635]">
                    <span className="text-xs text-zinc-500 mr-2 font-mono">от</span>
                    <input
                      type="number"
                      min="0"
                      max={currency === 'RUB' ? 100000 : 10000}
                      placeholder="0"
                      value={minPrice}
                      onChange={(e) => setMinPrice(e.target.value)}
                      className="w-full bg-transparent text-xs text-white focus:outline-none font-mono"
                    />
                  </div>
                  <div className="flex items-center bg-[#09090B] border border-zinc-800 px-3 py-2 focus-within:border-[#A3E635]">
                    <span className="text-xs text-zinc-500 mr-2 font-mono">до</span>
                    <input
                      type="number"
                      min="0"
                      max={currency === 'RUB' ? 100000 : 10000}
                      placeholder={pricePlaceholderMax}
                      value={maxPrice}
                      onChange={(e) => setMaxPrice(e.target.value)}
                      className="w-full bg-transparent text-xs text-white focus:outline-none font-mono"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => handlePricePreset('', priceTier1)}
                    className={`px-2.5 py-1.5 text-xs font-mono cursor-pointer ${
                      minPrice === '' && maxPrice === priceTier1
                        ? 'bg-[#A3E635] text-[#09090B] font-bold'
                        : 'bg-[#18181B] text-zinc-300 border border-zinc-800'
                    }`}
                  >
                    до {priceTier1Label} {currency}
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePricePreset(priceTier1, priceTier2)}
                    className={`px-2.5 py-1.5 text-xs font-mono cursor-pointer ${
                      minPrice === priceTier1 && maxPrice === priceTier2
                        ? 'bg-[#A3E635] text-[#09090B] font-bold'
                        : 'bg-[#18181B] text-zinc-300 border border-zinc-800'
                    }`}
                  >
                    {priceTier1Label} – {priceTier2Label} {currency}
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePricePreset(priceTier2, '')}
                    className={`px-2.5 py-1.5 text-xs font-mono cursor-pointer ${
                      minPrice === priceTier2 && maxPrice === ''
                        ? 'bg-[#A3E635] text-[#09090B] font-bold'
                        : 'bg-[#18181B] text-zinc-300 border border-zinc-800'
                    }`}
                  >
                    от {priceTier2Label} {currency}
                  </button>
                </div>
              </div>

              {isAdmin && (
                <div className="space-y-2.5 border-t border-zinc-800 pt-4">
                  <span className="text-xs font-medium uppercase tracking-wider text-zinc-300 block">
                    Наличие (Админ)
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setStockFilter('all')}
                      className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${
                        stockFilter === 'all' ? 'bg-zinc-200 text-[#09090B] font-bold' : 'bg-[#18181B] text-zinc-400'
                      }`}
                    >
                      Все
                    </button>
                    <button
                      type="button"
                      onClick={() => setStockFilter('inStock')}
                      className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${
                        stockFilter === 'inStock' ? 'bg-[#A3E635] text-[#09090B] font-bold' : 'bg-[#18181B] text-lime-400'
                      }`}
                    >
                      В наличии ({inStockCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setStockFilter('sold')}
                      className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${
                        stockFilter === 'sold' ? 'bg-zinc-600 text-white font-bold' : 'bg-[#18181B] text-zinc-400'
                      }`}
                    >
                      Продано ({soldCount})
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-zinc-800 bg-[#09090B] pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="w-full py-3 bg-[#A3E635] text-[#09090B] text-sm font-bold uppercase tracking-wider cursor-pointer"
              >
                Показать ({filteredProducts.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Product Grid: 3 columns on mobile per #10, 4 columns on desktop */}
      {productsLoading ? (
        <div className="grid grid-cols-3 lg:grid-cols-4 gap-1.5 sm:gap-5 lg:gap-6">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
            <div key={n} className="bg-[#111114] border border-zinc-800 aspect-[3/4] animate-pulse" />
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="bg-[#111114] border border-zinc-800/80 p-8 sm:p-12 text-center space-y-4">
          <p className="font-display text-2xl font-bold text-white uppercase">
            Ничего не найдено
          </p>
          <p className="text-sm text-zinc-400 max-w-md mx-auto">
            По вашему запросу «{search}» товаров не найдено. Попробуйте изменить параметры поиска или сбросить фильтры.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-6 py-2.5 bg-[#A3E635] text-[#09090B] text-xs font-bold hover:bg-lime-300 cursor-pointer"
          >
            Показать все товары
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 lg:grid-cols-4 gap-1.5 sm:gap-5 lg:gap-6">
            {filteredProducts.slice(0, visibleLimit).map((product, idx) => (
              <ProductCard
                key={product.id}
                product={product}
                index={idx}
                compactMobile
                forceShowSale={saleOnly}
                onSelect={handleSelectProduct}
                reorderProps={
                  isAdmin && reorderMode && canReorder
                    ? {
                        enabled: true,
                        position: idx,
                        isDragging: draggingId === product.id,
                        isDragOver: dragOverId === product.id && draggingId !== product.id,
                        onDragStart: () => setDraggingId(product.id),
                        onDragOver: (e) => {
                          e.preventDefault();
                          if (dragOverId !== product.id) setDragOverId(product.id);
                        },
                        onDrop: (e) => {
                          e.preventDefault();
                          if (draggingId && draggingId !== product.id) {
                            commitReorderMove(draggingId, product.id);
                          }
                          setDraggingId(null);
                          setDragOverId(null);
                        },
                        onDragEnd: () => {
                          setDraggingId(null);
                          setDragOverId(null);
                        },
                        onMoveStep: (delta) => commitStepMove(product.id, delta),
                      }
                    : undefined
                }
              />
            ))}
          </div>

          {filteredProducts.length > visibleLimit && (
            <div className="text-center pt-8">
              <button
                type="button"
                onClick={() => setVisibleLimit((prev) => prev + 48)}
                className="px-8 py-3 bg-[#18181B] border border-zinc-700 hover:border-[#A3E635] text-white hover:text-[#A3E635] text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
              >
                Загрузить ещё ({visibleLimit} из {filteredProducts.length})
              </button>
            </div>
          )}
        </>
      )}

      {/* Conditional Floating Cart & Bulk Telegram Order Bar in Catalog */}
      {inStockCartProducts.length > 0 && (
        <div
          role="region"
          aria-label="Корзина быстрого заказа"
          className="fixed bottom-0 inset-x-0 z-30 bg-[#09090B]/95 backdrop-blur-md border-t border-zinc-800 px-3 sm:px-6 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-2xl"
        >
          <div className="max-w-[1280px] mx-auto flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate({ page: 'cart' })}
              className="flex items-center gap-2 min-w-0 px-2.5 py-2 bg-[#111114] border border-zinc-800 hover:border-[#A3E635]/60 transition-colors cursor-pointer text-left"
            >
              <ShoppingBag className="w-4 h-4 text-[#A3E635] shrink-0" aria-hidden="true" />
              <div className="min-w-0 leading-tight">
                <p className="text-xs font-bold text-white truncate">
                  Корзина ({inStockCartProducts.length})
                </p>
                <p className="font-mono text-[11px] font-semibold text-[#A3E635] tabular-nums truncate">
                  {formatPrice(cartTotalByn, currency)}
                </p>
              </div>
            </button>

            <a
              href={cartOrderTelegramUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                copyTextQuietly(cartOrderMessage);
                trackAnalyticsEvent('order_click', inStockCartProducts.map((p) => p.id));
              }}
              className="neon-btn inline-flex items-center justify-center gap-1.5 sm:gap-2 px-4 sm:px-6 min-h-[42px] bg-[#A3E635] text-[#09090B] text-xs sm:text-sm font-bold uppercase tracking-wider hover:bg-lime-300 transition-colors shrink-0 whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
              <span>Купить ({inStockCartProducts.length})</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
