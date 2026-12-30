import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  ExternalLink,
  Maximize2,
  MessageCircle,
  PackageCheck,
  ShoppingBag,
  ShieldAlert,
  Trash2,
  Truck,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { ProductSize } from '../types/store';
import { BRAND_INFO, CATEGORY_LABELS } from '../types/store';
import { formatMeasurementValue, formatOrderPriceLabel, formatPrice } from '../utils/storeLogic';
import {
  isSeededLocalProductImage,
  resolvePreloadedHdUrl,
} from '../utils/hdImages';
import { CurrencyToggle } from '../components/CurrencyToggle';
import { SafeImage } from '../components/SafeImage';
import type { AppRoute } from '../components/Header';

interface ProductDetailPageProps {
  productId: string;
  onNavigate: (route: AppRoute) => void;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({
  productId,
  onNavigate,
}) => {
  const {
    products,
    productsLoading,
    fittingIds,
    toggleFitting,
    isAdmin,
    setProductInStock,
    deleteProduct,
    currency,
    saleSettings,
    saleActive,
    getSoldProductMeta,
    trackAnalyticsEvent,
  } = useStore();
  const product = products.find((p) => p.id === productId);
  const soldMeta = !product ? getSoldProductMeta(productId) : null;

  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [selectedSize, setSelectedSize] = useState<ProductSize | null>(null);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [isLightboxZoomed, setIsLightboxZoomed] = useState(false);
  const [hdState, setHdState] = useState<{
    forSrc: string;
    detailUrl: string;
    zoomUrl: string | null;
  } | null>(null);
  const touchStartXRef = React.useRef<number | null>(null);

  const baseImageSrc = product ? product.images[selectedImageIdx] || product.images[0] || '' : '';
  const activeProductId = product?.id || '';

  useEffect(() => {
    setSelectedImageIdx(0);
    setSelectedSize(product?.sizes[0] || null);
    setIsLightboxZoomed(false);
    if (product?.title) {
      document.title = `${product.title} — ${product.price} BYN | Лавка Зомби`;
    }
  }, [productId, product]);

  useEffect(() => {
    if (!activeProductId || !isSeededLocalProductImage(activeProductId, baseImageSrc)) {
      return;
    }

    let cancelled = false;
    resolvePreloadedHdUrl(activeProductId, baseImageSrc, 1620).then((detailUrl) => {
      if (!cancelled && detailUrl) {
        setHdState({ forSrc: baseImageSrc, detailUrl, zoomUrl: null });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [activeProductId, baseImageSrc]);

  useEffect(() => {
    if (!isGalleryOpen || !activeProductId || !isSeededLocalProductImage(activeProductId, baseImageSrc)) {
      return;
    }

    let cancelled = false;
    resolvePreloadedHdUrl(activeProductId, baseImageSrc, 2048).then((zoomUrl) => {
      if (!cancelled && zoomUrl) {
        setHdState((prev) => ({
          forSrc: baseImageSrc,
          detailUrl: prev?.forSrc === baseImageSrc ? prev.detailUrl : zoomUrl,
          zoomUrl,
        }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isGalleryOpen, activeProductId, baseImageSrc]);

  useEffect(() => {
    if (!isGalleryOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsGalleryOpen(false);
      if (e.key === 'ArrowRight' && product?.images) {
        setSelectedImageIdx((prev) => (prev + 1) % product.images.length);
      }
      if (e.key === 'ArrowLeft' && product?.images) {
        setSelectedImageIdx((prev) => (prev - 1 + product.images.length) % product.images.length);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isGalleryOpen, product?.images]);

  const handleDelete = async () => {
    if (!product) return;
    if (window.confirm(`Вы уверены, что хотите безвозвратно удалить товар «${product.title}»?`)) {
      try {
        await deleteProduct(product.id);
        onNavigate({ page: 'catalog' });
      } catch {
        // Error toast handled in StoreContext
      }
    }
  };

  if (!product && productsLoading) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        <div className="h-5 w-36 bg-zinc-900 border border-zinc-800 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-7 aspect-[3/4] bg-[#111114] border border-zinc-800 animate-pulse" />
          <div className="lg:col-span-5 h-[420px] bg-[#111114] border border-zinc-800 animate-pulse" />
        </div>
      </div>
    );
  }

  if (!product && soldMeta) {
    const categoryLabel = CATEGORY_LABELS[soldMeta.category];
    const similarSoldTgUrl = `${BRAND_INFO.supportUrl}?text=${encodeURIComponent(
      `Привет! Открыл вещь в категории «${categoryLabel}», но она уже продана. Подскажи, есть ли похожие позиции в наличии?`
    )}`;
    return (
      <div className="max-w-[720px] mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 text-center space-y-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 bg-zinc-900 border border-zinc-700 text-xs font-mono uppercase tracking-wider text-zinc-400">
          <XCircle className="w-3.5 h-3.5 text-zinc-500" />
          <span>Снято с витрины</span>
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white uppercase">
          Эта вещь уже продана / снята с витрины
        </h1>
        <p className="text-sm sm:text-base text-zinc-400 leading-relaxed max-w-lg mx-auto">
          Позиция больше не доступна для просмотра и покупки, но в разделе «{categoryLabel}» есть другие вещи в наличии — посмотрите каталог или напишите нам в Telegram, поможем подобрать похожую модель.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate({ page: 'catalog', category: soldMeta.category })}
            className="w-full sm:w-auto px-6 py-3.5 bg-[#A3E635] text-[#09090B] text-sm font-bold hover:bg-lime-300 transition-colors cursor-pointer"
          >
            Смотреть похожие в этой категории
          </button>
          <a
            href={similarSoldTgUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 border border-zinc-700 text-zinc-200 hover:border-[#A3E635] hover:text-[#A3E635] text-sm font-medium transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Написать в Telegram</span>
          </a>
        </div>
        <div>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'catalog' })}
            className="text-xs text-zinc-500 hover:text-zinc-300 underline cursor-pointer"
          >
            Открыть весь каталог в наличии
          </button>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center space-y-5">
        <h1 className="font-display text-3xl text-white uppercase">Товар не найден</h1>
        <p className="text-sm text-zinc-400">
          Возможно, эта позиция была удалена или перемещена.
        </p>
        <button
          type="button"
          onClick={() => onNavigate({ page: 'catalog' })}
          className="px-6 py-3 bg-[#A3E635] text-[#09090B] text-sm font-semibold hover:bg-lime-300 transition-colors cursor-pointer"
        >
          Вернуться в каталог
        </button>
      </div>
    );
  }

  const isInCart = fittingIds.includes(product.id);
  const matchedHd = hdState && hdState.forSrc === baseImageSrc ? hdState : null;
  const displayImageSrc = matchedHd?.detailUrl || baseImageSrc;
  const zoomImageSrc = matchedHd?.zoomUrl || matchedHd?.detailUrl || baseImageSrc;

  const measurementRows = [
    { label: 'Длина', value: formatMeasurementValue(product.measurements?.length) },
    { label: 'Ширина', value: formatMeasurementValue(product.measurements?.width) },
    { label: 'Рукав', value: formatMeasurementValue(product.measurements?.sleeve) },
  ].filter((row) => row.value.length > 0);

  const orderPriceText = formatOrderPriceLabel(product.price, currency);

  const orderTelegramUrl = `${BRAND_INFO.supportUrl}?text=${encodeURIComponent(
    `Привет! Хочу заказать эту вещь:
📦 ${product.title}
📏 Размер: ${selectedSize || product.sizes.join(', ') || 'ONE SIZE'}
💰 Цена: ${orderPriceText}
🔗 Ссылка: https://lavkazombie.by/product/${product.id}`
  )}`;

  const askSimilarUrl = `${BRAND_INFO.supportUrl}?text=${encodeURIComponent(
    `Привет! Интересует похожая вещь на эту (уже продана): ${product.title} (была за ${orderPriceText}). Есть ли что-то похожее в шоуруме или в новых дропах?`
  )}`;

  const handlePhotoTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handlePhotoTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || product.images.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(delta) < 40) return;
    setSelectedImageIdx((prev) =>
      delta < 0
        ? (prev + 1) % product.images.length
        : (prev - 1 + product.images.length) % product.images.length
    );
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-10 pb-24 lg:pb-10 space-y-5 sm:space-y-8">
      {/* Back button */}
      <button
        type="button"
        onClick={() => onNavigate({ page: 'catalog' })}
        className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Назад в каталог</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
        {/* Sticky Gallery Left */}
        <div className="lg:col-span-7 space-y-3 sm:space-y-4 lg:sticky lg:top-24">
          <div
            onClick={() => setIsGalleryOpen(true)}
            onTouchStart={handlePhotoTouchStart}
            onTouchEnd={handlePhotoTouchEnd}
            title="Нажмите, чтобы открыть фото в HD на весь экран"
            className="relative aspect-[3/4] w-full bg-[#141417] border border-zinc-800/80 overflow-hidden cursor-zoom-in group"
          >
            <SafeImage
              src={displayImageSrc}
              fallbackSrc={displayImageSrc !== baseImageSrc ? baseImageSrc : undefined}
              alt={product.title}
              className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02] ${
                !product.inStock ? 'opacity-60 grayscale' : ''
              }`}
              fallbackLabel={product.title}
            />

            {/* In-Stock / Sold Badge on Image */}
            <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-10">
              {product.inStock ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-mono font-bold uppercase bg-[#09090B]/95 text-[#A3E635] border border-[#A3E635] shadow-lg">
                  <span className="w-2 h-2 rounded-full bg-[#A3E635] animate-pulse" />
                  В наличии в Минске
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-bold uppercase bg-zinc-900/95 text-zinc-400 border border-zinc-600 line-through shadow-lg">
                  <XCircle className="w-3.5 h-3.5" />
                  Продано
                </span>
              )}
            </div>

            {/* Image counter pill when multiple images */}
            {product.images.length > 1 && (
              <div className="absolute bottom-3 left-3 sm:bottom-4 sm:left-4 z-10 px-2.5 py-1 bg-[#09090B]/85 border border-zinc-700 text-[11px] font-mono text-zinc-200">
                {selectedImageIdx + 1} / {product.images.length}
              </div>
            )}

            {/* HD Zoom Badge */}
            <div className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 z-10 px-2.5 py-1 sm:py-1.5 bg-[#09090B]/85 hover:bg-[#09090B] border border-zinc-700 text-[11px] sm:text-xs text-white font-medium flex items-center gap-1.5 opacity-90 group-hover:opacity-100 transition-opacity">
              <ZoomIn className="w-3.5 h-3.5 text-[#A3E635]" />
              <span>HD зум</span>
            </div>
          </div>

          {product.images.length > 1 && (
            <>
              {/* Mobile slide dots */}
              <div className="flex sm:hidden items-center justify-center gap-1.5 pt-0.5">
                {product.images.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Фото ${idx + 1}`}
                    onClick={() => setSelectedImageIdx(idx)}
                    className={`h-1.5 transition-all cursor-pointer ${
                      idx === selectedImageIdx ? 'w-5 bg-[#A3E635]' : 'w-1.5 bg-zinc-700'
                    }`}
                  />
                ))}
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 sm:gap-3">
              {product.images.map((imgUrl, idx) => (
                <button
                  key={`${imgUrl}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImageIdx(idx)}
                  aria-label={`Показать фото ${idx + 1}`}
                  className={`aspect-[3/4] bg-[#141417] border overflow-hidden cursor-pointer transition-colors ${
                    idx === selectedImageIdx
                      ? 'border-[#A3E635]'
                      : 'border-zinc-800 hover:border-zinc-500'
                  }`}
                >
                  <SafeImage
                    src={imgUrl}
                    alt={`${product.title} — фото ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
            </>
          )}
        </div>

        {/* Purchase & Stock Module Right */}
        <div className="lg:col-span-5 bg-[#111114] border border-zinc-800/80 p-4 sm:p-8 space-y-6 sm:space-y-7 lg:sticky lg:top-24">
          <div className="space-y-3 border-b border-zinc-800/80 pb-6">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <span>{CATEGORY_LABELS[product.category]}</span>
              {product.era && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{product.era}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className={product.inStock ? 'text-[#A3E635] font-semibold' : 'text-zinc-500'}>
                {product.inStock ? 'В наличии' : 'Продано'}
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight uppercase">
              {product.title}
            </h1>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-baseline gap-3">
                <p className="font-mono tabular-nums text-3xl font-bold text-[#A3E635]">
                  {formatPrice(product.price, currency)}
                </p>
                {saleActive &&
                  saleSettings.showInCatalog &&
                  typeof product.originalPrice === 'number' &&
                  product.originalPrice > product.price && (
                    <>
                      <span className="font-mono tabular-nums text-lg text-zinc-500 line-through">
                        {formatPrice(product.originalPrice, currency)}
                      </span>
                      <span className="px-2 py-0.5 text-xs font-mono font-bold uppercase bg-[#A3E635] text-[#09090B]">
                        {product.saleBadge || 'SALE'}
                      </span>
                    </>
                  )}
              </div>
              <CurrencyToggle />
            </div>
          </div>

          {/* Admin Quick Control Box (When Logged in as Admin) */}
          {isAdmin && (
            <div className="p-4 bg-zinc-950 border border-zinc-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-zinc-300 uppercase flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#A3E635] animate-pulse"></span>
                  Управление товаром (Администратор)
                </span>
                <span className={`text-xs font-bold ${product.inStock ? 'text-[#A3E635]' : 'text-zinc-500'}`}>
                  {product.inStock ? '● В наличии' : '○ Продано'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'admin', editProductId: product.id })}
                  className="py-2.5 px-4 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 hover:border-[#A3E635] text-white text-xs font-mono font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Edit3 className="w-4 h-4 text-[#A3E635]" />
                  <span>Настройки товара</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void setProductInStock(product.id, !product.inStock).catch(() => {});
                  }}
                  className={`py-2.5 px-4 text-xs font-mono font-bold uppercase tracking-wider transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                    product.inStock
                      ? 'bg-red-950/50 border border-red-800 text-red-200 hover:bg-red-900'
                      : 'bg-lime-950/50 border border-lime-800 text-lime-200 hover:bg-lime-900'
                  }`}
                >
                  {product.inStock ? '✕ Отметить как ПРОДАНО' : '✓ Вернуть В НАЛИЧИЕ'}
                </button>
              </div>

              <button
                type="button"
                onClick={handleDelete}
                className="w-full py-2 px-3 bg-red-950/20 hover:bg-red-950/50 border border-red-900/60 text-red-400 hover:text-red-300 text-xs font-mono transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Удалить товар из базы</span>
              </button>
            </div>
          )}

          {/* Size Selection */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="text-zinc-300 font-medium uppercase tracking-wider">
                {product.sizes.length > 1 ? 'Доступные размеры' : 'Доступный размер'}
              </span>
              <span className="text-zinc-500 font-mono">
                {product.sizes.length > 1 ? 'Лимитированный тираж' : 'В 1 экземпляре'}
              </span>
            </div>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Размер товара">
              {product.sizes.map((size) => {
                const isSelected = selectedSize === size;
                return (
                  <button
                    key={size}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setSelectedSize(size)}
                    className={`min-w-[52px] h-11 px-4 font-mono text-sm transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-zinc-100 text-[#09090B] font-bold border border-zinc-100'
                        : 'bg-[#09090B] text-zinc-300 border border-zinc-700 hover:border-zinc-400'
                    }`}
                  >
                    {size}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Action Button: Order via Nikita in Telegram */}
          <div className="space-y-3">
            {product.inStock ? (
              <a
                href={orderTelegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackAnalyticsEvent('order_click', [product.id])}
                className="neon-btn w-full py-4 px-6 text-sm font-bold uppercase tracking-wider flex items-center justify-center gap-2.5 bg-[#A3E635] text-[#09090B] hover:bg-lime-300 transition-colors cursor-pointer shadow-md"
              >
                <MessageCircle className="w-5 h-5 fill-current" aria-hidden="true" />
                <span>Заказать в Telegram</span>
              </a>
            ) : (
              <div className="space-y-2">
                <div className="w-full py-3.5 px-6 bg-zinc-900 border border-zinc-800 text-zinc-500 text-sm font-bold uppercase tracking-wider flex items-center justify-center gap-2">
                  <XCircle className="w-4 h-4" />
                  <span>Товар уже продан</span>
                </div>
                <a
                  href={askSimilarUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 bg-transparent border border-zinc-700 text-zinc-300 hover:text-white text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Спросить наличие похожей вещи</span>
                </a>
              </div>
            )}

            <div>
              <button
                type="button"
                aria-pressed={isInCart}
                onClick={() => toggleFitting(product)}
                className={`w-full min-h-[44px] px-4 py-2.5 border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  isInCart
                    ? 'border-[#A3E635] bg-[#A3E635]/15 text-[#A3E635]'
                    : 'border-zinc-700 bg-[#09090B] text-zinc-200 hover:border-[#A3E635] hover:text-[#A3E635]'
                }`}
              >
                <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isInCart ? 'В корзине' : 'В корзину'}</span>
              </button>
            </div>
          </div>

          {/* Measurements */}
          {measurementRows.length > 0 && (
            <div className="space-y-3 border-t border-zinc-800/80 pt-5">
              <h2 className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                Замеры изделия (см)
              </h2>
              <div className="grid grid-cols-3 gap-2">
                {measurementRows.map((m) => (
                  <div key={m.label} className="bg-[#09090B] border border-zinc-800 p-2.5 text-center">
                    <p className="text-[11px] text-zinc-500">{m.label}</p>
                    <p className="font-mono text-sm font-semibold text-zinc-100 mt-0.5">{m.value}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Description */}
          {product.description && (
            <div className="space-y-2 border-t border-zinc-800/80 pt-5 text-sm text-zinc-300 leading-relaxed whitespace-pre-line">
              <h2 className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                Описание
              </h2>
              <p>{product.description}</p>
            </div>
          )}

          {/* Showroom & Delivery Info */}
          <div className="border-t border-zinc-800/80 pt-5 space-y-2.5 text-xs text-zinc-400">
            <div className="flex items-center gap-2 text-zinc-200 font-medium">
              <PackageCheck className="w-4 h-4 text-[#A3E635]" />
              <span>{BRAND_INFO.address}</span>
            </div>
            <p className="pl-6">
              Примерка ежедневно · {BRAND_INFO.hoursWeekdays} · {BRAND_INFO.hoursWeekend}
            </p>
            <div className="flex items-center gap-2 text-zinc-300 pt-1">
              <Truck className="w-4 h-4 text-zinc-500" />
              <span>{BRAND_INFO.deliverySummary}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Fullscreen HD Gallery Modal */}
      {isGalleryOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[70] bg-black/95 backdrop-blur-md flex flex-col justify-between p-4 sm:p-6 select-none"
            onClick={() => setIsGalleryOpen(false)}
          >
            {/* Top Bar */}
            <div
              className="flex items-center justify-between text-white border-b border-zinc-800 pb-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs font-bold text-[#A3E635] px-2.5 py-1 bg-[#A3E635]/15 border border-[#A3E635]/30">
                  HD Оригинал
                </span>
                <p className="font-semibold text-sm truncate max-w-[200px] sm:max-w-md text-white">
                  {product.title}
                </p>
              </div>

              <div className="flex items-center gap-4">
                {product.images.length > 1 && (
                  <span className="font-mono text-xs text-zinc-400">
                    {selectedImageIdx + 1} / {product.images.length}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setIsGalleryOpen(false)}
                  className="p-2 text-zinc-300 hover:text-white bg-zinc-900 border border-zinc-700 hover:border-[#A3E635] transition-colors cursor-pointer"
                  aria-label="Закрыть галерею"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Central Image with Navigation, Tap-Zoom & Touch Swipe */}
            <div
              className={`flex-1 flex items-center justify-center relative my-4 min-h-0 ${
                isLightboxZoomed ? 'overflow-auto touch-pan-x touch-pan-y' : 'overflow-hidden'
              }`}
              onTouchStart={handlePhotoTouchStart}
              onTouchEnd={handlePhotoTouchEnd}
              onClick={(e) => e.stopPropagation()}
            >
              {product.images.length > 1 && !isLightboxZoomed && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedImageIdx(
                      (prev) => (prev - 1 + product.images.length) % product.images.length
                    )
                  }
                  className="absolute left-2 sm:left-4 z-20 p-2 sm:p-3 bg-black/75 hover:bg-[#A3E635] hover:text-[#09090B] text-white border border-zinc-700 transition-colors cursor-pointer"
                  aria-label="Предыдущее фото"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
              )}

              <img
                src={zoomImageSrc}
                referrerPolicy="no-referrer"
                alt={product.title}
                onClick={() => setIsLightboxZoomed((z) => !z)}
                onError={(e) => {
                  if (baseImageSrc && e.currentTarget.src !== baseImageSrc) {
                    e.currentTarget.src = baseImageSrc;
                  }
                }}
                className={`shadow-2xl transition-transform duration-200 ${
                  isLightboxZoomed
                    ? 'max-h-none max-w-none w-[170vw] sm:w-auto sm:max-h-[140vh] cursor-zoom-out'
                    : 'max-h-[75vh] max-w-[92vw] object-contain cursor-zoom-in'
                }`}
              />

              {product.images.length > 1 && !isLightboxZoomed && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedImageIdx((prev) => (prev + 1) % product.images.length)
                  }
                  className="absolute right-2 sm:right-4 z-20 p-2 sm:p-3 bg-black/75 hover:bg-[#A3E635] hover:text-[#09090B] text-white border border-zinc-700 transition-colors cursor-pointer"
                  aria-label="Следующее фото"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              )}
            </div>

            {/* Bottom Thumbnails */}
            {product.images.length > 1 && (
              <div
                className="flex items-center justify-center gap-2 overflow-x-auto py-2"
                onClick={(e) => e.stopPropagation()}
              >
                {product.images.map((img, idx) => (
                  <button
                    key={`${img}-${idx}`}
                    type="button"
                    onClick={() => setSelectedImageIdx(idx)}
                    className={`w-12 h-16 bg-[#141417] border overflow-hidden cursor-pointer shrink-0 transition-colors ${
                      idx === selectedImageIdx
                        ? 'border-[#A3E635] ring-1 ring-[#A3E635]'
                        : 'border-zinc-800 opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img src={img} referrerPolicy="no-referrer" alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>,
          document.body
        )}

      {/* Mobile Sticky Bottom Purchase Bar */}
      {product.inStock && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#09090B]/95 backdrop-blur-md border-t border-zinc-800 px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] flex items-center gap-2.5 shadow-2xl">
          <div className="min-w-0 pr-1">
            <p className="font-mono tabular-nums text-base font-bold text-[#A3E635] leading-none">
              {formatPrice(product.price, currency)}
            </p>
            <p className="font-mono text-[11px] text-zinc-400 truncate mt-1">
              {selectedSize || product.sizes[0] || 'ONE SIZE'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => toggleFitting(product)}
            aria-label={isInCart ? 'Убрать из корзины' : 'Добавить в корзину'}
            className={`min-h-[42px] px-3 border inline-flex items-center justify-center gap-1.5 text-xs font-semibold shrink-0 cursor-pointer ${
              isInCart
                ? 'border-[#A3E635] bg-[#A3E635]/15 text-[#A3E635]'
                : 'border-zinc-700 bg-[#111114] text-zinc-200'
            }`}
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span>{isInCart ? 'В корзине' : 'В корзину'}</span>
          </button>

          <a
            href={orderTelegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackAnalyticsEvent('order_click', [product.id])}
            className="flex-1 min-h-[42px] px-3 bg-[#A3E635] text-[#09090B] text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5"
          >
            <MessageCircle className="w-4 h-4 fill-current shrink-0" />
            <span>Купить</span>
          </a>
        </div>
      )}
    </div>
  );
};
