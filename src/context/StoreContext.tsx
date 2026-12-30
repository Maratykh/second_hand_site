import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { compressImageFileToDataUrl } from '../utils/imageUpload';
import { SEED_PRODUCTS } from '../data/seedProducts';
import type {
  CartItem,
  CheckoutFormInput,
  CurrencyCode,
  Order,
  OrderStatus,
  Product,
  ProductCategory,
  ProductMeasurements,
  ProductSize,
  ProductStatus,
  SaleSettings,
} from '../types/store';
import {
  DEFAULT_SALE_SETTINGS,
  formatSaleBadge,
  isSaleActive,
  SCHEMA_LIMITS,
} from '../types/store';
import {
  addToCartList,
  buildDraftProductFromVkItem,
  buildDraftProductFromVkPhoto,
  calculateCartSummary,
  generateOrderNumber,
  removeFromCartList,
  sanitizeImageUrl,
  sanitizeMeasurements,
  toggleIdInList,
  updateCartItemQuantity,
} from '../utils/storeLogic';
import {
  changeAdminPassword as changeAdminPassUtil,
  clearAdminSession,
  fetchAdminSession,
  verifyAdminCredentials,
} from '../utils/adminAuth';
import {
  buildFeedProductList,
  decodeFeedItems,
  findExpiredSoldProductIds,
  type FeedProductEntry,
} from '../utils/catalogSync';

const LOCAL_CART_KEY = 'lavka_zombie_cart_v1';
const LOCAL_ORDERS_KEY = 'lavka_zombie_recent_orders_v1';
const LOCAL_FITTINGS_KEY = 'lavka_zombie_fittings_v1';
const LOCAL_FITTING_NOTES_KEY = 'lavka_zombie_fitting_notes_v1';
const LOCAL_WISHLIST_KEY = 'lavka_zombie_wishlist_v1';
const LOCAL_CURRENCY_KEY = 'zombie_currency_v1';

export interface HeroSettings {
  badge: string;
  title: string;
  description: string;
  bannerImage: string;
  featuredProductIds?: string[];
  storePhotos?: string[];
  findUsPhotos?: string[];
}

export const DEFAULT_HERO_SETTINGS: HeroSettings = {
  badge: 'Минск · ул. Веры Хоружей 3, оф. 308 (3й этаж)',
  title: 'Селективный винтаж & архив',
  description:
    'Оригинальные вещи 80-х, 90-х и Y2K штучного селектива. Европейский и американский архив с еженедельными дропами.',
  bannerImage: '/assets/images/hero_banner.jpg',
};

export interface PromoBannerSettings {
  enabled: boolean;
  text: string;
  badge?: string;
  linkText?: string;
  linkUrl?: string;
}

export const DEFAULT_PROMO_SETTINGS: PromoBannerSettings = {
  enabled: true,
  badge: '🔥 СВЕЖИЙ ДРОП',
  text: 'Большой завоз архивных курток и свитшотов! Ждём на примерку на ул. Веры Хоружей 3',
  linkText: 'Смотреть каталог →',
  linkUrl: '#/catalog',
};

export interface LocalAuthUser {
  uid: string;
  displayName?: string | null;
  email?: string | null;
  emailVerified?: boolean;
}

interface CatalogStatePayload {
  deletedIds?: string[];
  stockOverrides?: Record<string, boolean>;
  productOverrides?: Record<string, Partial<Product>>;
  soldTimestamps?: Record<string, number>;
  customSortOrder?: string[];
  heroSettings?: Partial<HeroSettings>;
  promoSettings?: Partial<PromoBannerSettings>;
  saleSettings?: Partial<SaleSettings>;
}

interface CatalogSnapshotResponse {
  state?: CatalogStatePayload;
  feedItems?: Record<string, unknown>;
  interestStats?: Record<string, { fittings: number; wishlist: number }>;
  clientScript?: string;
}

interface StoreContextValue {
  // Auth
  user: LocalAuthUser | null;
  authReady: boolean;
  isAdmin: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  loginAdminWithPassword: (
    username: string,
    password: string,
    rememberMe?: boolean
  ) => Promise<{ success: boolean; error?: string }>;
  logoutAdmin: () => void;
  changeAdminPassword: (newPassword: string) => Promise<boolean>;

