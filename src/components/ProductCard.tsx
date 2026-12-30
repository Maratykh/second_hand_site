import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Edit3,
  GripVertical,
  MessageCircle,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Product } from '../types/store';
import { BRAND_INFO, CATEGORY_LABELS } from '../types/store';
import { formatOrderPriceLabel, formatPrice } from '../utils/storeLogic';
import { SafeImage } from './SafeImage';
import { ScrollReveal } from './ScrollReveal';

export interface ProductCardReorderProps {
  enabled: boolean;
  position: number;
  isDragging?: boolean;
  isDragOver?: boolean;
  onDragStart: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onDragEnd: () => void;
  onMoveStep?: (delta: -1 | 1) => void;
}

interface ProductCardProps {
  product: Product;
  onSelect: (productId: string) => void;
  index?: number;
  compactMobile?: boolean;
  forceShowSale?: boolean;
  reorderProps?: ProductCardReorderProps;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onSelect,
  index = 0,
  compactMobile = false,
  forceShowSale = false,
  reorderProps,
}) => {
  const {
    fittingIds,
    toggleFitting,
    isAdmin,
    setProductInStock,
    deleteProduct,
    currency,
    saleSettings,
    saleActive,
    trackAnalyticsEvent,
  } = useStore();

  const hasSaleDiscount =
    saleActive &&
    (saleSettings.showInCatalog || forceShowSale) &&
    typeof product.originalPrice === 'number' &&
    product.originalPrice > product.price;

  const isInCart = fittingIds.includes(product.id);
  const displayTitle = product.title.trim() || 'Винтажная позиция';
  const delayMs = Math.min((index % 4) * 65, 195);
  const orderPriceText = formatOrderPriceLabel(product.price, currency);

  const orderTelegramUrl = `${BRAND_INFO.supportUrl}?text=${encodeURIComponent(
    `Привет! Хочу заказать: ${displayTitle} (${product.sizes.join(', ') || 'размер не указан'}, ${orderPriceText}).\nТовар: https://lavkazombie.by/product/${product.id}`
  )}`;

  const handleToggleStock = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      await setProductInStock(product.id, !product.inStock);
    } catch {
      // Error toast handled in StoreContext
    }
  };

  const handleDelete = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (window.confirm(`Удалить вещь «${displayTitle}» из каталога?`)) {
      try {
        await deleteProduct(product.id);
      } catch {
        // Error toast handled in StoreContext
      }
    }
  };

  const isReorder = Boolean(reorderProps?.enabled);

  return (
    <ScrollReveal delayMs={delayMs} className="h-full">
      <article
        draggable={isReorder}
        onDragStart={isReorder ? reorderProps?.onDragStart : undefined}
        onDragOver={isReorder ? reorderProps?.onDragOver : undefined}
        onDrop={isReorder ? reorderProps?.onDrop : undefined}
        onDragEnd={isReorder ? reorderProps?.onDragEnd : undefined}
        className={`vintage-card group relative flex flex-col h-full bg-[#111114] border transition-all ${
          reorderProps?.isDragOver
            ? 'border-[#A3E635] ring-2 ring-[#A3E635] scale-[0.98]'
            : reorderProps?.isDragging
            ? 'opacity-50 border-zinc-500'
            : isReorder
            ? 'border-dashed border-lime-500/60 hover:border-[#A3E635] cursor-grab active:cursor-grabbing'
            : 'border-zinc-800/80 hover:border-zinc-700'
        }`}
      >
        {isReorder && reorderProps && (
          <div className="bg-[#A3E635] text-[#09090B] px-1.5 sm:px-2.5 py-1 flex items-center justify-between gap-1 text-[10px] sm:text-xs font-mono font-bold select-none">
            <span className="inline-flex items-center gap-0.5 sm:gap-1 truncate">
              <GripVertical className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span>#{reorderProps.position + 1}</span>
            </span>
            {reorderProps.onMoveStep && (
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    reorderProps.onMoveStep?.(-1);
                  }}
                  aria-label="Сдвинуть левее/выше"
                  className="p-0.5 hover:bg-[#09090B]/15 cursor-pointer"
                >
                  <ArrowLeft className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    reorderProps.onMoveStep?.(1);
                  }}
                  aria-label="Сдвинуть правее/ниже"
                  className="p-0.5 hover:bg-[#09090B]/15 cursor-pointer"
                >
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Image + Stock Badge */}
        <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#141417]">
          <a
            href={`/product/${encodeURIComponent(product.id)}`}
            draggable={false}
            onClick={(e) => {
              e.preventDefault();
              if (!isReorder) onSelect(product.id);
            }}
            aria-label={`Открыть товар «${displayTitle}»`}
            className="block w-full h-full focus-visible:outline-2 focus-visible:outline-[#A3E635]"
          >
            <SafeImage
              src={product.images[0]}
              alt={displayTitle}
              className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${
                !product.inStock ? 'opacity-50 grayscale' : ''
              }`}
              fallbackLabel={displayTitle}
            />

            <div className="absolute top-1.5 left-1.5 sm:top-3 sm:left-3 z-10 flex flex-col items-start gap-1">
              {product.inStock ? (
                <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono font-bold uppercase bg-[#09090B]/90 text-[#A3E635] border border-[#A3E635]/40 backdrop-blur-xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#A3E635]" />
                  В наличии
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-1.5 sm:px-2.5 py-0.5 sm:py-1 text-[9px] sm:text-[11px] font-mono font-bold uppercase bg-zinc-900/95 text-zinc-400 border border-zinc-700 backdrop-blur-xs line-through">
                  Продано
                </span>
              )}
              {hasSaleDiscount && (
                <span className="inline-flex items-center px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[11px] font-mono font-bold uppercase bg-[#A3E635] text-[#09090B] shadow-sm">
                  {product.saleBadge || 'SALE'}
                </span>
              )}
            </div>
          </a>
        </div>

        {/* Content & Actions */}
        <div
          className={`${
            compactMobile ? 'p-1.5 gap-1.5' : 'p-2.5 gap-2'
          } sm:p-5 sm:gap-3 flex flex-col flex-1 justify-between min-w-0`}
        >
          <a
            href={`/product/${encodeURIComponent(product.id)}`}
            draggable={false}
            onClick={(e) => {
              e.preventDefault();
              if (!isReorder) onSelect(product.id);
            }}
            className="block space-y-1 sm:space-y-1.5 min-w-0 focus-visible:outline-2 focus-visible:outline-[#A3E635]"
          >
            <div className="hidden sm:flex items-center gap-2 text-xs text-zinc-500">
              <span>{CATEGORY_LABELS[product.category]}</span>
              {product.era && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{product.era}</span>
                </>
              )}
            </div>
            <h3
              className={`${
                compactMobile
                  ? 'text-[11px] leading-[1.2] min-h-[2.4em]'
                  : 'text-xs leading-snug'
              } sm:text-base sm:leading-snug sm:min-h-0 font-semibold text-zinc-100 group-hover:text-white transition-colors line-clamp-2`}
            >
              {displayTitle}
            </h3>
          </a>

          <div
            className={`${
              compactMobile ? 'pt-1.5 space-y-1.5' : 'pt-2 space-y-2'
            } sm:pt-3 sm:space-y-3 border-t border-zinc-800/70 min-w-0`}
          >
            {/* Mobile Compact Row (fits 3-per-row cleanly without button breakage) */}
            {compactMobile ? (
              <div className="sm:hidden space-y-1.5 min-w-0">
                <div className="flex items-baseline justify-between gap-1 min-w-0">
                  <div className="flex items-baseline gap-1 min-w-0 truncate">
                    <span className="font-mono tabular-nums text-[11px] font-bold text-[#A3E635] truncate">
                      {formatPrice(product.price, currency)}
                    </span>
                    {hasSaleDiscount && product.originalPrice && (
                      <span className="font-mono tabular-nums text-[9px] text-zinc-500 line-through shrink-0">
                        {formatPrice(product.originalPrice, currency)}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[9px] text-zinc-400 truncate shrink-0 max-w-[44%]">
                    {product.sizes[0] || 'OS'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => toggleFitting(product)}
                  aria-label={isInCart ? 'Убрать из корзины' : 'Добавить в корзину'}
                  className={`w-full min-h-[28px] px-1 py-1 border text-[10px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
                    isInCart
                      ? 'bg-[#A3E635]/15 border-[#A3E635] text-[#A3E635]'
                      : 'bg-[#09090B] border-zinc-800 text-zinc-300'
                  }`}
                >
                  <ShoppingBag className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{isInCart ? 'В корз.' : 'В корзину'}</span>
                </button>
              </div>
            ) : (
              <div className="sm:hidden flex items-center justify-between gap-1.5 min-w-0">
                <div className="min-w-0">
                  <div className="flex items-baseline gap-1.5 min-w-0">
                    <span className="font-mono tabular-nums text-sm font-bold text-[#A3E635] leading-tight truncate">
                      {formatPrice(product.price, currency)}
                    </span>
                    {hasSaleDiscount && product.originalPrice && (
                      <span className="font-mono tabular-nums text-[10px] text-zinc-500 line-through shrink-0">
                        {formatPrice(product.originalPrice, currency)}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[10px] text-zinc-400 truncate block mt-0.5">
                    {product.sizes[0] || 'ONE SIZE'}
                    {product.category === 'shoes' && !(product.sizes[0] || '').includes('EU') ? ' EU' : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => toggleFitting(product)}
                  aria-label={isInCart ? 'Убрать из корзины' : 'Добавить в корзину'}
                  title={isInCart ? 'В корзине' : 'В корзину'}
                  className={`w-8 h-8 shrink-0 flex items-center justify-center border transition-colors cursor-pointer ${
                    isInCart
                      ? 'bg-[#A3E635]/15 border-[#A3E635] text-[#A3E635]'
                      : 'bg-[#09090B] border-zinc-800 text-zinc-300'
                  }`}
                >
                  <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* Desktop Price + Size Row */}
            <div className="hidden sm:flex items-center justify-between gap-1.5 min-w-0">
              <div className="flex items-baseline gap-2 min-w-0">
                <span className="font-mono tabular-nums text-lg font-bold text-[#A3E635] leading-tight">
                  {formatPrice(product.price, currency)}
                </span>
                {hasSaleDiscount && product.originalPrice && (
                  <span className="font-mono tabular-nums text-xs text-zinc-500 line-through">
                    {formatPrice(product.originalPrice, currency)}
                  </span>
                )}
              </div>
              <span className="font-mono text-xs text-zinc-400 truncate">
                {product.sizes.join(' / ')}
                {product.category === 'shoes' && !product.sizes.join(' ').includes('EU') ? ' EU' : ''}
              </span>
            </div>

            {/* Direct Order & Cart Actions (Desktop / Tablet) */}
            <div className="hidden sm:block space-y-2">
              {product.inStock ? (
                <a
                  href={orderTelegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackAnalyticsEvent('order_click', [product.id])}
                  className="w-full min-h-[38px] px-3 py-2 bg-[#A3E635] text-[#09090B] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-lime-300 transition-colors uppercase tracking-wider cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5 fill-current" />
                  <span>Заказать</span>
                </a>
              ) : (
                <a
                  href={`${BRAND_INFO.supportUrl}?text=${encodeURIComponent(
                    `Привет! Интересует похожая вещь на эту (уже продана): ${displayTitle} (${orderPriceText}). Есть ли похожее в шоуруме?\nТовар: https://lavkazombie.by/product/${product.id}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[38px] px-3 py-2 bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-400 hover:text-white text-xs font-mono font-medium inline-flex items-center justify-center gap-1.5 uppercase transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Спросить наличие</span>
                </a>
              )}

              <button
                type="button"
                onClick={() => toggleFitting(product)}
                className={`w-full min-h-[34px] px-2.5 py-1.5 text-xs font-medium inline-flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                  isInCart
                    ? 'bg-[#A3E635]/10 border-[#A3E635] text-[#A3E635]'
                    : 'bg-[#09090B] border-zinc-800 text-zinc-300 hover:border-zinc-600'
                }`}
              >
                <ShoppingBag className="w-3 h-3 shrink-0" />
                <span>{isInCart ? 'В корзине' : 'В корзину'}</span>
              </button>
            </div>

            {/* In-Catalog Admin Controls */}
            {isAdmin && (
              <div
                className={`pt-1.5 sm:pt-2 mt-1 border-t border-dashed border-[#A3E635]/40 bg-[#A3E635]/5 ${
                  compactMobile ? '-mx-1.5 -mb-1.5 p-1.5' : '-mx-2.5 -mb-2.5 p-2'
                } sm:-mx-5 sm:-mb-5 sm:p-2.5 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-1.5`}
              >
                <a
                  href={`/admin?edit=${encodeURIComponent(product.id)}`}
                  onClick={(e) => {
                    e.stopPropagation();
                  }}
                  className="flex-1 py-1 sm:py-1.5 px-1.5 sm:px-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 hover:border-[#A3E635] text-white text-[10px] sm:text-[11px] font-mono font-medium inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                  title="Открыть страницу настроек товара"
                >
                  <Edit3 className="w-3 h-3 text-[#A3E635] shrink-0" />
                  <span className="truncate">Настр.</span>
                </a>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={handleToggleStock}
                    title={product.inStock ? 'Нажмите, чтобы отметить ПРОДАНО' : 'Нажмите, чтобы вернуть В НАЛИЧИЕ'}
                    className={`flex-1 sm:flex-initial py-1 sm:py-1.5 px-1.5 sm:px-2 border text-[10px] sm:text-[11px] font-mono font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                      product.inStock
                        ? 'bg-red-950/40 border-red-800 text-red-300 hover:bg-red-900/60'
                        : 'bg-lime-950/40 border-lime-800 text-lime-300 hover:bg-lime-900/60'
                    }`}
                  >
                    {product.inStock ? '✕ Прод.' : '✓ Нал.'}
                  </button>

                  <button
                    type="button"
                    onClick={handleDelete}
                    title="Удалить товар из каталога"
                    className="p-1 sm:p-1.5 bg-red-950/30 hover:bg-red-900/60 border border-red-800/80 text-red-400 hover:text-red-200 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </article>
    </ScrollReveal>
  );
};
