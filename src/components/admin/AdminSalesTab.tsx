import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Percent,
  RotateCcw,
  Save,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  CATEGORY_LABELS,
  isSaleActive,
  isSaleExpired,
  PRODUCT_CATEGORIES,
  type Product,
  type ProductCategory,
  type SaleSettings,
} from '../../types/store';
import { copyTextQuietly, BYN_TO_RUB_RATE } from '../../utils/storeLogic';
import { SafeImage } from '../SafeImage';

function toLocalDatetimeInputValue(iso?: string): string {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const AdminSalesTab: React.FC = () => {
  const {
    adminProducts,
    saleSettings,
    updateSaleSettings,
    resetSaleSettings,
    showToast,
  } = useStore();

  const [titleInput, setTitleInput] = useState(saleSettings.title);
  const [badgeInput, setBadgeInput] = useState(saleSettings.badgeText);
  const [endsAtInput, setEndsAtInput] = useState(toLocalDatetimeInputValue(saleSettings.endsAt));
  const [tiersInput, setTiersInput] = useState(saleSettings.priceTiers.join(', '));
  const [savingMeta, setSavingMeta] = useState(false);

  // Picker state for adding items
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerCategory, setPickerCategory] = useState<ProductCategory | 'all'>('all');
  const [pickerStock, setPickerStock] = useState<'in_stock' | 'all'>('in_stock');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [customPriceInput, setCustomPriceInput] = useState('');
  const [busyItems, setBusyItems] = useState(false);
  const [copiedPost, setCopiedPost] = useState(false);

  // Sync local form inputs when server state changes (e.g. reset)
  React.useEffect(() => {
    setTitleInput(saleSettings.title);
    setBadgeInput(saleSettings.badgeText);
    setEndsAtInput(toLocalDatetimeInputValue(saleSettings.endsAt));
    setTiersInput(saleSettings.priceTiers.join(', '));
  }, [saleSettings.title, saleSettings.badgeText, saleSettings.endsAt, saleSettings.priceTiers]);

  const activeNow = isSaleActive(saleSettings);
  const expired = isSaleExpired(saleSettings);

  const productById = useMemo(
    () => new Map(adminProducts.map((p) => [p.id, p])),
    [adminProducts]
  );

  const discountedRows = useMemo(() => {
    const entries = Object.entries(saleSettings.items || {});
    const rows: Array<{ product: Product; salePrice: number; discountPct: number }> = [];
    for (const [id, salePrice] of entries) {
      const product = productById.get(id);
      if (!product) continue;
      const pct =
        product.price > 0 && salePrice < product.price
          ? Math.round((1 - salePrice / product.price) * 100)
          : 0;
      rows.push({ product, salePrice, discountPct: pct });
    }
    return rows.sort((a, b) => a.salePrice - b.salePrice);
  }, [saleSettings.items, productById]);

  const tierSummary = useMemo(() => {
    const counts = new Map<number, number>();
    for (const row of discountedRows) {
      if (!row.product.inStock) continue;
      const k = Math.round(row.salePrice);
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([price, count]) => ({ price, count }))
      .sort((a, b) => a.price - b.price);
  }, [discountedRows]);

  const pickerProducts = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return adminProducts
      .filter((p) => {
        if (pickerStock === 'in_stock' && !p.inStock) return false;
        if (pickerCategory !== 'all' && p.category !== pickerCategory) return false;
        if (q) {
          const text = `${p.title} ${p.sizes.join(' ')} ${p.price} ${p.id}`.toLowerCase();
          if (!text.includes(q)) return false;
        }
        return true;
      })
      .slice(0, 80);
  }, [adminProducts, pickerSearch, pickerCategory, pickerStock]);

  const saveTogglePatch = async (patch: Partial<SaleSettings>) => {
    setSavingMeta(true);
    try {
      await updateSaleSettings(patch);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Не удалось сохранить настройки скидок');
    } finally {
      setSavingMeta(false);
    }
  };

  const handleSaveMetaForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTiers = Array.from(
      new Set(
        tiersInput
          .split(/[\s,;]+/)
          .map((s) => Math.round(Number(s)))
          .filter((n) => Number.isFinite(n) && n >= 1 && n <= 10000)
      )
    )
      .sort((a, b) => a - b)
      .slice(0, 20);

    const endsAtIso = endsAtInput ? new Date(endsAtInput).toISOString() : '';

    await saveTogglePatch({
      title: titleInput.trim() || 'Распродажа архива',
      badgeText: badgeInput.trim() || 'SALE',
      endsAt: endsAtIso,
      priceTiers: parsedTiers.length > 0 ? parsedTiers : [5, 10, 15, 20, 25, 30, 40],
    });
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = pickerProducts.map((p) => p.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const applyFixedPrice = async (fixedByn: number) => {
    if (selectedIds.length === 0) {
      showToast('Сначала выберите товары галочками');
      return;
    }
    const cleanPrice = Math.round(fixedByn);
    if (!Number.isFinite(cleanPrice) || cleanPrice <= 0) {
      showToast('Введите корректную цену в BYN');
      return;
    }
    const nextItems = { ...(saleSettings.items || {}) };
    let updated = 0;
    for (const id of selectedIds) {
      const p = productById.get(id);
      if (!p) continue;
      if (cleanPrice < p.price) {
        nextItems[id] = cleanPrice;
        updated++;
      }
    }
    if (updated === 0) {
      showToast('Новая цена должна быть меньше обычной цены товара');
      return;
    }
    setBusyItems(true);
    try {
      await updateSaleSettings({ items: nextItems });
      setSelectedIds([]);
      setCustomPriceInput('');
      showToast(`Установлена цена ${cleanPrice} BYN для ${updated} поз.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ошибка при сохранении скидок');
    } finally {
      setBusyItems(false);
    }
  };

  const applyPercentDiscount = async (pct: number) => {
    if (selectedIds.length === 0) {
      showToast('Сначала выберите товары галочками');
      return;
    }
    const nextItems = { ...(saleSettings.items || {}) };
    let updated = 0;
    for (const id of selectedIds) {
      const p = productById.get(id);
      if (!p || p.price <= 1) continue;
      const newPrice = Math.max(1, Math.round(p.price * (1 - pct / 100)));
      if (newPrice < p.price) {
        nextItems[id] = newPrice;
        updated++;
      }
    }
    if (updated === 0) return;
    setBusyItems(true);
    try {
      await updateSaleSettings({ items: nextItems });
      setSelectedIds([]);
      showToast(`Применена скидка -${pct}% для ${updated} поз.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ошибка при сохранении скидок');
    } finally {
      setBusyItems(false);
    }
  };

  const updateSingleSalePrice = async (productId: string, rawVal: string) => {
    const price = Math.round(Number(rawVal));
    const p = productById.get(productId);
    if (!p || !Number.isFinite(price) || price <= 0 || price >= p.price) {
      showToast('Цена скидки должна быть положительной и меньше обычной');
      return;
    }
    const nextItems = { ...(saleSettings.items || {}), [productId]: price };
    await saveTogglePatch({ items: nextItems });
  };

  const removeSingleSaleItem = async (productId: string) => {
    const nextItems = { ...(saleSettings.items || {}) };
    delete nextItems[productId];
    await saveTogglePatch({ items: nextItems });
  };

  const telegramPostText = useMemo(() => {
    const tiers = tierSummary.map((t) => t.price);
    const bynLine = tiers.length > 0 ? tiers.join('/') : saleSettings.priceTiers.join('/');
    const rubLine = (tiers.length > 0 ? tiers : saleSettings.priceTiers)
      .map((t) => Math.round(t * BYN_TO_RUB_RATE))
      .join('/');
    const title = saleSettings.title.trim().toUpperCase() || 'РАСПРОДАЖА';
    const totalInStock = discountedRows.filter((r) => r.product.inStock).length;
    return [
      title,
      '',
      `Цены: ${bynLine} BYN (${rubLine} RUB)`,
      `Вещей в наличии: ${totalInStock} шт.`,
      '',
      'Все вещи с фильтрами по размеру и цене:',
      'https://lavkazombie.by/catalog?sale=true',
      '',
      'По заказу пишите сюда -> @NikitaZombie',
    ].join('\n');
  }, [saleSettings.title, saleSettings.priceTiers, tierSummary, discountedRows]);

  const handleCopyTelegramPost = () => {
    copyTextQuietly(telegramPostText);
    setCopiedPost(true);
    showToast('Текст поста для Telegram скопирован');
    window.setTimeout(() => setCopiedPost(false), 2000);
  };

  const handleResetAll = async () => {
    if (!window.confirm('Полностью сбросить все настройки скидок и убрать товары из акции?')) return;
    try {
      await resetSaleSettings();
      setSelectedIds([]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Не удалось сбросить скидки');
    }
  };

  const visibilityToggles: Array<{
    key: 'showInCatalog' | 'showDiscountFilter' | 'showPriceChips' | 'showInPromoBar' | 'showNavLink';
    label: string;
    hint: string;
  }> = [
    {
      key: 'showInCatalog',
      label: 'Показывать скидку на карточках в каталоге и товаре',
      hint: 'Зачёркнутая старая цена и бейдж (SALE / -XX%) в каталоге, карточке товара и корзине.',
    },
    {
      key: 'showDiscountFilter',
      label: 'Показывать кнопку-фильтр «SALE» в каталоге',
      hint: 'Добавляет кнопку отбора акционных вещей рядом с категориями.',
    },
    {
      key: 'showPriceChips',
      label: 'Показывать чипы фикс-цен (5 / 10 / 15 / 20... BYN)',
      hint: 'Появляются при нажатии на фильтр скидок или по ссылке /catalog?sale=true.',
    },
    {
      key: 'showInPromoBar',
      label: 'Связать верхнюю зелёную полоску с распродажей',
      hint: 'Временно подменяет обычный анонс на название акции со ссылкой на /catalog?sale=true.',
    },
    {
      key: 'showNavLink',
      label: 'Добавить пункт «СКИДКИ» в верхнее меню',
      hint: 'Появляется в шапке сайта рядом с «Каталогом».',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Status Banner + Master Toggle */}
      <div className="bg-[#111114] border border-zinc-800 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Tag className="w-4 h-4 text-[#A3E635]" />
            <h2 className="font-display text-xl font-bold text-white uppercase">
              Управление скидками и распродажей
            </h2>
            {activeNow ? (
              <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase bg-[#A3E635]/15 border border-[#A3E635]/40 text-[#A3E635]">
                Активна
              </span>
            ) : expired ? (
              <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase bg-amber-500/15 border border-amber-500/40 text-amber-300">
                Таймер истёк
              </span>
            ) : (
              <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase bg-zinc-800 border border-zinc-700 text-zinc-400">
                Черновик (на сайте скрыто)
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-400 max-w-2xl leading-relaxed">
            Базовые цены товаров не перезаписываются. Пока главный тумблер выключен, обычный магазин и каталог остаются полностью без изменений.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label className="inline-flex items-center gap-2.5 px-4 py-2.5 bg-[#09090B] border border-zinc-700 hover:border-[#A3E635] cursor-pointer select-none transition-colors">
            <input
              type="checkbox"
              checked={saleSettings.enabled}
              disabled={savingMeta}
              onChange={(e) => void saveTogglePatch({ enabled: e.target.checked })}
              className="accent-[#A3E635] w-4 h-4 cursor-pointer"
            />
            <span className="text-xs font-bold text-white uppercase">
              Включить скидки
            </span>
          </label>

          {activeNow && (
            <a
              href="/catalog?sale=true"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-[#18181B] border border-zinc-700 hover:border-[#A3E635] text-xs font-mono text-zinc-200"
            >
              <span>Открыть /catalog?sale=true</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Column 1: Visibility Toggles & Metadata */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-[#111114] border border-zinc-800 p-5 sm:p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-white uppercase border-b border-zinc-800 pb-2.5">
              Где показывать на сайте
            </h3>

            <div className="space-y-3">
              {visibilityToggles.map((t) => (
                <label
                  key={t.key}
                  className="flex items-start gap-3 p-3 bg-[#09090B] border border-zinc-800/80 hover:border-zinc-700 cursor-pointer transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(saleSettings[t.key])}
                    disabled={savingMeta}
                    onChange={(e) => void saveTogglePatch({ [t.key]: e.target.checked })}
                    className="accent-[#A3E635] w-4 h-4 mt-0.5 shrink-0 cursor-pointer"
                  />
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold text-white">{t.label}</p>
                    <p className="text-[11px] text-zinc-500 leading-snug">{t.hint}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleSaveMetaForm}
            className="bg-[#111114] border border-zinc-800 p-5 sm:p-6 space-y-4"
          >
            <h3 className="font-display text-lg font-bold text-white uppercase border-b border-zinc-800 pb-2.5">
              Параметры акции
            </h3>

            <div className="space-y-1.5">
              <label htmlFor="sale-title" className="block text-xs text-zinc-400">
                Название распродажи
              </label>
              <input
                id="sale-title"
                type="text"
                maxLength={120}
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="Последний день распродажи"
                className="w-full px-3 py-2 bg-[#09090B] border border-zinc-800 text-xs text-white focus:outline-none focus:border-[#A3E635]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="sale-badge" className="block text-xs text-zinc-400">
                  Текст бейджа
                </label>
                <input
                  id="sale-badge"
                  type="text"
                  maxLength={24}
                  value={badgeInput}
                  onChange={(e) => setBadgeInput(e.target.value)}
                  placeholder="SALE (или авто -XX%)"
                  className="w-full px-3 py-2 bg-[#09090B] border border-zinc-800 text-xs text-white focus:outline-none focus:border-[#A3E635]"
                />
                <p className="text-[10px] text-zinc-500">
                  Если оставить «SALE», на карточке покажется процент (-30%).
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="sale-ends-at" className="block text-xs text-zinc-400">
                  Авто-выключение (необяз.)
                </label>
                <input
                  id="sale-ends-at"
                  type="datetime-local"
                  value={endsAtInput}
                  onChange={(e) => setEndsAtInput(e.target.value)}
                  className="w-full px-3 py-2 bg-[#09090B] border border-zinc-800 text-xs text-white focus:outline-none focus:border-[#A3E635]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sale-tiers" className="block text-xs text-zinc-400">
                Быстрые фикс-цены (BYN, через запятую)
              </label>
              <input
                id="sale-tiers"
                type="text"
                value={tiersInput}
                onChange={(e) => setTiersInput(e.target.value)}
                placeholder="5, 10, 15, 20, 25, 30, 40"
                className="w-full px-3 py-2 bg-[#09090B] border border-zinc-800 text-xs font-mono text-white focus:outline-none focus:border-[#A3E635]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={savingMeta}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#A3E635] text-[#09090B] text-xs font-bold uppercase tracking-wider hover:bg-lime-300 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Сохранить параметры</span>
              </button>

              <button
                type="button"
                onClick={() => void handleResetAll()}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-[#18181B] border border-zinc-700 hover:border-red-500/60 text-xs text-zinc-300 hover:text-red-300 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Сбросить всё</span>
              </button>
            </div>
          </form>

          {/* Telegram Post Generator */}
          <div className="bg-[#111114] border border-zinc-800 p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-zinc-800 pb-2.5">
              <h3 className="font-display text-lg font-bold text-white uppercase">
                Текст поста для Telegram
              </h3>
              <button
                type="button"
                onClick={handleCopyTelegramPost}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#A3E635] text-[#09090B] text-[11px] font-bold uppercase cursor-pointer hover:bg-lime-300 transition-colors"
              >
                {copiedPost ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedPost ? 'Скопировано' : 'Копировать'}</span>
              </button>
            </div>
            <pre className="p-3 bg-[#09090B] border border-zinc-800/80 text-[11px] font-mono text-zinc-300 whitespace-pre-wrap leading-relaxed">
              {telegramPostText}
            </pre>
          </div>
        </div>

        {/* Column 2: Add Items & Active Discount List */}
        <div className="lg:col-span-7 space-y-6">
          {/* Bulk Picker */}
          <div className="bg-[#111114] border border-zinc-800 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2.5">
              <h3 className="font-display text-lg font-bold text-white uppercase">
                Добавить вещи в скидки
              </h3>
              <span className="text-[11px] font-mono text-zinc-400">
                Выбрано: <strong className="text-[#A3E635]">{selectedIds.length}</strong>
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Поиск по названию, размеру, цене..."
                  className="w-full pl-8 pr-3 py-2 bg-[#09090B] border border-zinc-800 text-xs text-white focus:outline-none focus:border-[#A3E635]"
                />
              </div>
              <select
                value={pickerCategory}
                onChange={(e) => setPickerCategory(e.target.value as ProductCategory | 'all')}
                className="px-3 py-2 bg-[#09090B] border border-zinc-800 text-xs text-zinc-200 focus:outline-none focus:border-[#A3E635]"
              >
                <option value="all">Все категории</option>
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
              <select
                value={pickerStock}
                onChange={(e) => setPickerStock(e.target.value as 'in_stock' | 'all')}
                className="px-3 py-2 bg-[#09090B] border border-zinc-800 text-xs text-zinc-200 focus:outline-none focus:border-[#A3E635]"
              >
                <option value="in_stock">В наличии</option>
                <option value="all">Все</option>
              </select>
            </div>

            {/* Action buttons: Fixed tiers + Percentages + Custom */}
            <div className="p-3 bg-[#09090B] border border-zinc-800/80 space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-mono uppercase text-zinc-500 mr-1">
                  Фикс BYN:
                </span>
                {saleSettings.priceTiers.map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    disabled={busyItems || selectedIds.length === 0}
                    onClick={() => void applyFixedPrice(tier)}
                    className="px-2.5 py-1 bg-[#18181B] border border-zinc-700 hover:border-[#A3E635] hover:text-[#A3E635] text-[11px] font-mono text-zinc-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {tier} BYN
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-mono uppercase text-zinc-500 mr-1 inline-flex items-center gap-1">
                  <Percent className="w-3 h-3" />
                  Скидка:
                </span>
                {[15, 20, 30, 50].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    disabled={busyItems || selectedIds.length === 0}
                    onClick={() => void applyPercentDiscount(pct)}
                    className="px-2.5 py-1 bg-[#18181B] border border-zinc-700 hover:border-[#A3E635] hover:text-[#A3E635] text-[11px] font-mono text-zinc-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    -{pct}%
                  </button>
                ))}

                <div className="flex items-center gap-1 ml-auto">
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={customPriceInput}
                    onChange={(e) => setCustomPriceInput(e.target.value)}
                    placeholder="Своя цена"
                    className="w-24 px-2 py-1 bg-[#111114] border border-zinc-700 text-[11px] font-mono text-white focus:outline-none focus:border-[#A3E635]"
                  />
                  <button
                    type="button"
                    disabled={busyItems || selectedIds.length === 0 || !customPriceInput}
                    onClick={() => void applyFixedPrice(Number(customPriceInput))}
                    className="px-2.5 py-1 bg-[#A3E635] text-[#09090B] text-[11px] font-bold uppercase cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Применить
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500">
              <button
                type="button"
                onClick={toggleSelectAllVisible}
                className="text-zinc-300 hover:text-[#A3E635] underline underline-offset-2 cursor-pointer"
              >
                Выбрать / снять все показанные ({pickerProducts.length})
              </button>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-zinc-400 hover:text-white cursor-pointer"
                >
                  Сбросить выбор
                </button>
              )}
            </div>

            <div className="max-h-[320px] overflow-y-auto divide-y divide-zinc-800/80 border border-zinc-800/80 bg-[#09090B]">
              {pickerProducts.length === 0 ? (
                <p className="p-6 text-center text-xs text-zinc-500">Ничего не найдено.</p>
              ) : (
                pickerProducts.map((p) => {
                  const checked = selectedIds.includes(p.id);
                  const existingSale = saleSettings.items?.[p.id];
                  return (
                    <label
                      key={p.id}
                      className={`px-3 py-2 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        checked ? 'bg-[#A3E635]/10' : 'hover:bg-[#111114]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelect(p.id)}
                          className="accent-[#A3E635] w-4 h-4 shrink-0 cursor-pointer"
                        />
                        <div className="w-8 h-10 bg-[#141417] border border-zinc-800 overflow-hidden shrink-0">
                          <SafeImage src={p.images[0]} alt={p.title} className="w-full h-full object-cover" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-white truncate max-w-[200px] sm:max-w-[280px]">
                            {p.title}
                          </p>
                          <p className="text-[10px] font-mono text-zinc-500 truncate">
                            {CATEGORY_LABELS[p.category]} · {p.sizes.join('/')}
                            {!p.inStock ? ' · Продано' : ''}
                          </p>
                        </div>
                      </div>
                      <div className="text-right font-mono shrink-0">
                        {existingSale && existingSale < p.price ? (
                          <>
                            <span className="text-[10px] text-zinc-500 line-through block">
                              {p.price} BYN
                            </span>
                            <span className="text-xs font-bold text-[#A3E635]">
                              {existingSale} BYN
                            </span>
                          </>
                        ) : (
                          <span className="text-xs text-zinc-300">{p.price} BYN</span>
                        )}
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {/* Discounted Items List */}
          <div className="bg-[#111114] border border-zinc-800 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2.5">
              <h3 className="font-display text-lg font-bold text-white uppercase">
                Вещи со скидкой ({discountedRows.length})
              </h3>
              {discountedRows.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('Убрать все товары из скидок?')) {
                      void saveTogglePatch({ items: {} });
                    }
                  }}
                  className="text-[11px] font-mono text-zinc-400 hover:text-red-400 cursor-pointer"
                >
                  Очистить список
                </button>
              )}
            </div>

            {tierSummary.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tierSummary.map((t) => (
                  <span
                    key={t.price}
                    className="px-2.5 py-1 bg-[#09090B] border border-zinc-800 text-[11px] font-mono text-zinc-300"
                  >
                    <strong className="text-[#A3E635]">{t.price} BYN</strong>: {t.count} шт.
                  </span>
                ))}
              </div>
            )}

            {discountedRows.length === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-500 border border-dashed border-zinc-800 bg-[#09090B]">
                Пока ни одной вещи со скидкой. Отметьте товары выше и выберите цену или процент.
              </p>
            ) : (
              <div className="max-h-[420px] overflow-y-auto divide-y divide-zinc-800/80 border border-zinc-800/80 bg-[#09090B]">
                {discountedRows.map((row) => (
                  <div
                    key={row.product.id}
                    className="px-3 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-10 bg-[#141417] border border-zinc-800 overflow-hidden shrink-0">
                        <SafeImage
                          src={row.product.images[0]}
                          alt={row.product.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-white truncate max-w-[170px] sm:max-w-[260px]">
                          {row.product.title}
                        </p>
                        <p className="text-[10px] font-mono text-zinc-500">
                          <span className="line-through">{row.product.price} BYN</span> →{' '}
                          <span className="text-[#A3E635] font-bold">{row.salePrice} BYN</span>
                          {row.discountPct > 0 ? ` (-${row.discountPct}%)` : ''}
                          {!row.product.inStock ? ' · Продано' : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        defaultValue={row.salePrice}
                        min={1}
                        max={Math.max(1, Math.floor(row.product.price - 1))}
                        onBlur={(e) => {
                          const next = Math.round(Number(e.target.value));
                          if (Number.isFinite(next) && next !== Math.round(row.salePrice)) {
                            void updateSingleSalePrice(row.product.id, e.target.value);
                          }
                        }}
                        aria-label={`Цена со скидкой для ${row.product.title}`}
                        className="w-16 px-2 py-1 bg-[#111114] border border-zinc-700 text-[11px] font-mono text-[#A3E635] text-right focus:outline-none focus:border-[#A3E635]"
                      />
                      <button
                        type="button"
                        onClick={() => void removeSingleSaleItem(row.product.id)}
                        title="Убрать скидку"
                        className="p-1.5 text-zinc-500 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