  // Catalog
  products: Product[];
  adminProducts: Product[];
  productsLoading: boolean;
  usingFallbackSeed: boolean;
  seedInitialProductsToDb: () => Promise<number>;
  saveProduct: (data: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
  setProductStatus: (productId: string, status: ProductStatus) => Promise<void>;
  setProductInStock: (productId: string, inStock: boolean) => Promise<void>;
  deleteProduct: (productId: string) => Promise<void>;
  uploadProductImage: (
    file: File,
    options?: { maxDim?: number; quality?: number }
  ) => Promise<string>;
  importVkDrafts: (imageUrls: string[]) => Promise<number>;
  importVkItems: (
    items: Array<{
      title?: string;
      price?: number;
      size?: ProductSize;
      category?: ProductCategory;
      description?: string;
      image: string;
      measurements?: ProductMeasurements;
    }>
  ) => Promise<number>;

  // Cart
  cart: CartItem[];
  cartSummary: { totalItems: number; totalAmount: number };
  addToCart: (product: Product, size: ProductSize, quantity?: number) => void;
  updateCartQty: (productId: string, size: ProductSize, delta: number) => void;
  removeFromCart: (productId: string, size: ProductSize) => void;
  clearCart: () => void;

  // Fitting Notebook ("Хочу померить") & Wishlist ("Избранное")
  fittingIds: string[];
  validFittingCount: number;
  fittingNotes: Record<string, string>;
  toggleFitting: (product: Product) => void;
  setFittingNote: (productId: string, note: string) => void;
  clearFittings: () => void;
  wishlistIds: string[];
  validWishlistCount: number;
  toggleWishlist: (product: Product) => void;
  clearWishlist: () => void;

  // Orders
  userOrders: Order[];
  adminOrders: Order[];
  newOrdersCount: number;
  placeOrder: (input: CheckoutFormInput) => Promise<Order>;
  updateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;

  // Feedback toast
  toastMessage: string | null;
  showToast: (msg: string) => void;

  // Hero Banner Customization
  heroSettings: HeroSettings;
  updateHeroSettings: (settings: Partial<HeroSettings>) => Promise<void>;
  resetHeroSettings: () => Promise<void>;

  // Promo Banner Customization
  promoSettings: PromoBannerSettings;
  updatePromoSettings: (settings: Partial<PromoBannerSettings>) => Promise<void>;
  resetPromoSettings: () => Promise<void>;

  // Sale / Discounts Configuration
  saleSettings: SaleSettings;
  saleActive: boolean;
  updateSaleSettings: (settings: Partial<SaleSettings>) => Promise<void>;
  resetSaleSettings: () => Promise<void>;

  // Admin Stock Maintenance
  resetAllStockOverrides: () => Promise<void>;
  customSortOrder: string[];
  saveCatalogOrder: (orderIds: string[]) => Promise<void>;

  // Custom added products
  customProducts: Product[];

  // Currency preference (BYN / RUB)
  currency: CurrencyCode;
  setCurrency: (currency: CurrencyCode) => void;

  // Customer Interest & Cookie-Free View Analytics
  interestStats: Record<string, { fittings: number; wishlist: number }>;
  recordProductInterest: (productId: string, type: 'fitting' | 'wishlist') => void;
  analyticsStats: SiteAnalyticsStats | null;
  refreshAnalytics: () => Promise<void>;
  trackPageView: (page: 'home' | 'catalog' | 'product' | 'fittings' | 'cart' | 'find-us' | 'about', productId?: string) => void;
  trackAnalyticsEvent: (event: 'cart_add' | 'order_click', productIds?: string[]) => void;
  getSoldProductMeta: (productId: string) => { category: ProductCategory } | null;
}

export interface SiteAnalyticsStats {
  totalSiteViews: number;
  totalProductViews: number;
  dailySiteViews: Record<string, number>;
  dailyProductViews: Record<string, number>;
  pageViews: Record<string, number>;
  sectionViews?: Record<string, number>;
  productViews: Record<string, number>;
  dailyProductViewMap?: Record<string, Record<string, number>>;
  totalCartAdds?: number;
  totalOrderClicks?: number;
  dailyCartAdds?: Record<string, number>;
  dailyOrderClicks?: Record<string, number>;
  productCartAdds?: Record<string, number>;
  productOrderClicks?: Record<string, number>;
  updatedAtMs: number;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function loadLocalArray<T>(key: string): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function loadLocalRecord(key: string): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, string>)
      : {};
  } catch {
    return {};
  }
}

