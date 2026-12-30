import React, { useMemo } from 'react';
import {
  MessageCircle,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BRAND_INFO, CATEGORY_LABELS } from '../types/store';
import { buildCartOrderMessage, buildCartOrderTelegramUrl, copyTextQuietly, formatMeasurementValue, formatOrderPriceLabel, formatPrice } from '../utils/storeLogic';
import { SafeImage } from '../components/SafeImage';
import type { AppRoute } from '../components/Header';
import zombieSuitUrl from '../assets/images/zombie_suit.webp';

interface FittingsPageProps {
  initialTab?: 'fittings' | 'favorites';
  onNavigate: (route: AppRoute) => void;
}

export const FittingsPage: React.FC<FittingsPageProps> = ({ onNavigate }) => {
  const {
    products,
    fittingIds,
    fittingNotes,
    toggleFitting,
    setFittingNote,
    clearFittings,
    currency,
    saleSettings,
    saleActive,
    trackAnalyticsEvent,
  } = useStore();

  const cartProducts = useMemo(
    () =>
      fittingIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p)),
    [fittingIds, products]
  );

  const inStockCartProducts = useMemo(
    () => cartProducts.filter((p) => p.inStock),
    [cartProducts]
  );

  const totalInStockByn = useMemo(
    () =>
      inStockCartProducts.reduce(
        (sum, p) => sum + (Number.isFinite(p.price) ? Math.max(0, p.price) : 0),
        0
      ),
    [inStockCartProducts]
  );

  const orderAllTelegramUrl = useMemo(
    () => buildCartOrderTelegramUrl(inStockCartProducts, currency, BRAND_INFO.supportUrl, fittingNotes),
    [inStockCartProducts, currency, fittingNotes]
  );

  const orderAllMessage = useMemo(
    () => buildCartOrderMessage(inStockCartProducts, currency, fittingNotes),
    [inStockCartProducts, currency, fittingNotes]
  );

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-10 space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-zinc-800/80 pb-5">
        <div className="space-y-1">
          <p className="text-xs text-zinc-500 tracking-[0.08em] uppercase">
            Выбранные позиции
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold text-white uppercase tracking-tight">
            Корзина{cartProducts.length > 0 ? ` (${cartProducts.length})` : ''}
          </h1>
        </div>

        {cartProducts.length > 0 && (
          <button
            type="button"
            onClick={clearFittings}
            className="px-3.5 py-2 min-h-[38px] border border-zinc-800 text-xs text-zinc-400 hover:text-red-400 hover:border-red-400/50 transition-colors cursor-pointer shrink-0"
          >
            Очистить корзину
          </button>
        )}
      </div>

      {/* Cart Items */}
      <div className="space-y-6">

        {cartProducts.length === 0 ? (
          <div className="bg-[#111114] border border-zinc-800/80 p-10 sm:p-14 text-center space-y-5">
            <div className="relative inline-block mx-auto mb-1 animate-zombie-float">
              <img
                src={zombieSuitUrl}
                alt="Лавка Зомби"
                className="w-16 sm:w-20 h-auto mx-auto object-contain filter drop-shadow-[0_0_14px_rgba(163,230,53,0.35)] drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)]"
              />
            </div>
            <div className="space-y-2 max-w-md mx-auto">
              <h2 className="font-display text-2xl font-bold text-white uppercase">
                Корзина пока пуста
              </h2>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Нажимайте кнопку «В корзину» на карточках в каталоге или внутри товара — выбранные вещи сохранятся здесь.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'catalog' })}
              className="neon-btn inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#A3E635] text-[#09090B] text-sm font-bold uppercase tracking-wider hover:bg-lime-300 transition-colors cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
              <span>ПЕРЕЙТИ В КАТАЛОГ</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5" data-testid="cart-list">
            {cartProducts.map((product) => {
              const defaultSize = product.sizes[0] || 'ONE SIZE';
              const noteValue = fittingNotes[product.id] || '';
              const m = product.measurements;
              const hasMeasurements = Boolean(m?.length || m?.width || m?.sleeve);

              return (
                <article
                  key={product.id}
                  className="bg-[#111114] border border-zinc-800/80 p-4 sm:p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex gap-4">
                    <a
                      href={`/product/${encodeURIComponent(product.id)}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate({ page: 'product', productId: product.id });
                      }}
                      className="w-24 sm:w-28 aspect-[3/4] shrink-0 bg-[#141417] border border-zinc-800 overflow-hidden"
                    >
                      <SafeImage
                        src={product.images[0]}
                        alt={product.title}
                        className="w-full h-full object-cover"
                      />
                    </a>

                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center gap-2 text-xs text-zinc-500">
                        <span>{CATEGORY_LABELS[product.category]}</span>
                        {product.era && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{product.era}</span>
                          </>
                        )}
                      </div>

                      <a
                        href={`/product/${encodeURIComponent(product.id)}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate({ page: 'product', productId: product.id });
                        }}
                        className="block text-base font-semibold text-white hover:text-[#A3E635] transition-colors line-clamp-2"
                      >
                        {product.title.trim() || 'Винтажная позиция'}
                      </a>

                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="font-mono tabular-nums text-base font-semibold text-[#A3E635]">
                          {formatPrice(product.price, currency)}
                        </span>
                        {saleActive &&
                          saleSettings.showInCatalog &&
                          typeof product.originalPrice === 'number' &&
                          product.originalPrice > product.price && (
                            <span className="font-mono tabular-nums text-xs text-zinc-500 line-through">
                              {formatPrice(product.originalPrice, currency)}
                            </span>
                          )}
                        <span className="font-mono text-xs text-zinc-400">
                          Размер: {product.sizes.join(' / ')}
                        </span>
                      </div>

                      {hasMeasurements && (
                        <p className="text-xs font-mono text-zinc-400 tabular-nums">
                          {[
                            m?.length ? `Длина: ${formatMeasurementValue(m.length)}` : null,
                            m?.width ? `Ширина: ${formatMeasurementValue(m.width)}` : null,
                            m?.sleeve ? `Рукав: ${formatMeasurementValue(m.sleeve)}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Personal Note */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor={`cart-note-${product.id}`}
                      className="block text-xs text-zinc-400"
                    >
                      Заметка к вещи
                    </label>
                    <input
                      id={`cart-note-${product.id}`}
                      type="text"
                      maxLength={200}
                      value={noteValue}
                      onChange={(e) => setFittingNote(product.id, e.target.value)}
                      placeholder="Например: померить в шоуруме, уточнить замер"
                      className="w-full px-3 py-2 bg-[#09090B] border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-[#A3E635]"
                    />
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-zinc-800/70">
                    {product.inStock ? (
                      <a
                        href={`${BRAND_INFO.supportUrl}?text=${encodeURIComponent(
                          `Привет! Хочу заказать из корзины: ${product.title} (${defaultSize}, ${formatOrderPriceLabel(product.price, currency)}).\nТовар: https://lavkazombie.by/product/${product.id}`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackAnalyticsEvent('order_click', [product.id])}
                        className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] bg-[#A3E635] text-[#09090B] text-xs font-bold uppercase tracking-wider hover:bg-lime-300 transition-colors cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                        <span>ЗАКАЗАТЬ</span>
                      </a>
                    ) : (
                      <a
                        href={`${BRAND_INFO.supportUrl}?text=${encodeURIComponent(
                          `Привет! Интересует похожая вещь (в корзине отмечена как проданная): ${product.title} (была за ${formatOrderPriceLabel(product.price, currency)}). Есть ли что-то похожее в шоуруме?\nТовар: https://lavkazombie.by/product/${product.id}`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white text-xs font-medium transition-colors cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Уточнить наличие</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleFitting(product)}
                      aria-label={`Убрать «${product.title}» из корзины`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs text-zinc-400 hover:text-red-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Убрать</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {inStockCartProducts.length > 0 && (
          <div className="bg-[#111114] border border-zinc-800/80 p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-0.5">
              <p className="text-xs text-zinc-400 uppercase tracking-wider">
                К оформлению: {inStockCartProducts.length} шт.
              </p>
              <p className="font-mono tabular-nums text-xl font-bold text-[#A3E635]">
                {formatPrice(totalInStockByn, currency)}
              </p>
            </div>

            <a
              href={orderAllTelegramUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                copyTextQuietly(orderAllMessage);
                trackAnalyticsEvent('order_click', inStockCartProducts.map((p) => p.id));
              }}
              className="neon-btn w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[46px] bg-[#A3E635] text-[#09090B] text-xs sm:text-sm font-bold uppercase tracking-wider hover:bg-lime-300 transition-colors shrink-0"
            >
              <MessageCircle className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
              <span>
                {inStockCartProducts.length > 1
                  ? `Оформить всё в Telegram (${inStockCartProducts.length})`
                  : 'Оформить в Telegram'}
              </span>
            </a>
          </div>
        )}
      </div>
    </div>
  );
};
