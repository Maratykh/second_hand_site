import React, { useMemo, useState, useEffect } from 'react';
import {
  ArrowRight,
  BarChart2,
  Check,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  Image as ImageIcon,
  Info,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
  Tag,
  Trash2,
  TrendingUp,
  Upload,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Product, ProductCategory, ProductStatus } from '../types/store';
import { CATEGORY_LABELS, DEFAULT_STORE_PHOTOS, PRODUCT_CATEGORIES } from '../types/store';
import { downloadProductPhoto } from '../utils/downloadImage';
import { formatPriceBYN } from '../utils/storeLogic';
import { SafeImage } from '../components/SafeImage';
import { AdminProductFormModal } from '../components/admin/AdminProductFormModal';
import { AdminProductEditPage } from '../components/admin/AdminProductEditPage';
import { AdminAiImportModal } from '../components/admin/AdminAiImportModal';
import { AdminSalesTab } from '../components/admin/AdminSalesTab';
import { getLockoutStatus } from '../utils/adminAuth';
import type { AppRoute } from '../components/Header';

type AdminTab = 'inventory' | 'analytics' | 'sales' | 'hero' | 'settings';
type StockFilter = 'all' | 'in_stock' | 'sold';

interface AdminPageProps {
  editProductId?: string;
  onNavigate?: (route: AppRoute) => void;
}