function createSafeDocId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${random}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user] = useState<LocalAuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [currency, setCurrencyState] = useState<CurrencyCode>(() => {
    try {
      const raw = window.localStorage.getItem(LOCAL_CURRENCY_KEY);
      return raw === 'RUB' ? 'RUB' : 'BYN';
    } catch {
      return 'BYN';
    }
  });

  const setCurrency = useCallback((next: CurrencyCode) => {
    setCurrencyState(next);
    try {
      window.localStorage.setItem(LOCAL_CURRENCY_KEY, next);
    } catch {}
  }, []);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const [stockOverrides, setStockOverrides] = useState<Record<string, boolean>>({});
  const [deletedIds, setDeletedIds] = useState<string[]>([]);
  const [productOverrides, setProductOverrides] = useState<Record<string, Partial<Product>>>({});
  const [soldTimestamps, setSoldTimestamps] = useState<Record<string, number>>({});
  const [customSortOrder, setCustomSortOrder] = useState<string[]>([]);
  const [feedItemsMap, setFeedItemsMap] = useState<Record<string, FeedProductEntry>>({});
  const [heroSettings, setHeroSettings] = useState<HeroSettings>(DEFAULT_HERO_SETTINGS);
  const [promoSettings, setPromoSettings] = useState<PromoBannerSettings>(DEFAULT_PROMO_SETTINGS);
  const [saleSettings, setSaleSettings] = useState<SaleSettings>(DEFAULT_SALE_SETTINGS);
  const [interestStats, setInterestStats] = useState<
    Record<string, { fittings: number; wishlist: number }>
  >({});
  const [analyticsStats, setAnalyticsStats] = useState<SiteAnalyticsStats | null>(null);
  const lastTrackedViewRef = useRef<{ key: string; at: number } | null>(null);

  const [asyncSeedProducts, setAsyncSeedProducts] = useState<Product[]>(SEED_PRODUCTS);
  const [seedLoaded, setSeedLoaded] = useState(false);
  const [feedLoaded, setFeedLoaded] = useState(false);
  const [remoteStateLoaded, setRemoteStateLoaded] = useState(false);
  const autoPurgeRanRef = useRef(false);

  const [cart, setCart] = useState<CartItem[]>(() => loadLocalArray<CartItem>(LOCAL_CART_KEY));
  const [fittingIds, setFittingIds] = useState<string[]>(() => {
    const f = loadLocalArray<string>(LOCAL_FITTINGS_KEY);
    const w = loadLocalArray<string>(LOCAL_WISHLIST_KEY);
    return Array.from(new Set([...f, ...w]));
  });
  const [fittingNotes, setFittingNotes] = useState<Record<string, string>>(() =>
    loadLocalRecord(LOCAL_FITTING_NOTES_KEY)
  );
  const [wishlistIds, setWishlistIds] = useState<string[]>(() =>
    Array.from(new Set([...loadLocalArray<string>(LOCAL_FITTINGS_KEY), ...loadLocalArray<string>(LOCAL_WISHLIST_KEY)]))
  );
  const [userOrders, setUserOrders] = useState<Order[]>(() =>
    loadLocalArray<Order>(LOCAL_ORDERS_KEY)
  );
  const [adminOrders, setAdminOrders] = useState<Order[]>([]);

  const applyServerState = useCallback((state?: CatalogStatePayload, feedRaw?: Record<string, unknown>) => {
    if (state) {
      setRemoteStateLoaded(true);
      setStockOverrides(state.stockOverrides && typeof state.stockOverrides === 'object' ? state.stockOverrides : {});
      setDeletedIds(Array.isArray(state.deletedIds) ? state.deletedIds : []);
      setProductOverrides(
        state.productOverrides && typeof state.productOverrides === 'object' ? state.productOverrides : {}
      );
      setSoldTimestamps(state.soldTimestamps && typeof state.soldTimestamps === 'object' ? state.soldTimestamps : {});
      if (Array.isArray(state.customSortOrder)) {
        setCustomSortOrder(state.customSortOrder.filter((x): x is string => typeof x === 'string'));
      }
      if (state.heroSettings) {
        setHeroSettings({ ...DEFAULT_HERO_SETTINGS, ...state.heroSettings });
      }
      if (state.promoSettings) {
        setPromoSettings({ ...DEFAULT_PROMO_SETTINGS, ...state.promoSettings });
      }
      if (state.saleSettings) {
        setSaleSettings({
          ...DEFAULT_SALE_SETTINGS,
          ...state.saleSettings,
          priceTiers:
            Array.isArray(state.saleSettings.priceTiers) && state.saleSettings.priceTiers.length > 0
              ? state.saleSettings.priceTiers
              : [...DEFAULT_SALE_SETTINGS.priceTiers],
          items:
            state.saleSettings.items && typeof state.saleSettings.items === 'object'
              ? state.saleSettings.items
              : {},
        });
      }
    }
    if (feedRaw !== undefined) {
      setFeedItemsMap(decodeFeedItems(feedRaw));
    }
    setFeedLoaded(true);
  }, []);

  const refreshCatalogFromServer = useCallback(async () => {
    try {
      const res = await fetch('/api/catalog-state', { cache: 'no-store' });
      if (!res.ok) {
        setFeedLoaded(true);
        return;
      }
      const data = (await res.json()) as CatalogSnapshotResponse;
      if (
        data.clientScript &&
        typeof document !== 'undefined' &&
        typeof window !== 'undefined' &&
        window.location.hostname !== 'localhost' &&
        window.location.hostname !== '127.0.0.1'
      ) {
        const currentScriptSrc = document
          .querySelector('script[type="module"][src*="/assets/index-"]')
          ?.getAttribute('src');
        if (currentScriptSrc && currentScriptSrc !== data.clientScript) {
          try {
            if (window.sessionStorage.getItem('lavka_reload_v') !== data.clientScript) {
              window.sessionStorage.setItem('lavka_reload_v', data.clientScript);
              window.location.reload();
              return;
            }
          } catch {}
        }
      }
      applyServerState(data.state, data.feedItems || {});
      if (data.interestStats && typeof data.interestStats === 'object') {
        setInterestStats(data.interestStats);
      }
    } catch {
      setFeedLoaded(true);
    }
  }, [applyServerState]);

  const postAdminJson = useCallback(
    async <T,>(url: string, body: Record<string, unknown>): Promise<T> => {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(body),
      });

      if (res.status === 401) {
        clearAdminSession();
        setIsAdmin(false);
        const msg = 'Сессия администратора истекла. Войдите в панель заново.';
        showToast(msg);
        throw new Error(msg);
      }

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Не удалось сохранить изменения на сервере.');
      }

      return (await res.json()) as T;
    },
    [showToast]
  );

  // Initial load: server snapshot, seed catalog, and admin HttpOnly cookie session
  useEffect(() => {
    void refreshCatalogFromServer();

    let cancelled = false;
    fetch('/data/seedProducts.json', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : []))
      .then((data: Product[]) => {
        if (!cancelled) {
          if (Array.isArray(data) && data.length > 0) {
            setAsyncSeedProducts(data);
          }
          setSeedLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) setSeedLoaded(true);
      });

    fetchAdminSession()
      .then((authenticated) => {
        if (!cancelled) {
          setIsAdmin(authenticated);
          setAuthReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) setAuthReady(true);
      });

    const poll = window.setInterval(() => {
      void refreshCatalogFromServer();
    }, 30_000);

    return () => {
      cancelled = true;
      window.clearInterval(poll);
    };
  }, [refreshCatalogFromServer]);

  const refreshAnalytics = useCallback(async () => {
    if (!isAdmin) {
      setAnalyticsStats(null);
      return;
    }
    try {
      const res = await fetch('/api/admin/analytics', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = (await res.json()) as { analytics?: SiteAnalyticsStats };
      if (data.analytics) {
        setAnalyticsStats(data.analytics);
      }
    } catch {}
  }, [isAdmin]);

  // Load admin orders & view analytics when authenticated
  useEffect(() => {
    if (!isAdmin) {
      setAdminOrders([]);
      setAnalyticsStats(null);
      return;
    }
    fetch('/api/admin/orders', { credentials: 'same-origin', cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { orders: [] }))
      .then((data: { orders?: Order[] }) => {
        if (Array.isArray(data.orders)) setAdminOrders(data.orders);
      })
      .catch(() => {});
    void refreshAnalytics();
  }, [isAdmin, refreshAnalytics]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LOCAL_CART_KEY, JSON.stringify(cart));
    } catch {}
  }, [cart]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LOCAL_FITTINGS_KEY, JSON.stringify(fittingIds));
    } catch {}
  }, [fittingIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LOCAL_FITTING_NOTES_KEY, JSON.stringify(fittingNotes));
    } catch {}
  }, [fittingNotes]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LOCAL_WISHLIST_KEY, JSON.stringify(wishlistIds));
    } catch {}
  }, [wishlistIds]);

  const publishedFeedProducts = useMemo(
    () => buildFeedProductList(feedItemsMap, {}),
    [feedItemsMap]
  );

  const customProducts = publishedFeedProducts;
  const productsLoading = !(seedLoaded && feedLoaded);
  const usingFallbackSeed = !productsLoading && publishedFeedProducts.length === 0 && !remoteStateLoaded;

  const mergeCatalogProducts = useCallback(
    (sources: Product[][], includeDrafts: boolean): Product[] => {
      const deletedSet = new Set(deletedIds);
      const seen = new Set<string>();
      const merged: Product[] = [];

      for (const source of sources) {
        for (const p of source) {
          if (seen.has(p.id) || deletedSet.has(p.id)) continue;
          seen.add(p.id);

          let item = p;
          if (productOverrides[p.id]) {
            item = { ...item, ...productOverrides[p.id] };
          }
          if (stockOverrides[p.id] !== undefined) {
            item = { ...item, inStock: stockOverrides[p.id] };
          }
          if (!includeDrafts && item.status === 'draft') continue;
          merged.push(item);
        }
      }

      if (includeDrafts) {
        for (const [id, override] of Object.entries(productOverrides)) {
          if (seen.has(id) || deletedSet.has(id)) continue;
          if (typeof override.title !== 'string' || !Array.isArray(override.images)) continue;
          seen.add(id);
          merged.unshift({
            id,
            ...(override as Omit<Product, 'id'>),
            inStock:
              stockOverrides[id] !== undefined
                ? stockOverrides[id]
                : Boolean(override.inStock ?? true),
          });
        }
      }

      if (customSortOrder.length > 0) {
        const feedIds = new Set(publishedFeedProducts.map((item) => item.id));
        const orderRank = new Map<string, number>();
        customSortOrder.forEach((id, idx) => orderRank.set(id, idx));
        const originalIdx = new Map<string, number>();
        merged.forEach((item, idx) => originalIdx.set(item.id, idx));
        merged.sort((a, b) => {
          const ra = orderRank.get(a.id);
          const rb = orderRank.get(b.id);
          if (ra !== undefined && rb !== undefined) return ra - rb;
          // Newly published server feed products not yet saved into customSortOrder stay at the top
          const aIsUnlistedFeed = ra === undefined && feedIds.has(a.id);
          const bIsUnlistedFeed = rb === undefined && feedIds.has(b.id);
          if (aIsUnlistedFeed !== bIsUnlistedFeed) return aIsUnlistedFeed ? -1 : 1;
          if (ra !== undefined) return -1;
          if (rb !== undefined) return 1;
          return (originalIdx.get(a.id) ?? 0) - (originalIdx.get(b.id) ?? 0);
        });
      }

      return merged;
    },
    [publishedFeedProducts, deletedIds, productOverrides, stockOverrides, customSortOrder]
  );

  const allPublishedProducts = useMemo(
    () => mergeCatalogProducts([publishedFeedProducts, asyncSeedProducts], false),
    [mergeCatalogProducts, publishedFeedProducts, asyncSeedProducts]
  );

  const saleActive = useMemo(() => isSaleActive(saleSettings), [saleSettings]);

  // Regular visitors cannot view sold items anywhere in catalog, search, or lists.
  // Apply active sale pricing strictly to the public storefront list so admin base prices stay intact.
  const products = useMemo(() => {
    const visible = isAdmin ? allPublishedProducts : allPublishedProducts.filter((p) => p.inStock);
    if (!saleActive) return visible;
    const saleItems = saleSettings.items || {};
    return visible.map((p) => {
      const salePrice = saleItems[p.id];
      if (
        typeof salePrice === 'number' &&
        Number.isFinite(salePrice) &&
        salePrice > 0 &&
        salePrice < p.price
      ) {
        return {
          ...p,
          price: salePrice,
          originalPrice: p.price,
          saleBadge: formatSaleBadge(p.price, salePrice, saleSettings.badgeText),
        };
      }
      return p;
    });
  }, [isAdmin, allPublishedProducts, saleActive, saleSettings.items, saleSettings.badgeText]);

  const getSoldProductMeta = useCallback(
    (productId: string): { category: ProductCategory } | null => {
      const found = allPublishedProducts.find((p) => p.id === productId);
      if (found && !found.inStock) {
        return { category: found.category };
      }
      return null;
    },
    [allPublishedProducts]
  );

  const adminProducts = useMemo(
    () => mergeCatalogProducts([publishedFeedProducts, asyncSeedProducts], true),
    [mergeCatalogProducts, publishedFeedProducts, asyncSeedProducts]
  );

  const adminProductsRef = useRef<Product[]>(adminProducts);
  adminProductsRef.current = adminProducts;

  const validFittingCount = useMemo(() => {
    const productSet = new Set(products.map((p) => p.id));
    return fittingIds.filter((id) => productSet.has(id)).length;
  }, [products, fittingIds]);

  const validWishlistCount = useMemo(() => {
    const productSet = new Set(products.map((p) => p.id));
    return wishlistIds.filter((id) => productSet.has(id)).length;
  }, [products, wishlistIds]);

  useEffect(() => {
    if (productsLoading || products.length === 0) return;
    const productSet = new Set(products.map((p) => p.id));

    setFittingIds((prev) => {
      const filtered = prev.filter((id) => productSet.has(id));
      return filtered.length !== prev.length ? filtered : prev;
    });
    setWishlistIds((prev) => {
      const filtered = prev.filter((id) => productSet.has(id));
      return filtered.length !== prev.length ? filtered : prev;
    });
  }, [products, productsLoading]);

  const cartSummary = useMemo(() => calculateCartSummary(cart), [cart]);
  const newOrdersCount = useMemo(
    () => adminOrders.filter((o) => o.status === 'new').length,
    [adminOrders]
  );

  const signInWithGoogle = useCallback(async () => {
    showToast('Используйте вход по логину и паролю администратора.');
  }, [showToast]);

  const signOutUser = useCallback(async () => {
    clearAdminSession();
    setIsAdmin(false);
    showToast('Вы вышли из аккаунта');
  }, [showToast]);

  const loginAdminWithPassword = useCallback(
    async (username: string, password: string, rememberMe = true) => {
      setAuthError(null);
      const res = await verifyAdminCredentials(username, password, rememberMe);
      if (res.success) {
        setIsAdmin(true);
        showToast('Вы успешно вошли в панель управления');
      } else if (res.error) {
        setAuthError(res.error);
      }
      return res;
    },
    [showToast]
  );

  const logoutAdmin = useCallback(() => {
    clearAdminSession();
    setIsAdmin(false);
    showToast('Вы вышли из панели администратора');
  }, [showToast]);

  const changeAdminPassword = useCallback(async (newPass: string) => {
    return changeAdminPassUtil(newPass);
  }, []);

  const addToCart = useCallback(
    (product: Product, size: ProductSize, quantity = 1) => {
      setCart((prev) => addToCartList(prev, product, size, quantity));
      showToast(`Добавлено в корзину: ${product.title || 'Товар'} (${size})`);
    },
    [showToast]
  );

  const updateCartQty = useCallback((productId: string, size: ProductSize, delta: number) => {
    setCart((prev) => updateCartItemQuantity(prev, productId, size, delta));
  }, []);

  const removeFromCart = useCallback((productId: string, size: ProductSize) => {
    setCart((prev) => removeFromCartList(prev, productId, size));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const recordProductInterest = useCallback((productId: string, type: 'fitting' | 'wishlist') => {
    setInterestStats((prev) => {
      const current = prev[productId] || { fittings: 0, wishlist: 0 };
      return {
        ...prev,
        [productId]: {
          fittings: current.fittings + (type === 'fitting' ? 1 : 0),
          wishlist: current.wishlist + (type === 'wishlist' ? 1 : 0),
        },
      };
    });
    void fetch('/api/interest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId, type }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { interestStats?: Record<string, { fittings: number; wishlist: number }> } | null) => {
        if (data?.interestStats) {
          setInterestStats(data.interestStats);
        }
      })
      .catch(() => {});
  }, []);

  const trackAnalyticsEvent = useCallback(
    (event: 'cart_add' | 'order_click', productIds?: string[]) => {
      if (!authReady || isAdmin) return;
      void fetch('/api/analytics/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        keepalive: true,
        body: JSON.stringify({
          event,
          ...(Array.isArray(productIds) && productIds.length > 0 ? { productIds } : {}),
        }),
      }).catch(() => {});
    },
    [authReady, isAdmin]
  );

  const trackPageView = useCallback(
    (page: 'home' | 'catalog' | 'product' | 'fittings' | 'cart' | 'find-us' | 'about', productId?: string) => {
      if (!authReady || isAdmin) return;
      const key = `${page}:${productId || ''}`;
      const now = Date.now();
      if (lastTrackedViewRef.current && lastTrackedViewRef.current.key === key && now - lastTrackedViewRef.current.at < 1500) {
        return;
      }
      lastTrackedViewRef.current = { key, at: now };

      const VISIT_WINDOW_MS = 30 * 60 * 1000;
      let isNewSiteVisit = true;
      try {
        const lastVisitRaw = window.localStorage.getItem('lz_last_visit_at');
        const lastVisitAt = lastVisitRaw ? Number(lastVisitRaw) : 0;
        if (Number.isFinite(lastVisitAt) && lastVisitAt > 0 && now - lastVisitAt < VISIT_WINDOW_MS) {
          isNewSiteVisit = false;
        } else {
          window.localStorage.setItem('lz_last_visit_at', String(now));
        }
      } catch {
        // ignore storage errors
      }

      let isNewProductView = false;
      if (page === 'product' && productId) {
        isNewProductView = true;
        try {
          const raw = window.sessionStorage.getItem('lz_viewed_products');
          const viewed: string[] = raw ? JSON.parse(raw) : [];
          if (Array.isArray(viewed) && viewed.includes(productId)) {
            isNewProductView = false;
          } else {
            const next = [...(Array.isArray(viewed) ? viewed : []), productId].slice(-200);
            window.sessionStorage.setItem('lz_viewed_products', JSON.stringify(next));
          }
        } catch {
          // ignore storage errors
        }
      }

      void fetch('/api/analytics/view', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        keepalive: true,
        body: JSON.stringify({
          page,
          ...(isNewProductView && productId ? { productId } : {}),
          countSiteVisit: isNewSiteVisit,
          countSectionView: true,
        }),
      }).catch(() => {});
    },
    [authReady, isAdmin]
  );

  const toggleFitting = useCallback(
    (product: Product) => {
      setFittingIds((prev) => {
        const exists = prev.includes(product.id);
        const next = toggleIdInList(prev, product.id);
        setWishlistIds(next);
        if (!exists) {
          recordProductInterest(product.id, 'fitting');
          trackAnalyticsEvent('cart_add', [product.id]);
        }
        showToast(
          exists
            ? `Убрано из корзины: ${product.title}`
            : `Добавлено в корзину: ${product.title}`
        );
        return next;
      });
    },
    [showToast, recordProductInterest, trackAnalyticsEvent]
  );

  const setFittingNote = useCallback((productId: string, note: string) => {
    setFittingNotes((prev) => {
      const next = { ...prev };
      const trimmed = note.slice(0, 200);
      if (trimmed.length === 0) delete next[productId];
      else next[productId] = trimmed;
      return next;
    });
  }, []);

  const clearFittings = useCallback(() => {
    setFittingIds([]);
    setWishlistIds([]);
    setFittingNotes({});
    showToast('Корзина очищена');
  }, [showToast]);

  const toggleWishlist = useCallback(
    (product: Product) => {
      toggleFitting(product);
    },
    [toggleFitting]
  );

  const clearWishlist = useCallback(() => {
    clearFittings();
  }, [clearFittings]);

  const placeOrder = useCallback(
    async (input: CheckoutFormInput): Promise<Order> => {
      if (cart.length === 0) {
        throw new Error('Корзина пуста');
      }
      const orderNumber = generateOrderNumber();
      const summary = calculateCartSummary(cart);
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderNumber,
          customerName: input.customerName.trim().slice(0, SCHEMA_LIMITS.orderNameMax),
          customerPhone: input.customerPhone.trim().slice(0, SCHEMA_LIMITS.orderPhoneMax),
          customerEmail: input.customerEmail.trim().slice(0, SCHEMA_LIMITS.orderEmailMax),
          deliveryAddress: input.deliveryAddress.trim().slice(0, SCHEMA_LIMITS.orderAddressMax),
          deliveryMethod: input.deliveryMethod,
          comment: input.comment.trim().slice(0, SCHEMA_LIMITS.orderCommentMax),
          items: cart.slice(0, SCHEMA_LIMITS.orderItemsMax).map((c) => ({
            productId: c.productId,
            title: c.title,
            price: c.price,
            size: c.size,
            quantity: c.quantity,
            image: c.image,
          })),
          totalAmount: summary.totalAmount,
          currency: 'BYN',
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Не удалось оформить заказ.');
      }
      const { order } = (await res.json()) as { order: Order };
      const updatedLocal = [order, ...loadLocalArray<Order>(LOCAL_ORDERS_KEY)].slice(0, 15);
      try {
        window.localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(updatedLocal));
      } catch {}
      setUserOrders(updatedLocal);
      setCart([]);
      showToast(`Заказ ${orderNumber} оформлен!`);
      return order;
    },
    [cart, showToast]
  );

  const updateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus) => {
      const data = await postAdminJson<{ order: Order }>('/api/admin/order-status', {
        orderId,
        status,
      });
      setAdminOrders((prev) => prev.map((o) => (o.id === orderId ? data.order : o)));
      showToast('Статус заказа обновлён');
    },
    [postAdminJson, showToast]
  );

  const seedInitialProductsToDb = useCallback(async (): Promise<number> => {
    showToast(`Каталог уже размещён локально (${asyncSeedProducts.length} позиций)`);
    return asyncSeedProducts.length;
  }, [asyncSeedProducts.length, showToast]);

  const uploadProductImage = useCallback(
    async (file: File, options?: { maxDim?: number; quality?: number }): Promise<string> => {
      const dataUrl = await compressImageFileToDataUrl(file, {
        maxDim: options?.maxDim ?? 1280,
        quality: options?.quality ?? 0.82,
      });
      const res = await postAdminJson<{ uploaded: boolean; url: string }>('/api/upload-image', {
        dataUrl,
      });
      return res.url;
    },
    [postAdminJson]
  );

  const saveProduct = useCallback(
    async (
      data: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>,
      existingId?: string
    ): Promise<string> => {
      const productId = existingId || createSafeDocId('prod');
      const cleanImages = data.images
        .map((url) => sanitizeImageUrl(url))
        .filter((url): url is string => Boolean(url))
        .slice(0, SCHEMA_LIMITS.productImagesMax);

      if (cleanImages.length === 0) {
        throw new Error('Добавьте хотя бы одно корректное изображение товара.');
      }

      const cleanMeasurements = sanitizeMeasurements(data.measurements);
      const targetStatus: ProductStatus = data.status === 'draft' ? 'draft' : 'published';

      const payload = await postAdminJson<{
        productId: string;
        state: CatalogStatePayload;
        feedItems: Record<string, unknown>;
      }>('/api/admin/product', {
        productId,
        product: {
          title: data.title.trim().slice(0, SCHEMA_LIMITS.productTitleMax),
          description: data.description.trim().slice(0, SCHEMA_LIMITS.productDescMax),
          price: Math.max(0, Math.min(SCHEMA_LIMITS.productPriceMax, Number(data.price) || 0)),
          currency: 'BYN',
          category: data.category,
          ...(typeof data.subCategory === 'string' && data.subCategory.trim()
            ? { subCategory: data.subCategory.trim().slice(0, 40) }
            : {}),
          sizes: data.sizes.slice(0, SCHEMA_LIMITS.productSizesMax),
          images: cleanImages,
          era: (data.era || '').trim().slice(0, SCHEMA_LIMITS.productEraMax),
          condition: (data.condition || '').trim().slice(0, SCHEMA_LIMITS.productConditionMax),
          ...(cleanMeasurements ? { measurements: cleanMeasurements } : {}),
          status: targetStatus,
          inStock: Boolean(data.inStock),
          featured: Boolean(data.featured),
        },
      });

      applyServerState(payload.state, payload.feedItems);
      showToast(
        targetStatus === 'published'
          ? existingId
            ? 'Изменения товара сохранены'
            : 'Товар добавлен и опубликован'
          : 'Товар скрыт в черновики'
      );
      return payload.productId;
    },
    [postAdminJson, applyServerState, showToast]
  );

  const setProductStatus = useCallback(
    async (productId: string, status: ProductStatus) => {
      const payload = await postAdminJson<{
        state: CatalogStatePayload;
        feedItems: Record<string, unknown>;
      }>('/api/admin/product-status', { productId, status });
      applyServerState(payload.state, payload.feedItems);
      showToast(status === 'published' ? 'Товар опубликован на сайте' : 'Товар переведён в черновики');
    },
    [postAdminJson, applyServerState, showToast]
  );

  const setProductInStock = useCallback(
    async (productId: string, inStock: boolean) => {
      setStockOverrides((prev) => ({ ...prev, [productId]: inStock }));
      try {
        const payload = await postAdminJson<{ state: CatalogStatePayload }>(
          '/api/admin/product-stock',
          { productId, inStock }
        );
        applyServerState(payload.state);
        showToast(inStock ? 'Товар отмечен: «В наличии»' : 'Товар отмечен: «ПРОДАНО»');
      } catch (err) {
        void refreshCatalogFromServer();
        throw err;
      }
    },
    [postAdminJson, applyServerState, refreshCatalogFromServer, showToast]
  );

  const resetAllStockOverrides = useCallback(async () => {
    const payload = await postAdminJson<{ state: CatalogStatePayload }>('/api/admin/reset-stock', {});
    applyServerState(payload.state);
    showToast('Все отметки «Продано» сброшены для всех пользователей');
  }, [postAdminJson, applyServerState, showToast]);

  const purgeProductsByIds = useCallback(
    async (productIds: string[]) => {
      if (productIds.length === 0) return;
      const payload = await postAdminJson<{
        state: CatalogStatePayload;
        feedItems: Record<string, unknown>;
      }>('/api/admin/purge-products', { productIds });
      applyServerState(payload.state, payload.feedItems);
    },
    [postAdminJson, applyServerState]
  );

  const deleteProduct = useCallback(
    async (productId: string) => {
      await purgeProductsByIds([productId]);
      showToast('Товар удалён из каталога');
    },
    [purgeProductsByIds, showToast]
  );

  useEffect(() => {
    if (!isAdmin || productsLoading || !remoteStateLoaded || autoPurgeRanRef.current) {
      return;
    }
    const expiredIds = findExpiredSoldProductIds(adminProductsRef.current, soldTimestamps);
    autoPurgeRanRef.current = true;
    if (expiredIds.length === 0) return;

    void purgeProductsByIds(expiredIds)
      .then(() => {
        showToast(`Автоочистка: удалено ${expiredIds.length} проданных позиций (старше 14 дней)`);
      })
      .catch(() => {
        autoPurgeRanRef.current = false;
      });
  }, [isAdmin, productsLoading, remoteStateLoaded, soldTimestamps, purgeProductsByIds, showToast]);

  const updateHeroSettings = useCallback(
    async (settings: Partial<HeroSettings>) => {
      const payload = await postAdminJson<{ state: CatalogStatePayload }>('/api/admin/hero', {
        patch: settings,
      });
      applyServerState(payload.state);
      showToast('Настройки главной страницы сохранены');
    },
    [postAdminJson, applyServerState, showToast]
  );

  const resetHeroSettings = useCallback(async () => {
    const payload = await postAdminJson<{ state: CatalogStatePayload }>('/api/admin/hero-reset', {});
    applyServerState(payload.state);
    showToast('Настройки афиши сброшены по умолчанию');
  }, [postAdminJson, applyServerState, showToast]);

  const updatePromoSettings = useCallback(
    async (settings: Partial<PromoBannerSettings>) => {
      const payload = await postAdminJson<{ state: CatalogStatePayload }>('/api/admin/promo', {
        patch: settings,
      });
      applyServerState(payload.state);
      showToast('Настройки промо-строки сохранены');
    },
    [postAdminJson, applyServerState, showToast]
  );

  const resetPromoSettings = useCallback(async () => {
    const payload = await postAdminJson<{ state: CatalogStatePayload }>('/api/admin/promo-reset', {});
    applyServerState(payload.state);
    showToast('Промо-строка сброшена по умолчанию');
  }, [postAdminJson, applyServerState, showToast]);

  const updateSaleSettings = useCallback(
    async (settings: Partial<SaleSettings>) => {
      const payload = await postAdminJson<{ state: CatalogStatePayload }>('/api/admin/sale', {
        patch: settings,
      });
      applyServerState(payload.state);
      showToast('Настройки скидок сохранены');
    },
    [postAdminJson, applyServerState, showToast]
  );

  const resetSaleSettings = useCallback(async () => {
    const payload = await postAdminJson<{ state: CatalogStatePayload }>('/api/admin/sale-reset', {});
    applyServerState(payload.state);
    showToast('Скидки полностью сброшены');
  }, [postAdminJson, applyServerState, showToast]);

  const saveCatalogOrder = useCallback(
    async (orderIds: string[]) => {
      setCustomSortOrder(orderIds);
      const payload = await postAdminJson<{ state: CatalogStatePayload }>('/api/admin/catalog-order', {
        orderIds,
      });
      applyServerState(payload.state);
      showToast(orderIds.length > 0 ? 'Порядок товаров в каталоге сохранён' : 'Порядок сброшен к стандартному');
    },
    [postAdminJson, applyServerState, showToast]
  );

  const importVkDrafts = useCallback(
    async (imageUrls: string[]): Promise<number> => {
      const existingBaseUrls = new Set(
        adminProductsRef.current.map((p) => (p.images[0] || '').split('?')[0]).filter(Boolean)
      );
      const drafts = imageUrls
        .filter((url) => !existingBaseUrls.has(url.split('?')[0]))
        .map((url) => {
          const d = buildDraftProductFromVkPhoto(url);
          return d ? { id: createSafeDocId('draft'), product: d } : null;
        })
        .filter((d): d is NonNullable<typeof d> => Boolean(d));

      if (drafts.length === 0) {
        showToast('Все найденные фото из этого альбома уже есть в черновиках');
        return 0;
      }

      const payload = await postAdminJson<{ added: number; state: CatalogStatePayload }>(
        '/api/admin/import-drafts',
        { drafts }
      );
      applyServerState(payload.state);
      showToast(`Сохранено ${payload.added} фото-черновиков из ВК`);
      return payload.added;
    },
    [postAdminJson, applyServerState, showToast]
  );

  const importVkItems = useCallback(
    async (
      items: Array<{
        title?: string;
        price?: number;
        size?: ProductSize;
        category?: ProductCategory;
        description?: string;
        image: string;
        measurements?: ProductMeasurements;
      }>
    ): Promise<number> => {
      const existingBaseUrls = new Set(
        adminProductsRef.current.map((p) => (p.images[0] || '').split('?')[0]).filter(Boolean)
      );
      const drafts = items
        .filter((item) => item.image && !existingBaseUrls.has(item.image.split('?')[0]))
        .map((item) => {
          const d = buildDraftProductFromVkItem(item);
          return d ? { id: createSafeDocId('draft'), product: d } : null;
        })
        .filter((d): d is NonNullable<typeof d> => Boolean(d));

      if (drafts.length === 0) {
        showToast('Все найденные товары из этого альбома уже добавлены');
        return 0;
      }

      const payload = await postAdminJson<{ added: number; state: CatalogStatePayload }>(
        '/api/admin/import-drafts',
        { drafts }
      );
      applyServerState(payload.state);
      showToast(`Успешно добавлено ${payload.added} товаров из альбома ВК!`);
      return payload.added;
    },
    [postAdminJson, applyServerState, showToast]
  );

  const value: StoreContextValue = {
    user,
    authReady,
    isAdmin,
    authError,
    signInWithGoogle,
    signOutUser,
    loginAdminWithPassword,
    logoutAdmin,
    changeAdminPassword,
    products,
    adminProducts,
    productsLoading,
    usingFallbackSeed,
    seedInitialProductsToDb,
    saveProduct,
    setProductStatus,
    setProductInStock,
    deleteProduct,
    uploadProductImage,
    importVkDrafts,
    importVkItems,
    cart,
    cartSummary,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    fittingIds,
    validFittingCount,
    fittingNotes,
    toggleFitting,
    setFittingNote,
    clearFittings,
    wishlistIds,
    validWishlistCount,
    toggleWishlist,
    clearWishlist,
    userOrders,
    adminOrders,
    newOrdersCount,
    placeOrder,
    updateOrderStatus,
    toastMessage,
    showToast,
    heroSettings,
    updateHeroSettings,
    resetHeroSettings,
    promoSettings,
    updatePromoSettings,
    resetPromoSettings,
    saleSettings,
    saleActive,
    updateSaleSettings,
    resetSaleSettings,
    resetAllStockOverrides,
    customSortOrder,
    saveCatalogOrder,
    customProducts,
    currency,
    setCurrency,
    interestStats,
    recordProductInterest,
    analyticsStats,
    refreshAnalytics,
    trackPageView,
    trackAnalyticsEvent,
    getSoldProductMeta,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside StoreProvider');
  }
  return ctx;
}
