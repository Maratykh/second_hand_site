import React from 'react';
import { ArrowRight, ExternalLink, MapPin, MessageCircle, Navigation, PackageCheck, SearchCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { HERO_BANNER_IMAGE } from '../data/seedProducts';
import { BRAND_INFO, PRODUCT_CATEGORIES } from '../types/store';
import type { AppRoute } from '../components/Header';
import { ProductCard } from '../components/ProductCard';
import { SafeImage } from '../components/SafeImage';
import { ScrollReveal } from '../components/ScrollReveal';

interface HomePageProps {
  onNavigate: (route: AppRoute) => void;
}

const HOW_TO_ORDER_STEPS = [
  {
    number: '01.',
    title: 'Выбрать в каталоге',
    description:
      'Изучите замеры и состояние вещи в карточке. Добавляйте понравившееся в «Корзину» перед заказом или визитом в шоурум.',
    icon: SearchCheck,
  },
  {
    number: '02.',
    title: 'Написать в Telegram',
    description: `Кнопка «Купить» на странице товара сразу открывает диалог с ${BRAND_INFO.supportHandle} с готовой ссылкой и бронью вещи.`,
    icon: MessageCircle,
  },
  {
    number: '03.',
    title: 'Шоурум или доставка',
    description:
      'Забирайте с примеркой в Минске либо отправим Европочтой и Белпочтой по Беларуси, СДЭКом — в Россию.',
    icon: PackageCheck,
  },
];

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const { products, productsLoading, heroSettings } = useStore();

  const displayArrivals = React.useMemo(() => {
    const fillToSix = (primary: typeof products) => {
      if (primary.length >= 6) return primary.slice(0, 6);
      const seen = new Set(primary.map((p) => p.id));
      const extras = products.filter((p) => p.inStock && !seen.has(p.id));
      return [...primary, ...extras].slice(0, 6);
    };

    if (heroSettings?.featuredProductIds && heroSettings.featuredProductIds.length > 0) {
      const idSet = new Set(heroSettings.featuredProductIds);
      const matched = products.filter((p) => idSet.has(p.id) && p.inStock);
      if (matched.length > 0) return fillToSix(matched);
    }
    const inStockFeatured = products.filter((p) => p.featured && p.inStock);
    if (inStockFeatured.length > 0) return fillToSix(inStockFeatured);
    const anyFeatured = products.filter((p) => p.featured);
    return anyFeatured.length > 0 ? fillToSix(anyFeatured) : products.slice(0, 6);
  }, [products, heroSettings?.featuredProductIds]);

  const categoryCounts = PRODUCT_CATEGORIES.map((cat) => ({
    ...cat,
    count: products.filter((p) => p.category === cat.key && p.inStock).length,
  }));

  return (
    <div className="space-y-12 sm:space-y-20">
      {/* Section 1: Storefront Hero */}
      <section className="relative overflow-hidden border-b border-zinc-800/80 bg-[#09090B]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-between py-1 sm:py-2 space-y-5 sm:space-y-8">
              <div className="space-y-3 sm:space-y-5">
                <p className="text-[11px] sm:text-xs font-medium tracking-[0.14em] uppercase text-zinc-400">
                  {heroSettings?.badge || 'Минск · ул. Веры Хоружей 3, оф. 308 (3й этаж)'}
                </p>
                <h1 className="font-display text-[clamp(2rem,4vw,3.6rem)] font-bold leading-[1.08] sm:leading-[1.12] tracking-tight text-white uppercase">
                  {heroSettings?.title || 'Селективный винтаж & архив'}
                </h1>
                <p className="text-sm sm:text-base text-zinc-400 leading-relaxed max-w-md">
                  {heroSettings?.description ||
                    'Оригинальные вещи 80-х, 90-х и Y2K штучного селектива. Европейский и американский архив с еженедельными дропами.'}
                </p>
              </div>

              <div className="space-y-4 sm:space-y-6">
                <div className="flex items-stretch gap-2.5 sm:gap-4">
                  <button
                    type="button"
                    onClick={() => onNavigate({ page: 'catalog' })}
                    className="neon-btn flex-1 sm:flex-initial justify-center inline-flex items-center px-4 sm:px-6 py-3.5 min-h-[44px] bg-[#A3E635] text-[#09090B] text-xs sm:text-sm font-bold uppercase tracking-wider hover:bg-lime-300 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>СМОТРЕТЬ КАТАЛОГ</span>
                  </button>
                  <a
                    href={BRAND_INFO.socials.telegram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="neon-outline-btn px-4 sm:px-5 py-3.5 min-h-[44px] inline-flex items-center justify-center border border-zinc-700 text-zinc-200 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                  >
                    Telegram
                  </a>
                </div>

                <div className="pt-5 border-t border-zinc-800/80 grid grid-cols-2 gap-4 text-xs text-zinc-400">
                  <div>
                    <p className="text-zinc-200 font-bold uppercase tracking-wide">ШОУРУМ В МИНСКЕ</p>
                    <p className="mt-0.5">ул. Веры Хоружей 3, оф. 308</p>
                    <p>(3й этаж)</p>
                  </div>
                  <div>
                    <p className="text-zinc-200 font-bold uppercase tracking-wide">ОТПРАВКА ПОЧТОЙ</p>
                    <p className="mt-0.5">по Беларуси и России</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 relative min-h-[240px] sm:min-h-[420px] bg-[#141417] border border-zinc-800/80 overflow-hidden">
              <SafeImage
                src={heroSettings?.bannerImage || HERO_BANNER_IMAGE}
                alt="Шоурум винтажной одежды Лавка Зомби в Минске"
                className="w-full h-full object-cover lg:absolute lg:inset-0"
                fallbackLabel="Лавка Зомби — Шоурум Минск"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09090B]/85 via-transparent to-transparent"
              />
              <div className="absolute bottom-3 left-3 right-3 sm:bottom-5 sm:left-5 sm:right-auto flex flex-wrap items-end justify-between gap-3">
                <div className="text-xs sm:text-sm text-zinc-200 leading-snug space-y-0.5 bg-black/60 backdrop-blur-xs px-3 py-2 border border-zinc-800/70">
                  <p className="font-semibold text-white">Шоурум открыт ежедневно:</p>
                  <p className="text-zinc-200">{BRAND_INFO.hoursWeekdays}</p>
                  <p className="text-zinc-200">{BRAND_INFO.hoursWeekend}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: New Arrivals */}
      <section className="max-w-[1280px] mx-auto px-2.5 sm:px-6 lg:px-8 space-y-6 sm:space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-zinc-800/80 pb-5 px-1.5 sm:px-0">
          <div>
            <p className="text-xs text-zinc-500 tracking-[0.08em] uppercase">Свежий дроп</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white uppercase tracking-tight mt-1">
              Новые поступления
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'catalog' })}
            className="inline-flex items-center gap-2 text-sm font-medium text-zinc-300 hover:text-[#A3E635] transition-colors cursor-pointer self-start sm:self-auto"
          >
            <span>Весь каталог ({products.length})</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {productsLoading ? (
          <div className="grid grid-cols-3 lg:grid-cols-4 gap-1.5 sm:gap-5 lg:gap-6">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className={`bg-[#111114] border border-zinc-800 aspect-[3/4] animate-pulse ${
                  n > 4 ? 'lg:hidden' : ''
                }`}
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-3 lg:grid-cols-4 gap-1.5 sm:gap-5 lg:gap-6">
            {displayArrivals.map((product, idx) => (
              <div key={product.id} className={idx >= 4 ? 'lg:hidden h-full' : 'h-full'}>
                <ProductCard
                  product={product}
                  index={idx}
                  compactMobile
                  onSelect={(id) => onNavigate({ page: 'product', productId: id })}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 3: How to Order (3 steps) & Reviews */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12 border-t border-zinc-800/80 pt-14">
        {/* How to Order */}
        <div className="space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs text-zinc-500 tracking-[0.08em] uppercase">Покупка и примерка</p>
              <h2 className="font-display text-3xl font-bold text-white uppercase tracking-tight mt-1">
                Как забрать вещь
              </h2>
            </div>
            <a
              href={BRAND_INFO.supportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-sm font-medium text-[#A3E635] hover:underline self-start sm:self-auto"
            >
              <span>Написать в Telegram ({BRAND_INFO.supportHandle})</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
            {HOW_TO_ORDER_STEPS.map((step, idx) => {
              const Icon = step.icon;
              return (
                <ScrollReveal key={step.number} delayMs={idx * 70} className="h-full">
                  <div className="vintage-panel p-5 sm:p-7 flex flex-col justify-between gap-4 h-full">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-baseline gap-2.5 min-w-0">
                        <span className="font-mono text-sm font-semibold text-[#A3E635] tabular-nums shrink-0">
                          {step.number}
                        </span>
                        <h3 className="font-display text-xl font-bold text-white uppercase leading-tight">
                          {step.title}
                        </h3>
                      </div>
                      <Icon className="w-5 h-5 text-zinc-400 shrink-0 mt-0.5" aria-hidden="true" />
                    </div>
                    <p className="text-sm text-zinc-400 leading-relaxed">{step.description}</p>
                  </div>
                </ScrollReveal>
              );
            })}
          </div>
        </div>

        {/* Reviews Block */}
        <div className="vintage-panel p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs text-zinc-500 tracking-[0.08em] uppercase">
              Фидбек и отчеты
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white uppercase">
              Отзывы и посылки
            </h2>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Сотни живых фото распаковок, отзывы о вещах и квитанции отправок от покупателей из Беларуси и России собраны в нашем отзывнике ВКонтакте.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href={BRAND_INFO.reviewsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="neon-btn inline-flex items-center gap-2 px-6 py-3.5 min-h-[44px] bg-[#A3E635] text-[#09090B] text-sm font-bold hover:bg-lime-300 transition-colors whitespace-nowrap"
            >
              <span>Отзывы в VK</span>
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
            </a>
            <a
              href={BRAND_INFO.socials.instagram}
              target="_blank"
              rel="noopener noreferrer"
              className="neon-outline-btn inline-flex items-center gap-2 px-5 py-3.5 min-h-[44px] border border-zinc-700 text-zinc-200 text-sm font-medium whitespace-nowrap"
            >
              <span>Instagram @lavkazombie</span>
            </a>
          </div>
        </div>
      </section>

      {/* Section 4: Categories & Minsk Showroom */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 border-t border-zinc-800/80 pt-14">
          <div className="lg:col-span-7 space-y-6">
            <div>
              <p className="text-xs text-zinc-500 tracking-[0.08em] uppercase">Навигация по архиву</p>
              <h2 className="font-display text-3xl font-bold text-white uppercase tracking-tight mt-1">
                Категории
              </h2>
            </div>

            <div className="divide-y divide-zinc-800/80 border-y border-zinc-800/80">
              {categoryCounts.map((cat, idx) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => onNavigate({ page: 'catalog', category: cat.key })}
                  className="w-full py-4 px-2 flex items-center justify-between text-left group hover:bg-[#111114] transition-colors cursor-pointer"
                >
                  <div className="flex items-baseline gap-4">
                    <span className="font-mono text-xs text-zinc-500 tabular-nums">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <span className="text-base sm:text-lg font-medium text-zinc-200 group-hover:text-white transition-colors">
                      {cat.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-mono text-xs text-zinc-500 tabular-nums">
                      {cat.count} шт.
                    </span>
                    <ArrowRight
                      className="w-4 h-4 text-zinc-500 group-hover:text-[#A3E635] group-hover:translate-x-0.5 transition-all"
                      aria-hidden="true"
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#111114] border border-zinc-800/80 p-7 sm:p-8 flex flex-col justify-between gap-8">
            <div className="space-y-4">
              <p className="text-xs text-zinc-500 tracking-[0.08em] uppercase">Шоурум в центре Минска</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white uppercase">
                Приходите на примерку
              </h2>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Все вещи из каталога висят в нашем шоуруме на Веры Хоружей. Можно примерить вживую, оценить состояние и забрать на месте.
              </p>
            </div>

            <div className="space-y-4 pt-5 border-t border-zinc-800/80 text-sm">
              <div className="space-y-1.5">
                <p className="text-zinc-100 font-medium">{BRAND_INFO.address}</p>
                <p className="text-zinc-400">
                  {BRAND_INFO.hoursWeekdays} · {BRAND_INFO.hoursWeekend}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={BRAND_INFO.yandexMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-[#A3E635] text-[#09090B] text-xs font-bold uppercase tracking-wider hover:bg-lime-300 transition-colors whitespace-nowrap"
                >
                  <Navigation className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Яндекс Карты</span>
                </a>
                <a
                  href={BRAND_INFO.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 border border-zinc-700 text-zinc-200 hover:border-[#A3E635] hover:text-[#A3E635] text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap"
                >
                  <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Google Карты</span>
                </a>
              </div>
              <div className="pt-1 flex flex-wrap gap-4 text-xs">
                <a
                  href={BRAND_INFO.socials.vk}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-zinc-300 underline decoration-zinc-600 hover:text-[#A3E635] hover:decoration-[#A3E635]"
                >
                  Группа VK
                </a>
                <a
                  href={BRAND_INFO.socials.instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-zinc-300 underline decoration-zinc-600 hover:text-[#A3E635] hover:decoration-[#A3E635]"
                >
                  Instagram
                </a>
                <a
                  href={BRAND_INFO.supportUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-zinc-300 underline decoration-zinc-600 hover:text-[#A3E635] hover:decoration-[#A3E635]"
                >
                  Вопросы: {BRAND_INFO.supportHandle}
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