export const AdminPage: React.FC<AdminPageProps> = ({ editProductId, onNavigate }) => {
  const {
    isAdmin,
    loginAdminWithPassword,
    logoutAdmin,
    changeAdminPassword,
    adminProducts,
    setProductInStock,
    setProductStatus,
    resetAllStockOverrides,
    deleteProduct,
    uploadProductImage,
    showToast,
    heroSettings,
    updateHeroSettings,
    resetHeroSettings,
    promoSettings,
    updatePromoSettings,
    resetPromoSettings,
    interestStats,
    analyticsStats,
    refreshAnalytics,
    saleSettings,
    saleActive,
  } = useStore();

  // Login form states
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Tab & inventory states
  const [activeTab, setActiveTab] = useState<AdminTab>('inventory');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showProductModal, setShowProductModal] = useState(false);
  const [showAiImportModal, setShowAiImportModal] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [analyticsChartDays, setAnalyticsChartDays] = useState<7 | 30>(7);
  const [sectionMode, setSectionMode] = useState<'entry' | 'all'>('entry');
  const [topPeriod, setTopPeriod] = useState<'all' | '7d' | 'today'>('all');
  const [topStockFilter, setTopStockFilter] = useState<'all' | 'in_stock'>('all');

  // Hero settings form states
  const [heroBadgeInput, setHeroBadgeInput] = useState(heroSettings?.badge || '');
  const [heroTitleInput, setHeroTitleInput] = useState(heroSettings?.title || '');
  const [heroDescInput, setHeroDescInput] = useState(heroSettings?.description || '');
  const [heroBannerInput, setHeroBannerInput] = useState(heroSettings?.bannerImage || '');
  const [heroUploadLoading, setHeroUploadLoading] = useState(false);
  const [storePhotosInput, setStorePhotosInput] = useState<string[]>(
    heroSettings?.storePhotos && heroSettings.storePhotos.length > 0
      ? heroSettings.storePhotos
      : [...DEFAULT_STORE_PHOTOS]
  );
  const [findUsPhotosInput, setFindUsPhotosInput] = useState<string[]>(
    heroSettings?.findUsPhotos || []
  );
  const [galleryUploadingTarget, setGalleryUploadingTarget] = useState<'store' | 'findUs' | null>(null);

  // Promo announcement form states
  const [promoEnabledInput, setPromoEnabledInput] = useState(promoSettings?.enabled ?? true);
  const [promoBadgeInput, setPromoBadgeInput] = useState(promoSettings?.badge || '🔥 СВЕЖИЙ ДРОП');
  const [promoTextInput, setPromoTextInput] = useState(promoSettings?.text || '');
  const [promoLinkTextInput, setPromoLinkTextInput] = useState(promoSettings?.linkText || 'Смотреть каталог →');

  useEffect(() => {
    if (heroSettings) {
      setHeroBadgeInput(heroSettings.badge);
      setHeroTitleInput(heroSettings.title);
      setHeroDescInput(heroSettings.description);
      setHeroBannerInput(heroSettings.bannerImage);
      setStorePhotosInput(
        heroSettings.storePhotos && heroSettings.storePhotos.length > 0
          ? heroSettings.storePhotos
          : [...DEFAULT_STORE_PHOTOS]
      );
      setFindUsPhotosInput(heroSettings.findUsPhotos || []);
    }
  }, [heroSettings]);

  useEffect(() => {
    if (promoSettings) {
      setPromoEnabledInput(promoSettings.enabled);
      setPromoBadgeInput(promoSettings.badge || '🔥 СВЕЖИЙ ДРОП');
      setPromoTextInput(promoSettings.text);
      setPromoLinkTextInput(promoSettings.linkText || 'Смотреть каталог →');
    }
  }, [promoSettings]);

  // Password change states
  const [newPassInput, setNewPassInput] = useState('');
  const [confirmPassInput, setConfirmPassInput] = useState('');
  const [passChangeSuccess, setPassChangeSuccess] = useState(false);
  const [passChangeError, setPassChangeError] = useState<string | null>(null);

  // Lockout status
  const lockout = getLockoutStatus();

  // 1. Stock Statistics
  const inStockItems = useMemo(
    () => adminProducts.filter((p) => p.inStock),
    [adminProducts]
  );

  const soldItems = useMemo(
    () => adminProducts.filter((p) => !p.inStock),
    [adminProducts]
  );

  const totalValueByn = useMemo(
    () => inStockItems.reduce((acc, p) => acc + (Number(p.price) || 0), 0),
    [inStockItems]
  );

  const totalValueRub = useMemo(
    () => Math.round(totalValueByn * 30),
    [totalValueByn]
  );

  const soldValueByn = useMemo(
    () => soldItems.reduce((acc, p) => acc + (Number(p.price) || 0), 0),
    [soldItems]
  );

  const avgPriceByn = useMemo(
    () => (inStockItems.length > 0 ? Math.round(totalValueByn / inStockItems.length) : 0),
    [inStockItems, totalValueByn]
  );

  // 2. Category Stats
  const categoryStats = useMemo(() => {
    const map: Record<string, { total: number; inStock: number; value: number }> = {};
    PRODUCT_CATEGORIES.forEach((cat) => {
      map[cat.key] = { total: 0, inStock: 0, value: 0 };
    });
    adminProducts.forEach((p) => {
      const key = p.category || 'other';
      if (!map[key]) map[key] = { total: 0, inStock: 0, value: 0 };
      map[key].total++;
      if (p.inStock) {
        map[key].inStock++;
        map[key].value += Number(p.price) || 0;
      }
    });
    return map;
  }, [adminProducts]);

  // 3. Customer Interest Ranking (fittings & wishlist)
  const topInterestProducts = useMemo(() => {
    return adminProducts
      .map((p) => {
        const stats = interestStats[p.id] || { fittings: 0, wishlist: 0 };
        const score = stats.fittings * 2 + stats.wishlist;
        return {
          product: p,
          fittings: stats.fittings,
          wishlist: stats.wishlist,
          score,
        };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
  }, [adminProducts, interestStats]);

  // 4. Cookie-free Site & Product View Stats
  const todayMinskKey = useMemo(
    () => new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().slice(0, 10),
    []
  );

  const formatDayLabel = (isoKey: string): string => {
    const parts = isoKey.split('-');
    return parts.length === 3 ? `${parts[2]}.${parts[1]}` : isoKey;
  };

  const recentDailyTraffic = useMemo(() => {
    const days: Array<{ key: string; label: string; siteViews: number; productViews: number }> = [];
    for (let i = analyticsChartDays - 1; i >= 0; i--) {
      const ms = Date.now() + 3 * 60 * 60 * 1000 - i * 24 * 60 * 60 * 1000;
      const key = new Date(ms).toISOString().slice(0, 10);
      days.push({
        key,
        label: formatDayLabel(key),
        siteViews: analyticsStats?.dailySiteViews?.[key] || 0,
        productViews: analyticsStats?.dailyProductViews?.[key] || 0,
      });
    }
    return days;
  }, [analyticsStats, analyticsChartDays]);

  const topViewedProducts = useMemo(() => {
    let viewMap: Record<string, number> = {};
    if (topPeriod === 'all') {
      viewMap = analyticsStats?.productViews || {};
    } else if (topPeriod === 'today') {
      viewMap = analyticsStats?.dailyProductViewMap?.[todayMinskKey] || {};
    } else {
      const dailyMap = analyticsStats?.dailyProductViewMap || {};
      for (let i = 0; i < 7; i++) {
        const ms = Date.now() + 3 * 60 * 60 * 1000 - i * 24 * 60 * 60 * 1000;
        const key = new Date(ms).toISOString().slice(0, 10);
        const dayRows = dailyMap[key];
        if (!dayRows || typeof dayRows !== 'object') continue;
        for (const [id, count] of Object.entries(dayRows)) {
          if (typeof count === 'number' && count > 0) {
            viewMap[id] = (viewMap[id] || 0) + count;
          }
        }
      }
    }

    const cartMap = analyticsStats?.productCartAdds || {};
    const orderMap = analyticsStats?.productOrderClicks || {};
    const productById = new Map(adminProducts.map((p) => [p.id, p]));
    return Object.entries(viewMap)
      .map(([id, views]) => ({
        product: productById.get(id),
        id,
        views,
        cartAdds: cartMap[id] || 0,
        orderClicks: orderMap[id] || 0,
      }))
      .filter((row): row is { product: Product; id: string; views: number; cartAdds: number; orderClicks: number } => {
        if (!row.product || row.views <= 0) return false;
        if (topStockFilter === 'in_stock' && !row.product.inStock) return false;
        return true;
      })
      .sort((a, b) => b.views - a.views)
      .slice(0, 10);
  }, [analyticsStats, adminProducts, topPeriod, topStockFilter, todayMinskKey]);

  const sectionBreakdown = useMemo(() => {
    const pv = analyticsStats?.pageViews || {};
    const sv = analyticsStats?.sectionViews || {};
    const legacyFittings = pv.fittings || 0;
    const entryRows = [
      { key: 'home', label: 'Главная', count: pv.home || 0, note: '' },
      { key: 'catalog', label: 'Каталог', count: pv.catalog || 0, note: '' },
      { key: 'product', label: 'Карточки', count: pv.product || 0, note: '' },
      {
        key: 'cart',
        label: 'Корзина',
        count: (pv.cart || 0) + legacyFittings,
        note: legacyFittings > 0 ? `архив прим.: ${legacyFittings}` : '',
      },
      { key: 'find-us', label: 'Как нас найти?', count: pv['find-us'] || 0, note: '' },
      { key: 'about', label: 'О проекте', count: pv.about || 0, note: '' },
    ];
    const allRows = [
      { key: 'home', label: 'Главная', count: sv.home || 0, note: '' },
      { key: 'catalog', label: 'Каталог', count: sv.catalog || 0, note: '' },
      { key: 'product', label: 'Карточки', count: sv.product || 0, note: '' },
      { key: 'cart', label: 'Корзина', count: (sv.cart || 0) + (sv.fittings || 0), note: '' },
      { key: 'find-us', label: 'Как нас найти?', count: sv['find-us'] || 0, note: '' },
      { key: 'about', label: 'О проекте', count: sv.about || 0, note: '' },
    ];
    const activeRows = sectionMode === 'entry' ? entryRows : allRows;
    const sum = activeRows.reduce((acc, r) => acc + r.count, 0);
    return { rows: activeRows, sum };
  }, [analyticsStats, sectionMode]);

  // Filtering + Searching for inventory tab
  const filteredProducts = useMemo(() => {
    let list = adminProducts;

    if (stockFilter === 'in_stock') {
      list = list.filter((p) => p.inStock);
    } else if (stockFilter === 'sold') {
      list = list.filter((p) => !p.inStock);
    }

    if (searchQuery.trim()) {
      const tokens = searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
      list = list.filter((p) => {
        const titleMatch = (p.title || '').toLowerCase();
        const descMatch = (p.description || '').toLowerCase();
        const categoryMatch = (CATEGORY_LABELS[p.category] || '').toLowerCase();
        const sizeMatch = (p.sizes || []).join(' ').toLowerCase();
        const extraMatch = `${p.id} ${p.era || ''} ${p.condition || ''}`.toLowerCase();
        const combined = `${titleMatch} ${descMatch} ${categoryMatch} ${sizeMatch} ${extraMatch}`;

        return tokens.every((token) => combined.includes(token));
      });
    }

    return list;
  }, [adminProducts, stockFilter, searchQuery]);

  // Handlers
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);

    try {
      const res = await loginAdminWithPassword(usernameInput, passwordInput, rememberMe);
      if (!res.success) {
        setLoginError(res.error || 'Неверный логин или пароль');
      }
    } finally {
      setLoginLoading(false);
    }
  };

  const handleStockToggle = async (productId: string, currentInStock: boolean) => {
    setUpdatingId(productId);
    try {
      await setProductInStock(productId, !currentInStock);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDelete = async (productId: string, title: string) => {
    if (confirm(`Удалить вещь «${title}» из каталога?`)) {
      await deleteProduct(productId);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassChangeError(null);
    setPassChangeSuccess(false);

    if (newPassInput.length < 6) {
      setPassChangeError('Пароль должен содержать минимум 6 символов');
      return;
    }
    if (newPassInput !== confirmPassInput) {
      setPassChangeError('Пароли не совпадают');
      return;
    }

    try {
      const success = await changeAdminPassword(newPassInput);
      if (success) {
        setPassChangeSuccess(true);
        setNewPassInput('');
        setConfirmPassInput('');
        showToast('Пароль успешно обновлён на всех устройствах!');
      } else {
        setPassChangeError('Ошибка при сохранении пароля');
      }
    } catch (err) {
      setPassChangeError(err instanceof Error ? err.message : 'Ошибка при сохранении пароля');
    }
  };

  const handleSaveHero = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateHeroSettings({
        badge: heroBadgeInput.trim(),
        title: heroTitleInput.trim(),
        description: heroDescInput.trim(),
        bannerImage: heroBannerInput.trim() || '/assets/images/hero_banner.jpg',
        storePhotos: storePhotosInput,
        findUsPhotos: findUsPhotosInput,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Не удалось сохранить афишу');
    }
  };

  const handleGalleryUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'store' | 'findUs'
  ) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const current = target === 'store' ? storePhotosInput : findUsPhotosInput;
    const maxCount = 24;
    const remainingSlots = Math.max(0, maxCount - current.length);
    if (remainingSlots === 0) {
      showToast(`Достигнут лимит в ${maxCount} фото для этой галереи`);
      e.target.value = '';
      return;
    }

    const files = Array.from(fileList).slice(0, remainingSlots);
    setGalleryUploadingTarget(target);
    try {
      const uploadedUrls: string[] = [];
      for (const file of files) {
        const url = await uploadProductImage(file, { maxDim: 1400, quality: 0.82 });
        uploadedUrls.push(url);
      }
      const next = [...current, ...uploadedUrls].slice(0, maxCount);
      if (target === 'store') {
        setStorePhotosInput(next);
      } else {
        setFindUsPhotosInput(next);
      }
      showToast(
        `Добавлено фото: ${uploadedUrls.length}. Нажмите «Сохранить настройки афиши», чтобы применить`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Не удалось загрузить фото в галерею');
    } finally {
      setGalleryUploadingTarget(null);
      e.target.value = '';
    }
  };

  const moveGalleryPhoto = (target: 'store' | 'findUs', index: number, delta: -1 | 1) => {
    const setter = target === 'store' ? setStorePhotosInput : setFindUsPhotosInput;
    setter((prev) => {
      const nextIndex = index + delta;
      if (nextIndex < 0 || nextIndex >= prev.length) return prev;
      const copy = [...prev];
      [copy[index], copy[nextIndex]] = [copy[nextIndex], copy[index]];
      return copy;
    });
  };

  const removeGalleryPhoto = (target: 'store' | 'findUs', index: number) => {
    const setter = target === 'store' ? setStorePhotosInput : setFindUsPhotosInput;
    setter((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSavePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updatePromoSettings({
        enabled: promoEnabledInput,
        badge: promoBadgeInput.trim(),
        text: promoTextInput.trim(),
        linkText: promoLinkTextInput.trim(),
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Не удалось сохранить промо-строку');
    }
  };

  const handleApplyPromoPreset = (badge: string, text: string, link: string) => {
    setPromoEnabledInput(true);
    setPromoBadgeInput(badge);
    setPromoTextInput(text);
    setPromoLinkTextInput(link);
  };

  const handleHeroFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setHeroUploadLoading(true);
    try {
      const url = await uploadProductImage(file, { maxDim: 1280, quality: 0.78 });
      setHeroBannerInput(url);
      showToast('Фото афиши загружено и готово к сохранению');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Не удалось обработать фото');
    } finally {
      setHeroUploadLoading(false);
      e.target.value = '';
    }
  };

  const handleSetProductAsHero = async (imageUrl: string) => {
    setHeroBannerInput(imageUrl);
    try {
      await updateHeroSettings({ bannerImage: imageUrl });
      showToast('Фото вещи установлено на главную афишу!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Не удалось обновить афишу');
    }
  };

  const handleExportJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(adminProducts, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `lavka_zombie_catalog_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    showToast('База данных скачана в JSON');
  };

  // Login Screen if not authenticated
  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 sm:py-24">
        <div className="bg-[#111114] border border-zinc-800 p-7 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-full bg-[#A3E635]/10 border border-[#A3E635]/30 flex items-center justify-center mx-auto text-[#A3E635]">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="font-display text-2xl font-bold text-white uppercase tracking-tight">
              Вход для сотрудников
            </h1>
          </div>

          {lockout.isLocked && (
            <div className="p-3 bg-red-950/60 border border-red-800 text-xs text-red-300 leading-relaxed">
              ⛔ Слишком много неверных попыток. Вход временно заблокирован на{' '}
              <strong>{Math.ceil(lockout.remainingSeconds / 60)} мин.</strong>
            </div>
          )}

          {loginError && !lockout.isLocked && (
            <div className="p-3 bg-red-950/60 border border-red-800 text-xs text-red-300">
              {loginError}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs uppercase tracking-wider font-semibold text-zinc-400 mb-1.5">
                Логин
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  autoComplete="username"
                  autoCorrect="off"
                  autoCapitalize="none"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="Логин"
                  disabled={lockout.isLocked || loginLoading}
                  className="w-full bg-[#18181B] border border-zinc-700/80 pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[#A3E635]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider font-semibold text-zinc-400 mb-1.5">
                Пароль
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••••••••••"
                  disabled={lockout.isLocked || loginLoading}
                  className="w-full bg-[#18181B] border border-zinc-700/80 pl-10 pr-10 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[#A3E635]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-zinc-400 pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="accent-[#A3E635]"
                />
                <span>Запомнить на этом устройстве</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={lockout.isLocked || loginLoading}
              className="w-full mt-2 py-3 bg-[#A3E635] text-[#09090B] font-bold text-sm uppercase tracking-wider hover:bg-lime-300 transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loginLoading ? (
                <span>Проверка...</span>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>Войти в панель</span>
                </>
              )}
            </button>
          </form>

          <div className="pt-2 border-t border-zinc-800 text-[11px] text-zinc-500 leading-relaxed flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#A3E635] shrink-0" />
            <span>Защищено серверным хэшем scrypt, HttpOnly-сессией и блокировкой при переборе паролей.</span>
          </div>
        </div>
      </div>
    );
  }

  // Dedicated full-page product settings / editor view
  if (editProductId) {
    return (
      <AdminProductEditPage
        productId={editProductId}
        onNavigate={onNavigate}
        onBack={() => {
          if (onNavigate) {
            onNavigate({ page: 'admin' });
          } else {
            window.history.pushState(null, '', '/admin');
          }
        }}
      />
    );
  }

  // Authenticated Admin Dashboard
  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-zinc-800/80 pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-semibold bg-[#A3E635]/15 text-[#A3E635] border border-[#A3E635]/30">
              <ShieldCheck className="w-3.5 h-3.5" /> Панель управления
            </span>
            <span className="text-xs text-zinc-500">База: {adminProducts.length} позиций</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white uppercase mt-2">
            {activeTab === 'inventory' && 'Инвентарь и склад'}
            {activeTab === 'analytics' && 'Аналитика и спрос'}
            {activeTab === 'sales' && 'Скидки и распродажа'}
            {activeTab === 'hero' && 'Афиша, Главная & Промо-строка'}
            {activeTab === 'settings' && 'Безопасность и бэкап'}
          </h1>
        </div>

        {/* Tab switcher + Logout */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1 p-1 bg-[#111114] border border-zinc-800" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'inventory'}
              onClick={() => setActiveTab('inventory')}
              className={`px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'inventory'
                  ? 'bg-[#A3E635] text-[#09090B]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Товары ({adminProducts.length})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'analytics'}
              onClick={() => {
                setActiveTab('analytics');
                void refreshAnalytics();
              }}
              className={`px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'analytics'
                  ? 'bg-[#A3E635] text-[#09090B]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <BarChart2 className="w-3.5 h-3.5" />
              <span>Аналитика</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'sales'}
              onClick={() => setActiveTab('sales')}
              className={`px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'sales'
                  ? 'bg-[#A3E635] text-[#09090B]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>
                Скидки
                {Object.keys(saleSettings.items || {}).length > 0
                  ? ` (${Object.keys(saleSettings.items || {}).length})`
                  : ''}
              </span>
              {saleActive && (
                <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'hero'}
              onClick={() => setActiveTab('hero')}
              className={`px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'hero'
                  ? 'bg-[#A3E635] text-[#09090B]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Афиша & Акции</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'settings'}
              onClick={() => setActiveTab('settings')}
              className={`px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'settings'
                  ? 'bg-[#A3E635] text-[#09090B]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Пароль & Бэкап</span>
            </button>
          </div>

          <button
            type="button"
            onClick={logoutAdmin}
            title="Выйти из режима администратора"
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-400 hover:text-red-400 bg-[#111114] border border-zinc-800 hover:border-red-900/50 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Выйти</span>
          </button>
        </div>
      </div>

      {/* TAB 1: INVENTORY & STOCK MANAGEMENT */}
      {activeTab === 'inventory' && (
        <div className="space-y-6">
          {/* Quick Stats Grid */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
            <button
              type="button"
              onClick={() => setStockFilter('all')}
              className={`p-3 sm:p-4 bg-[#111114] border text-left transition-colors cursor-pointer ${
                stockFilter === 'all'
                  ? 'border-zinc-500 ring-1 ring-zinc-500'
                  : 'border-zinc-800/80 hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] sm:text-xs text-zinc-400 uppercase font-medium">Всего</span>
                <Package className="w-4 h-4 text-zinc-400 hidden xs:block" />
              </div>
              <p className="font-mono tabular-nums text-xl sm:text-3xl font-bold text-white mt-1 sm:mt-2">
                {adminProducts.length}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setStockFilter('in_stock')}
              className={`p-3 sm:p-4 bg-[#111114] border text-left transition-colors cursor-pointer ${
                stockFilter === 'in_stock'
                  ? 'border-[#A3E635] ring-1 ring-[#A3E635]'
                  : 'border-zinc-800/80 hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] sm:text-xs text-zinc-400 uppercase font-medium">В наличии</span>
                <span className="w-2.5 h-2.5 rounded-full bg-[#A3E635]"></span>
              </div>
              <p className="font-mono tabular-nums text-xl sm:text-3xl font-bold text-[#A3E635] mt-1 sm:mt-2">
                {inStockItems.length}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setStockFilter('sold')}
              className={`p-3 sm:p-4 bg-[#111114] border text-left transition-colors cursor-pointer ${
                stockFilter === 'sold'
                  ? 'border-red-500 ring-1 ring-red-500'
                  : 'border-zinc-800/80 hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] sm:text-xs text-zinc-400 uppercase font-medium">Продано</span>
                <span className="w-2.5 h-2.5 rounded-full bg-red-500"></span>
              </div>
              <p className="font-mono tabular-nums text-xl sm:text-3xl font-bold text-red-400 mt-1 sm:mt-2">
                {soldItems.length}
              </p>
            </button>
          </div>

          {/* Search Bar + Fast Add Button */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-[#111114] border border-zinc-800 p-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Быстрый поиск: Carhartt, Adidas, худи, куртка, S, M, XL..."
                className="w-full bg-[#18181B] border border-zinc-700/60 pl-9 pr-8 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[#A3E635]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAiImportModal(true)}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] bg-[#18181B] border border-[#A3E635]/60 hover:bg-[#A3E635]/10 text-[#A3E635] text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer shrink-0"
              >
                <Sparkles className="w-4 h-4" />
                <span>AI Дроп (по фото)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (onNavigate) {
                    onNavigate({ page: 'admin', editProductId: 'new' });
                  } else {
                    window.history.pushState(null, '', '/admin?edit=new');
                  }
                }}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] bg-[#A3E635] text-[#09090B] text-xs font-bold uppercase tracking-wider hover:bg-lime-300 transition-colors cursor-pointer shrink-0 shadow-lg shadow-lime-950/40"
              >
                <Plus className="w-4 h-4" />
                <span>Быстро добавить вещь</span>
              </button>
            </div>
          </div>

          {/* Items Counter */}
          <div className="flex items-center justify-between text-xs text-zinc-400 px-1">
            <span>
              Показано позиций: <strong className="text-white">{filteredProducts.length}</strong>
              {searchQuery && ` по запросу «${searchQuery}»`}
            </span>
            <span className="text-zinc-500 hidden sm:inline">
              💡 Нажмите на переключатель статуса для мгновенной смены (В наличии / Продано)
            </span>
          </div>

          {/* Products Inventory Table */}
          <div className="bg-[#111114] border border-zinc-800 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#18181B] border-b border-zinc-800 text-[11px] uppercase tracking-wider text-zinc-400">
                <tr>
                  <th className="py-3 px-4 w-16">Фото</th>
                  <th className="py-3 px-4">Название и Категория</th>
                  <th className="py-3 px-4 w-28">Цена</th>
                  <th className="py-3 px-4 w-28 whitespace-nowrap">Размер</th>
                  <th className="py-3 px-4 w-44">Статус на сайте</th>
                  <th className="py-3 px-4 w-36 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60 font-sans">
                {filteredProducts.slice(0, 100).map((product) => {
                  const isUpdating = updatingId === product.id;
                  const priceByn = product.price || 0;
                  const priceRub = (product as { priceRub?: number }).priceRub || Math.round(priceByn * 30);

                  return (
                    <tr
                      key={product.id}
                      className={`hover:bg-[#18181B]/60 transition-colors ${
                        !product.inStock ? 'opacity-60 bg-[#0d0d0f]' : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="w-12 h-14 bg-[#141417] border border-zinc-800 overflow-hidden shrink-0">
                          <SafeImage
                            src={product.images[0]}
                            alt={product.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <p className="font-semibold text-white line-clamp-1">{product.title}</p>
                        <div className="flex items-center gap-2 mt-0.5 text-xs text-zinc-400">
                          <span className="px-1.5 py-0.2 bg-zinc-800 text-[10px] uppercase font-mono text-zinc-300">
                            {CATEGORY_LABELS[product.category] || product.category}
                          </span>
                          {product.status === 'draft' && (
                            <button
                              type="button"
                              onClick={() => void setProductStatus(product.id, 'published')}
                              title="Нажмите, чтобы опубликовать черновик"
                              className="px-1.5 py-0.2 bg-amber-950/60 border border-amber-700/70 text-[10px] uppercase font-mono text-amber-300 hover:bg-amber-900/60 cursor-pointer"
                            >
                              Черновик (опубликовать)
                            </button>
                          )}
                          {product.measurements?.width && (
                            <span className="text-zinc-500 text-[11px]">
                              Грудь: {product.measurements.width}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-mono font-bold text-white text-sm">
                          {formatPriceBYN(priceByn)}
                        </p>
                        <p className="font-mono text-[11px] text-zinc-500">{priceRub} RUB</p>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-block whitespace-nowrap font-mono text-xs font-semibold text-zinc-200 bg-zinc-800/80 px-2 py-0.5 border border-zinc-700/60">
                          {(product.sizes || []).join(', ') || 'OS'}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() => handleStockToggle(product.id, product.inStock)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer border ${
                            product.inStock
                              ? 'bg-lime-950/40 text-[#A3E635] border-lime-800/60 hover:bg-lime-900/60'
                              : 'bg-red-950/40 text-red-400 border-red-800/60 hover:bg-red-900/60'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              product.inStock ? 'bg-[#A3E635]' : 'bg-red-400'
                            }`}
                          ></span>
                          <span>{product.inStock ? 'В наличии' : 'Продано'}</span>
                        </button>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              if (onNavigate) {
                                onNavigate({ page: 'admin', editProductId: product.id });
                              } else {
                                window.history.pushState(null, '', `/admin?edit=${product.id}`);
                              }
                            }}
                            title="Редактировать вещь"
                            className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadProductPhoto(product.images[0], product.title, 0)
                            }
                            title="Скачать фото"
                            className="p-1.5 text-zinc-400 hover:text-[#A3E635] hover:bg-zinc-800 transition-colors cursor-pointer"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(product.id, product.title)}
                            title="Удалить из каталога"
                            className="p-1.5 text-zinc-400 hover:text-red-400 hover:bg-zinc-800 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {filteredProducts.length > 100 && (
            <p className="text-center text-xs text-zinc-500 py-2">
              Отображаются первые 100 позиций. Воспользуйтесь строкой поиска выше, чтобы мгновенно найти любую конкретную вещь.
            </p>
          )}
        </div>
      )}

      {/* TAB 2: WAREHOUSE & DEMAND ANALYTICS */}
      {activeTab === 'analytics' && (
        <div className="space-y-8">
          {/* Cookie-Free Site & Item View Stats */}
          <div className="bg-[#111114] border border-zinc-800 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#A3E635]" />
                <h2 className="font-display text-lg font-bold text-white uppercase">
                  Просмотры сайта и карточек (без cookies)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => void refreshAnalytics()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#18181B] border border-zinc-700 hover:border-[#A3E635] text-xs text-zinc-200 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Обновить</span>
              </button>
            </div>

            {(() => {
              const totalSiteViews = analyticsStats?.totalSiteViews ?? 0;
              const totalProductViews = analyticsStats?.totalProductViews ?? 0;
              const todaySiteViews = analyticsStats?.dailySiteViews?.[todayMinskKey] ?? 0;
              const todayProductViews = analyticsStats?.dailyProductViews?.[todayMinskKey] ?? 0;
              const totalCartAdds = analyticsStats?.totalCartAdds ?? 0;
              const todayCartAdds = analyticsStats?.dailyCartAdds?.[todayMinskKey] ?? 0;
              const totalOrderClicks = analyticsStats?.totalOrderClicks ?? 0;
              const todayOrderClicks = analyticsStats?.dailyOrderClicks?.[todayMinskKey] ?? 0;
              const overallDepth =
                totalSiteViews > 0 ? (totalProductViews / totalSiteViews).toFixed(1) : '0.0';
              const maxSite = Math.max(1, ...recentDailyTraffic.map((x) => x.siteViews));
              const maxProduct = Math.max(1, ...recentDailyTraffic.map((x) => x.productViews));
              const periodSiteSum = recentDailyTraffic.reduce((s, d) => s + d.siteViews, 0);
              const periodProductSum = recentDailyTraffic.reduce((s, d) => s + d.productViews, 0);
              const periodDepth =
                periodSiteSum > 0 ? (periodProductSum / periodSiteSum).toFixed(1) : '0.0';

              return (
                <>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <div className="bg-[#09090B] border border-zinc-800/80 p-4">
                      <p className="text-[11px] uppercase text-zinc-400">Открытий сайта (всего)</p>
                      <p className="font-mono text-2xl font-bold text-white mt-1">
                        {totalSiteViews}
                      </p>
                      <p className="text-[11px] text-[#A3E635] mt-1 font-mono">
                        Сегодня: {todaySiteViews}
                      </p>
                    </div>
                    <div className="bg-[#09090B] border border-zinc-800/80 p-4">
                      <p className="text-[11px] uppercase text-zinc-400">Просмотров вещей</p>
                      <p className="font-mono text-2xl font-bold text-sky-400 mt-1">
                        {totalProductViews}
                      </p>
                      <p className="text-[11px] text-zinc-400 mt-1 font-mono">
                        Сегодня: {todayProductViews} · {overallDepth} / визит
                      </p>
                    </div>
                    <div className="bg-[#09090B] border border-zinc-800/80 p-4">
                      <p className="text-[11px] uppercase text-zinc-400">В корзину</p>
                      <p className="font-mono text-2xl font-bold text-amber-400 mt-1">
                        {totalCartAdds}
                      </p>
                      <p className="text-[11px] text-zinc-400 mt-1 font-mono">
                        {totalCartAdds > 0
                          ? `Сегодня: ${todayCartAdds}`
                          : 'Копится с обновления'}
                      </p>
                    </div>
                    <div className="bg-[#09090B] border border-zinc-800/80 p-4">
                      <p className="text-[11px] uppercase text-zinc-400">Кликов «Заказать»</p>
                      <p className="font-mono text-2xl font-bold text-[#A3E635] mt-1">
                        {totalOrderClicks}
                      </p>
                      <p className="text-[11px] text-zinc-400 mt-1 font-mono">
                        {totalOrderClicks > 0
                          ? `Сегодня: ${todayOrderClicks}`
                          : 'Копится с обновления'}
                      </p>
                    </div>
                  </div>

                  {/* Section Breakdown */}
                  <div className="bg-[#09090B] border border-zinc-800/80 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                          Разделы сайта
                        </p>
                        <div className="inline-flex border border-zinc-800 bg-[#111114]">
                          <button
                            type="button"
                            onClick={() => setSectionMode('entry')}
                            className={`px-2.5 py-1 text-[11px] font-mono cursor-pointer transition-colors ${
                              sectionMode === 'entry'
                                ? 'bg-[#A3E635] text-[#09090B] font-bold'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            Точки входа
                          </button>
                          <button
                            type="button"
                            onClick={() => setSectionMode('all')}
                            className={`px-2.5 py-1 text-[11px] font-mono cursor-pointer transition-colors ${
                              sectionMode === 'all'
                                ? 'bg-[#A3E635] text-[#09090B] font-bold'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            Все переходы
                          </button>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono text-zinc-500">
                        {sectionMode === 'entry'
                          ? `Сумма входов: ${sectionBreakdown.sum} (все визиты)`
                          : sectionBreakdown.sum > 0
                          ? `Всего открытий разделов: ${sectionBreakdown.sum}`
                          : 'Копится с момента обновления'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                      {sectionBreakdown.rows.map((row) => (
                        <div
                          key={row.key}
                          className="bg-[#111114] border border-zinc-800/80 px-3 py-2.5"
                        >
                          <p className="text-[11px] text-zinc-400 truncate">{row.label}</p>
                          <p className="font-mono text-lg font-bold text-white mt-0.5 tabular-nums">
                            {row.count}
                          </p>
                          {row.note && (
                            <p className="text-[10px] font-mono text-zinc-500 truncate mt-0.5">
                              {row.note}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-1">
                    <div className="lg:col-span-5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                          Активность по дням
                        </p>
                        <div className="inline-flex border border-zinc-800 bg-[#09090B]">
                          <button
                            type="button"
                            onClick={() => setAnalyticsChartDays(7)}
                            className={`px-2 py-0.5 text-[11px] font-mono cursor-pointer ${
                              analyticsChartDays === 7
                                ? 'bg-[#A3E635] text-[#09090B] font-bold'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            7 дн
                          </button>
                          <button
                            type="button"
                            onClick={() => setAnalyticsChartDays(30)}
                            className={`px-2 py-0.5 text-[11px] font-mono cursor-pointer ${
                              analyticsChartDays === 30
                                ? 'bg-[#A3E635] text-[#09090B] font-bold'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            30 дн
                          </button>
                        </div>
                      </div>

                      <div className="bg-[#09090B] border border-zinc-800/80 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-zinc-400 pb-2 border-b border-zinc-800/80">
                          <div className="flex items-center gap-3">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="w-2.5 h-1.5 bg-[#A3E635] inline-block" />
                              Визиты
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className="w-2.5 h-1.5 bg-sky-400 inline-block" />
                              Вещи
                            </span>
                          </div>
                          <span className="text-zinc-300">Среднее: {periodDepth} вещ./виз.</span>
                        </div>

                        <div className={`space-y-2.5 ${analyticsChartDays === 30 ? 'max-h-[420px] overflow-y-auto pr-1' : ''}`}>
                          {recentDailyTraffic.map((d) => {
                            const sitePct = Math.round((d.siteViews / maxSite) * 100);
                            const prodPct = Math.round((d.productViews / maxProduct) * 100);
                            const dayRatio =
                              d.siteViews > 0 ? (d.productViews / d.siteViews).toFixed(1) : '—';
                            return (
                              <div
                                key={d.key}
                                className="grid grid-cols-[44px_1fr_auto] items-center gap-2.5 text-xs font-mono"
                              >
                                <span className="text-zinc-400 tabular-nums">{d.label}</span>
                                <div className="space-y-1">
                                  <div className="h-1.5 bg-zinc-900 overflow-hidden">
                                    <div
                                      className="h-full bg-[#A3E635]"
                                      style={{ width: `${d.siteViews > 0 ? Math.max(3, sitePct) : 0}%` }}
                                    />
                                  </div>
                                  <div className="h-1.5 bg-zinc-900 overflow-hidden">
                                    <div
                                      className="h-full bg-sky-400"
                                      style={{ width: `${d.productViews > 0 ? Math.max(3, prodPct) : 0}%` }}
                                    />
                                  </div>
                                </div>
                                <div className="text-right tabular-nums leading-tight">
                                  <span className="text-zinc-200 whitespace-nowrap">
                                    {d.siteViews} / {d.productViews} вещ.
                                  </span>
                                  <p className="text-[10px] text-zinc-500">{dayRatio} / виз.</p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="lg:col-span-7 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                          Самые просматриваемые вещи
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <div className="inline-flex border border-zinc-800 bg-[#09090B]">
                            {(
                              [
                                { key: 'all', label: 'Всё' },
                                { key: '7d', label: '7 дн' },
                                { key: 'today', label: 'Сегодня' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.key}
                                type="button"
                                onClick={() => setTopPeriod(opt.key)}
                                className={`px-2 py-0.5 text-[11px] font-mono cursor-pointer ${
                                  topPeriod === opt.key
                                    ? 'bg-[#A3E635] text-[#09090B] font-bold'
                                    : 'text-zinc-400 hover:text-white'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                          <div className="inline-flex border border-zinc-800 bg-[#09090B]">
                            <button
                              type="button"
                              onClick={() => setTopStockFilter('all')}
                              className={`px-2 py-0.5 text-[11px] font-mono cursor-pointer ${
                                topStockFilter === 'all'
                                  ? 'bg-zinc-700 text-white font-bold'
                                  : 'text-zinc-400 hover:text-white'
                              }`}
                            >
                              Все
                            </button>
                            <button
                              type="button"
                              onClick={() => setTopStockFilter('in_stock')}
                              className={`px-2 py-0.5 text-[11px] font-mono cursor-pointer ${
                                topStockFilter === 'in_stock'
                                  ? 'bg-zinc-700 text-white font-bold'
                                  : 'text-zinc-400 hover:text-white'
                              }`}
                            >
                              В наличии
                            </button>
                          </div>
                        </div>
                      </div>

                      {topViewedProducts.length === 0 ? (
                        <div className="bg-[#09090B] border border-zinc-800/80 p-6 text-xs text-zinc-500 text-center">
                          {topPeriod === 'all'
                            ? 'Статистика просмотров появится сразу после первых открытий карточек на сайте.'
                            : 'Посуточный топ собирается с момента обновления аналитики — за выбранный период данных пока нет.'}
                        </div>
                      ) : (
                        <div className="bg-[#09090B] border border-zinc-800/80 divide-y divide-zinc-800/80">
                          {topViewedProducts.map((item, idx) => (
                            <a
                              key={item.id}
                              href={`/product/${encodeURIComponent(item.id)}`}
                              onClick={(e) => {
                                if (onNavigate && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
                                  e.preventDefault();
                                  onNavigate({ page: 'product', productId: item.id });
                                }
                              }}
                              className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-[#111114] transition-colors group"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="font-mono text-xs text-zinc-500 w-5 shrink-0">
                                  {idx + 1}.
                                </span>
                                <div className="w-9 h-11 bg-[#141417] border border-zinc-800 overflow-hidden shrink-0">
                                  <SafeImage
                                    src={item.product.images[0]}
                                    alt={item.product.title}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <p className="text-xs font-semibold text-white group-hover:text-[#A3E635] truncate max-w-[180px] sm:max-w-[260px] transition-colors">
                                      {item.product.title}
                                    </p>
                                    {!item.product.inStock && (
                                      <span className="px-1.5 py-0.5 text-[9px] font-mono uppercase bg-red-500/15 border border-red-500/40 text-red-300 shrink-0">
                                        Продано
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] font-mono text-zinc-500 truncate">
                                    {item.product.price} BYN · {CATEGORY_LABELS[item.product.category]}
                                    {item.cartAdds > 0 ? ` · корз. ${item.cartAdds}` : ''}
                                    {item.orderClicks > 0 ? ` · заказ ${item.orderClicks}` : ''}
                                  </p>
                                </div>
                              </div>
                              <span className="px-2.5 py-1 bg-[#18181B] border border-zinc-700 font-mono text-xs font-bold text-[#A3E635] shrink-0">
                                {item.views} просм.
                              </span>
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              );
            })()}
          </div>

          {/* Main 4 Stats Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#111114] border border-zinc-800 p-5 space-y-2">
              <div className="flex items-center justify-between text-zinc-400 text-xs uppercase font-medium">
                <span>Стоимость на складе</span>
                <span className="p-1.5 bg-[#A3E635]/10 text-[#A3E635] rounded">BYN</span>
              </div>
              <p className="font-mono text-2xl sm:text-3xl font-bold text-white tracking-tight">
                {totalValueByn.toLocaleString('ru-RU')} BYN
              </p>
              <p className="text-xs text-zinc-500">
                ≈ {totalValueRub.toLocaleString('ru-RU')} RUB в наличии
              </p>
            </div>

            <div className="bg-[#111114] border border-zinc-800 p-5 space-y-2">
              <div className="flex items-center justify-between text-zinc-400 text-xs uppercase font-medium">
                <span>Товаров в наличии</span>
                <Package className="w-4 h-4 text-[#A3E635]" />
              </div>
              <p className="font-mono text-2xl sm:text-3xl font-bold text-[#A3E635] tracking-tight">
                {inStockItems.length} шт.
              </p>
              <p className="text-xs text-zinc-500">
                {Math.round((inStockItems.length / (adminProducts.length || 1)) * 100)}% от всей базы ({adminProducts.length})
              </p>
            </div>

            <div className="bg-[#111114] border border-zinc-800 p-5 space-y-2">
              <div className="flex items-center justify-between text-zinc-400 text-xs uppercase font-medium">
                <span>Продано вещей</span>
                <CheckCircle2 className="w-4 h-4 text-red-400" />
              </div>
              <p className="font-mono text-2xl sm:text-3xl font-bold text-red-400 tracking-tight">
                {soldItems.length} шт.
              </p>
              <p className="text-xs text-zinc-500">
                Сумма реализованного: {soldValueByn.toLocaleString('ru-RU')} BYN
              </p>
            </div>

            <div className="bg-[#111114] border border-zinc-800 p-5 space-y-2">
              <div className="flex items-center justify-between text-zinc-400 text-xs uppercase font-medium">
                <span>Средний чек винтажа</span>
                <TrendingUp className="w-4 h-4 text-sky-400" />
              </div>
              <p className="font-mono text-2xl sm:text-3xl font-bold text-sky-400 tracking-tight">
                {avgPriceByn} BYN
              </p>
              <p className="text-xs text-zinc-500">
                ≈ {Math.round(avgPriceByn * 30)} RUB за единицу
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Category Breakdown */}
            <div className="lg:col-span-5 bg-[#111114] border border-zinc-800 p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <div className="flex items-center gap-2">
                  <BarChart2 className="w-4 h-4 text-[#A3E635]" />
                  <h2 className="font-display text-lg font-bold text-white uppercase">
                    Склад по категориям
                  </h2>
                </div>
                <span className="text-xs text-zinc-500">{PRODUCT_CATEGORIES.length} кат.</span>
              </div>

              <div className="space-y-4">
                {PRODUCT_CATEGORIES.map((cat) => {
                  const stat = categoryStats[cat.key] || { total: 0, inStock: 0, value: 0 };
                  const pct = inStockItems.length > 0 ? Math.round((stat.inStock / inStockItems.length) * 100) : 0;

                  return (
                    <div key={cat.key} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-zinc-200">{cat.label}</span>
                        <div className="flex items-center gap-2 font-mono">
                          <span className="text-[#A3E635] font-semibold">{stat.inStock} в наличии</span>
                          <span className="text-zinc-500">/ {stat.total}</span>
                        </div>
                      </div>
                      <div className="w-full bg-[#18181B] h-2 rounded-full overflow-hidden flex">
                        <div
                          className="bg-[#A3E635] h-full rounded-full transition-all duration-500"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] text-zinc-500 font-mono">
                        <span>{pct}% склада</span>
                        <span>{stat.value.toLocaleString('ru-RU')} BYN</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Demand / Interest Ranking */}
            <div className="lg:col-span-7 bg-[#111114] border border-zinc-800 p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4 text-orange-400" />
                  <h2 className="font-display text-lg font-bold text-white uppercase">
                    Счётчик интереса покупателей
                  </h2>
                </div>
                <span className="text-xs text-zinc-400">Топ добавлений в корзину</span>
              </div>

              <p className="text-xs text-zinc-400 leading-relaxed">
                Позиции, которые посетители сайта чаще всего добавляют в <strong>«Корзину»</strong>:
              </p>

              <div className="divide-y divide-zinc-800/80">
                {topInterestProducts.length === 0 ? (
                  <p className="py-6 text-xs text-zinc-500 text-center">
                    Пока нет данных о добавлениях в «Корзину».
                  </p>
                ) : (
                  topInterestProducts.map((item, idx) => (
                  <div key={item.product.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-xs font-bold text-zinc-500 w-6 shrink-0">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <div className="w-10 h-12 bg-[#141417] border border-zinc-800 overflow-hidden shrink-0">
                        <SafeImage
                          src={item.product.images[0]}
                          alt={item.product.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-white text-xs truncate max-w-[200px] sm:max-w-[260px]">
                          {item.product.title}
                        </p>
                        <p className="text-[11px] text-zinc-500 font-mono">
                          {item.product.price} BYN · {CATEGORY_LABELS[item.product.category]}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1.5 px-2 py-1 bg-zinc-800/80 border border-zinc-700/60 text-xs">
                        <span className="text-[#A3E635] font-mono font-bold">
                          {item.fittings + item.wishlist}
                        </span>
                        <span className="text-zinc-400 text-[10px]">в корзине</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSetProductAsHero(item.product.images[0])}
                        title="Поставить на главную афишу"
                        className="px-2 py-1 bg-zinc-800 hover:bg-[#A3E635] hover:text-[#09090B] text-[11px] font-medium text-zinc-300 transition-colors cursor-pointer hidden sm:inline-flex items-center gap-1"
                      >
                        <ImageIcon className="w-3 h-3" />
                        <span>На афишу</span>
                      </button>
                    </div>
                  </div>
                ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: HERO & BANNER CUSTOMIZATION */}
      {activeTab === 'hero' && (
        <div className="space-y-8">
          <div className="bg-[#111114] border border-zinc-800 p-6 space-y-6">
            <div>
              <h2 className="font-display text-xl font-bold text-white uppercase">
                Афиша и главный экран сайта
              </h2>
              <p className="text-xs text-zinc-400 mt-1">
                Здесь можно легко заменить фотографию на главной афише, поменять заголовок и описание свежего дропа.
              </p>
            </div>

            <div className="p-3 bg-zinc-900 border border-zinc-700/70 text-xs text-zinc-300 leading-relaxed flex items-start gap-2.5">
              <Info className="w-4 h-4 text-[#A3E635] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-white">Облачная синхронизация:</span>
                <p className="mt-0.5 text-zinc-400">
                  Любые изменения заголовка, текста и изображения афиши сразу сохраняются в облачную базу и отображаются у всех посетителей на любых устройствах.
                </p>
              </div>
            </div>

            {/* Live Preview Box */}
            <div className="border border-zinc-700 p-5 bg-[#09090B] space-y-4">
              <span className="text-[10px] uppercase font-mono tracking-wider text-[#A3E635] font-bold">
                Предпросмотр на главной странице:
              </span>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                <div className="md:col-span-6 space-y-3">
                  <p className="text-[11px] uppercase tracking-wider text-zinc-400">
                    {heroBadgeInput || 'Минск · ул. Веры Хоружей 3, оф. 308'}
                  </p>
                  <h3 className="font-display text-2xl sm:text-3xl font-bold text-white uppercase leading-tight">
                    {heroTitleInput || 'Селективный винтаж & архив'}
                  </h3>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    {heroDescInput || 'Оригинальные вещи 80-х, 90-х и Y2K штучного селектива.'}
                  </p>
                </div>

                <div className="md:col-span-6 relative aspect-[4/3] bg-[#141417] border border-zinc-800 overflow-hidden">
                  <SafeImage
                    src={heroBannerInput}
                    alt="Афиша"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute bottom-3 left-3 px-2 py-1 bg-black/70 text-[11px] text-white font-mono">
                    Афиша шоурума
                  </div>
                </div>
              </div>
            </div>

            {/* Customization Form */}
            <form onSubmit={handleSaveHero} className="space-y-5">
              <div className="space-y-2">
                <label className="block text-xs uppercase font-semibold text-zinc-300">
                  Главная фотография афиши (URL или загрузка файла)
                </label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    value={heroBannerInput}
                    onChange={(e) => setHeroBannerInput(e.target.value)}
                    placeholder="/assets/images/hero_banner.jpg или прямая ссылка https://..."
                    className="flex-1 bg-[#18181B] border border-zinc-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#A3E635]"
                  />

                  <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#18181B] border border-zinc-700 hover:border-[#A3E635] text-xs font-semibold text-white uppercase tracking-wider transition-colors cursor-pointer shrink-0">
                    <Upload className="w-4 h-4 text-[#A3E635]" />
                    <span>{heroUploadLoading ? 'Обработка...' : 'Загрузить файл'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleHeroFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs uppercase font-semibold text-zinc-300">
                    Бейдж локации / часов
                  </label>
                  <input
                    type="text"
                    value={heroBadgeInput}
                    onChange={(e) => setHeroBadgeInput(e.target.value)}
                    placeholder="Минск · ул. Веры Хоружей 3, оф. 308"
                    className="w-full bg-[#18181B] border border-zinc-700 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#A3E635]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs uppercase font-semibold text-zinc-300">
                    Главный слоган / заголовок
                  </label>
                  <input
                    type="text"
                    value={heroTitleInput}
                    onChange={(e) => setHeroTitleInput(e.target.value)}
                    placeholder="Селективный винтаж & архив"
                    className="w-full bg-[#18181B] border border-zinc-700 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#A3E635]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs uppercase font-semibold text-zinc-300">
                  Текст описания дропа
                </label>
                <textarea
                  rows={2}
                  value={heroDescInput}
                  onChange={(e) => setHeroDescInput(e.target.value)}
                  placeholder="Оригинальные вещи 80-х, 90-х и Y2K штучного селектива..."
                  className="w-full bg-[#18181B] border border-zinc-700 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#A3E635]"
                />
              </div>

              {(
                [
                  {
                    key: 'store' as const,
                    title: 'Фотографии магазина (слайдер на странице «О проекте»)',
                    hint: 'Горизонтальный свайпаемый слайдер с фотографиями шоурума.',
                    photos: storePhotosInput,
                    emptyText: 'Фотографии магазина не добавлены. Можно загрузить свои или вернуть стандартные.',
                    resetLabel: 'Сбросить фото магазина',
                    onReset: () => {
                      setStorePhotosInput([...DEFAULT_STORE_PHOTOS]);
                      showToast('Возвращены стандартные фото шоурума. Нажмите «Сохранить настройки афиши»');
                    },
                  },
                  {
                    key: 'findUs' as const,
                    title: 'Фото-инструкция «Как нас найти?» (страница /find-us)',
                    hint: 'Закрепляется под схемой маршрута до офиса 308: ориентиры входа, лестницы и двери.',
                    photos: findUsPhotosInput,
                    emptyText: 'Пока нет фото-инструкции. Загрузите 1–6 кадров входа, лестницы и двери в офис 308.',
                    resetLabel: findUsPhotosInput.length > 0 ? 'Очистить всё' : undefined,
                    onReset:
                      findUsPhotosInput.length > 0
                        ? () => {
                            setFindUsPhotosInput([]);
                            showToast('Список фото-инструкции очищен. Нажмите «Сохранить настройки афиши»');
                          }
                        : undefined,
                  },
                ]
              ).map((gallery) => {
                const isUploading = galleryUploadingTarget === gallery.key;
                return (
                  <div key={gallery.key} className="space-y-3 pt-4 border-t border-zinc-800">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <ImageIcon className="w-4 h-4 text-[#A3E635] shrink-0" />
                          <span className="text-xs uppercase font-bold text-white tracking-wider">
                            {gallery.title}
                          </span>
                          <span className="text-[11px] font-mono text-zinc-400">
                            ({gallery.photos.length}/24)
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 mt-1">{gallery.hint}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <label
                          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                            isUploading
                              ? 'border-zinc-700 bg-zinc-800 text-zinc-400 cursor-wait'
                              : 'border-[#A3E635]/50 bg-[#A3E635]/10 text-[#A3E635] hover:bg-[#A3E635]/20'
                          }`}
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{isUploading ? 'Загрузка...' : 'Добавить фото'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            disabled={isUploading}
                            onChange={(e) => handleGalleryUpload(e, gallery.key)}
                            className="hidden"
                          />
                        </label>
                        {gallery.resetLabel && gallery.onReset && (
                          <button
                            type="button"
                            onClick={gallery.onReset}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold uppercase tracking-wider border border-zinc-700 bg-[#18181B] text-zinc-300 hover:text-white hover:border-zinc-500 transition-colors cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>{gallery.resetLabel}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {gallery.photos.length === 0 ? (
                      <div className="p-4 bg-[#18181B] border border-dashed border-zinc-800 text-xs text-zinc-400">
                        {gallery.emptyText}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2.5">
                        {gallery.photos.map((photoUrl, idx) => (
                          <div
                            key={`${gallery.key}-${idx}-${photoUrl}`}
                            className="bg-[#18181B] border border-zinc-800 flex flex-col overflow-hidden"
                          >
                            <div className="relative aspect-[3/4] bg-[#09090B] overflow-hidden">
                              <img
                                src={photoUrl}
                                alt={`${gallery.title} #${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute top-1 left-1 px-1.5 py-0.5 bg-black/80 text-[10px] font-mono text-zinc-200 border border-zinc-700">
                                #{idx + 1}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-1 px-1.5 py-1.5 bg-[#121215] border-t border-zinc-800">
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => moveGalleryPhoto(gallery.key, idx, -1)}
                                  disabled={idx === 0}
                                  title="Сдвинуть левее"
                                  className="px-2 py-1 text-xs font-bold border border-zinc-700 text-zinc-300 hover:text-white hover:border-zinc-500 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                >
                                  ←
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveGalleryPhoto(gallery.key, idx, 1)}
                                  disabled={idx === gallery.photos.length - 1}
                                  title="Сдвинуть правее"
                                  className="px-2 py-1 text-xs font-bold border border-zinc-700 text-zinc-300 hover:text-white hover:border-zinc-500 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                >
                                  →
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => removeGalleryPhoto(gallery.key, idx)}
                                title="Удалить фото"
                                aria-label="Удалить фото"
                                className="p-1.5 border border-zinc-700 text-red-400 hover:text-red-300 hover:border-red-500/60 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-zinc-800">
                <button
                  type="submit"
                  className="px-6 py-3 bg-[#A3E635] text-[#09090B] font-bold text-xs uppercase tracking-wider hover:bg-lime-300 transition-colors cursor-pointer"
                >
                  Сохранить настройки афиши
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void resetHeroSettings().catch((err) =>
                      showToast(err instanceof Error ? err.message : 'Не удалось сбросить афишу')
                    );
                  }}
                  className="px-4 py-3 bg-[#18181B] border border-zinc-700 hover:border-zinc-500 text-xs text-zinc-300 uppercase tracking-wider transition-colors cursor-pointer"
                >
                  Сбросить по умолчанию
                </button>
              </div>
            </form>
          </div>

          {/* PROMO BANNER / ANNOUNCEMENT TICKER CONTROL */}
          <div className="bg-[#111114] border border-zinc-800 p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <Flame className="w-5 h-5 text-orange-400" />
                  <h2 className="font-display text-xl font-bold text-white uppercase">
                    Промо-строка акций и дропов
                  </h2>
                </div>
                <p className="text-xs text-zinc-400 mt-1">
                  Управляйте неоновой строкой объявлений в самой верхней шапке сайта для всех посетителей.
                </p>
              </div>

              {/* Status Pill & Switch */}
              <label className="inline-flex items-center gap-3 cursor-pointer select-none self-start sm:self-auto bg-[#18181B] px-3.5 py-2 border border-zinc-700">
                <input
                  type="checkbox"
                  checked={promoEnabledInput}
                  onChange={(e) => setPromoEnabledInput(e.target.checked)}
                  className="sr-only"
                />
                <div
                  className={`w-9 h-5 rounded-full transition-colors relative flex items-center ${
                    promoEnabledInput ? 'bg-[#A3E635]' : 'bg-zinc-700'
                  }`}
                >
                  <div
                    className={`w-4 h-4 rounded-full bg-[#09090B] transition-transform ${
                      promoEnabledInput ? 'translate-x-4' : 'translate-x-0.5'
                    }`}
                  />
                </div>
                <span
                  className={`text-xs font-bold uppercase tracking-wider ${
                    promoEnabledInput ? 'text-[#A3E635]' : 'text-zinc-400'
                  }`}
                >
                  {promoEnabledInput ? 'Включена на сайте' : 'Выключена'}
                </span>
              </label>
            </div>

            {/* Live Preview Box */}
            <div className="border border-zinc-700 p-4 bg-[#09090B] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-mono tracking-wider text-[#A3E635] font-bold">
                  Живой предпросмотр в шапке сайта:
                </span>
                <span className="text-[11px] font-mono text-zinc-500">
                  {promoEnabledInput ? 'Активно' : 'Скрыто'}
                </span>
              </div>

              {promoEnabledInput ? (
                <div className="bg-[#A3E635] text-[#09090B] px-4 py-2 text-xs font-semibold tracking-wide flex items-center justify-center gap-2 shadow-sm border border-lime-400">
                  {promoBadgeInput && (
                    <span className="bg-[#09090B] text-[#A3E635] text-[10px] font-mono uppercase px-2 py-0.5 font-bold tracking-wider shrink-0">
                      {promoBadgeInput}
                    </span>
                  )}
                  <span className="truncate max-w-[70vw] sm:max-w-none">
                    {promoTextInput || 'Текст анонса или скидки появится здесь...'}
                  </span>
                  {promoLinkTextInput && (
                    <span className="hidden sm:inline-flex underline underline-offset-2 font-bold ml-1 cursor-pointer shrink-0">
                      {promoLinkTextInput}
                    </span>
                  )}
                </div>
              ) : (
                <div className="py-2.5 text-center text-xs text-zinc-500 border border-dashed border-zinc-800 bg-[#141417]/40">
                  Промо-строка выключена (в шапке сайта будет чисто)
                </div>
              )}
            </div>

            {/* Quick Preset Buttons */}
            <div className="space-y-2">
              <span className="text-xs uppercase font-semibold text-zinc-400">
                Быстрые шаблоны в 1 клик:
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleApplyPromoPreset(
                      '🔥 СВЕЖИЙ ДРОП',
                      'Большое обновление курток, худи и свитшотов! Приходите на примерку на Хоружей 3',
                      'Смотреть каталог →'
                    )
                  }
                  className="px-3 py-1.5 bg-[#18181B] hover:bg-zinc-800 border border-zinc-700 text-xs text-zinc-200 transition-colors cursor-pointer"
                >
                  🔥 Свежий дроп
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleApplyPromoPreset(
                      '⚡ СКИДКА 20%',
                      'Скидка -20% на весь деним и брюки до конца недели! Количество вещей ограничено',
                      'В каталог скидок →'
                    )
                  }
                  className="px-3 py-1.5 bg-[#18181B] hover:bg-zinc-800 border border-zinc-700 text-xs text-zinc-200 transition-colors cursor-pointer"
                >
                  ⚡ Скидка на категорию
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleApplyPromoPreset(
                      '📢 ШОУРУМ В МИНСКЕ',
                      'Работаем ежедневно с 11:00 на ул. Веры Хоружей 3, оф. 308. Заходите на кофе и примерку!',
                      'Контакты и адрес →'
                    )
                  }
                  className="px-3 py-1.5 bg-[#18181B] hover:bg-zinc-800 border border-zinc-700 text-xs text-zinc-200 transition-colors cursor-pointer"
                >
                  📢 Шоурум и график
                </button>
              </div>
            </div>

            {/* Promo Form */}
            <form onSubmit={handleSavePromo} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-4 space-y-1.5">
                  <label className="block text-xs uppercase font-semibold text-zinc-300">
                    Бейдж акции (слева)
                  </label>
                  <input
                    type="text"
                    value={promoBadgeInput}
                    onChange={(e) => setPromoBadgeInput(e.target.value)}
                    placeholder="🔥 СВЕЖИЙ ДРОП"
                    className="w-full bg-[#18181B] border border-zinc-700 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#A3E635]"
                  />
                </div>

                <div className="sm:col-span-8 space-y-1.5">
                  <label className="block text-xs uppercase font-semibold text-zinc-300">
                    Текст ссылки / кнопки
                  </label>
                  <input
                    type="text"
                    value={promoLinkTextInput}
                    onChange={(e) => setPromoLinkTextInput(e.target.value)}
                    placeholder="Смотреть каталог →"
                    className="w-full bg-[#18181B] border border-zinc-700 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#A3E635]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs uppercase font-semibold text-zinc-300">
                  Текст объявления акции
                </label>
                <textarea
                  rows={2}
                  value={promoTextInput}
                  onChange={(e) => setPromoTextInput(e.target.value)}
                  placeholder="Введите текст акции или новость..."
                  className="w-full bg-[#18181B] border border-zinc-700 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#A3E635]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-zinc-800">
                <button
                  type="submit"
                  className="px-6 py-3 bg-[#A3E635] text-[#09090B] font-bold text-xs uppercase tracking-wider hover:bg-lime-300 transition-colors cursor-pointer"
                >
                  Сохранить промо-строку
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void resetPromoSettings().catch((err) =>
                      showToast(err instanceof Error ? err.message : 'Не удалось сбросить промо-строку')
                    );
                  }}
                  className="px-4 py-3 bg-[#18181B] border border-zinc-700 hover:border-zinc-500 text-xs text-zinc-300 uppercase tracking-wider transition-colors cursor-pointer"
                >
                  Сбросить промо-строку
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 3: SALES & DISCOUNTS */}
      {activeTab === 'sales' && <AdminSalesTab />}

      {/* TAB 4: SETTINGS & BACKUP */}
      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Change Password Card */}
          <div className="bg-[#111114] border border-zinc-800 p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <KeyRound className="w-5 h-5 text-[#A3E635]" />
              <h2 className="font-display text-xl font-bold text-white uppercase">
                Смена пароля сотрудника
              </h2>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Вы можете задать новый пароль для доступа к панели. Он сохраняется на сервере в защищённом виде (хэш scrypt с уникальной солью) и сразу начинает действовать, отменяя старый пароль.
            </p>

            {passChangeSuccess && (
              <div className="p-3 bg-lime-950/40 border border-lime-800/60 text-xs text-[#A3E635]">
                ✓ Пароль успешно обновлён!
              </div>
            )}

            {passChangeError && (
              <div className="p-3 bg-red-950/40 border border-red-800/60 text-xs text-red-300">
                {passChangeError}
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-3 pt-2">
              <div>
                <label className="block text-xs uppercase text-zinc-400 mb-1">
                  Новый пароль
                </label>
                <input
                  type="password"
                  required
                  value={newPassInput}
                  onChange={(e) => setNewPassInput(e.target.value)}
                  placeholder="Минимум 6 символов"
                  className="w-full bg-[#18181B] border border-zinc-700 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#A3E635]"
                />
              </div>

              <div>
                <label className="block text-xs uppercase text-zinc-400 mb-1">
                  Повторите новый пароль
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassInput}
                  onChange={(e) => setConfirmPassInput(e.target.value)}
                  placeholder="Повторите пароль"
                  className="w-full bg-[#18181B] border border-zinc-700 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#A3E635]"
                />
              </div>

              <button
                type="submit"
                className="px-5 py-2.5 bg-[#A3E635] text-[#09090B] font-bold text-xs uppercase tracking-wider hover:bg-lime-300 transition-colors cursor-pointer"
              >
                Сохранить новый пароль
              </button>
            </form>
          </div>

          {/* Database Backup Card */}
          <div className="bg-[#111114] border border-zinc-800 p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <Database className="w-5 h-5 text-[#A3E635]" />
              <h2 className="font-display text-xl font-bold text-white uppercase">
                База данных и Резервная копия
              </h2>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              В каталоге загружено <strong className="text-white">{adminProducts.length} позиций</strong>. Проданные товары автоматически удаляются вместе со своими фото через <strong className="text-white">14 дней</strong> после отметки «Продано», чтобы не занимать место в базе.
            </p>

            <div className="space-y-3 pt-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-[#18181B] border border-zinc-700 hover:border-zinc-500 text-xs font-semibold text-white uppercase tracking-wider transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#A3E635]" />
                <span>Скачать резервную копию (JSON)</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  if (confirm('Сбросить все отметки «Продано» и вернуть все товары в наличие у всех пользователей?')) {
                    try {
                      await resetAllStockOverrides();
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'Не удалось сбросить отметки в облаке');
                    }
                  }
                }}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-[#18181B] border border-zinc-800 hover:border-red-900/60 text-xs font-semibold text-zinc-400 hover:text-red-400 uppercase tracking-wider transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Сбросить все отметки проданного</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit / Create Product Modal */}
      {showProductModal && (
        <AdminProductFormModal
          initialProduct={editingProduct}
          onClose={() => {
            setShowProductModal(false);
            setEditingProduct(null);
          }}
        />
      )}

      {/* AI Drop Batch Import Modal */}
      {showAiImportModal && (
        <AdminAiImportModal onClose={() => setShowAiImportModal(false)} />
      )}
    </div>
  );
};
