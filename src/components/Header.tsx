import React, { useMemo, useState } from 'react';
import { Menu, MessageCircle, Search, ShoppingBag, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BRAND_INFO } from '../types/store';
import { buildCartOrderMessage, buildCartOrderTelegramUrl, copyTextQuietly } from '../utils/storeLogic';

export type AppRoute =
  | { page: 'home' }
  | { page: 'catalog'; category?: string; search?: string; inStock?: boolean; sale?: boolean }
  | { page: 'product'; productId: string }
  | { page: 'find-us' }
  | { page: 'cart' }
  | { page: 'fittings'; tab?: 'fittings' | 'favorites' }
  | { page: 'about' }
  | { page: 'checkout' }
  | { page: 'admin'; editProductId?: string };

interface HeaderProps {
  currentPage: AppRoute['page'];
  onNavigate: (route: AppRoute) => void;
}

export const Header: React.FC<HeaderProps> = ({ currentPage, onNavigate }) => {
  const { validFittingCount, fittingIds, fittingNotes, products, currency, isAdmin, promoSettings, saleSettings, saleActive, trackAnalyticsEvent } = useStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [headerSearch, setHeaderSearch] = useState('');

  const inStockCartProducts = useMemo(
    () =>
      fittingIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p && p.inStock)),
    [fittingIds, products]
  );

  const headerOrderUrl = useMemo(
    () => buildCartOrderTelegramUrl(inStockCartProducts, currency, BRAND_INFO.supportUrl, fittingNotes),
    [inStockCartProducts, currency, fittingNotes]
  );
  const headerOrderMessage = useMemo(
    () => buildCartOrderMessage(inStockCartProducts, currency, fittingNotes),
    [inStockCartProducts, currency, fittingNotes]
  );

  const showSaleNav = saleActive && saleSettings.showNavLink;
  const showSalePromo = saleActive && saleSettings.showInPromoBar;

  const navItems: Array<{ label: string; route: AppRoute; key: string; matchKeys?: AppRoute['page'][]; href: string }> = [
    { label: 'ГЛАВНАЯ', route: { page: 'home' }, key: 'home', href: '/' },
    { label: 'КАТАЛОГ', route: { page: 'catalog' }, key: 'catalog', href: '/catalog' },
    ...(showSaleNav
      ? [{ label: 'СКИДКИ', route: { page: 'catalog', sale: true } as AppRoute, key: 'sale', href: '/catalog?sale=true' }]
      : []),
    { label: 'КАК НАС НАЙТИ?', route: { page: 'find-us' }, key: 'find-us', href: '/find-us' },
    {
      label: validFittingCount > 0 ? `КОРЗИНА (${validFittingCount})` : 'КОРЗИНА',
      route: { page: 'cart' },
      key: 'cart',
      matchKeys: ['cart', 'fittings'],
      href: '/cart',
    },
    { label: 'О ПРОЕКТЕ', route: { page: 'about' }, key: 'about', href: '/about' },
    {
      label: isAdmin ? 'НАЛИЧИЕ (АДМИН)' : 'СОТРУДНИКАМ',
      route: { page: 'admin' },
      key: 'admin',
      href: '/admin',
    },
  ];

  const handleLinkClick = (route: AppRoute) => {
    setMobileOpen(false);
    onNavigate(route);
  };

  const handleHeaderSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!headerSearch.trim()) return;
    setMobileOpen(false);
    onNavigate({ page: 'catalog', search: headerSearch.trim() });
  };

  return (
    <header className="sticky top-0 z-40 bg-[#09090B]/95 backdrop-blur-md border-b border-zinc-800/80">
      {/* Top Announcement / Promo Bar */}
      {showSalePromo ? (
        <aside
          aria-label="Актуальная распродажа"
          className="bg-[#A3E635] text-[#09090B] px-2.5 sm:px-4 py-1.5 text-[11px] sm:text-xs font-semibold tracking-wide flex items-center justify-center gap-1.5 sm:gap-2 border-b border-lime-400/80 transition-all select-none shadow-sm overflow-hidden"
        >
          <span className="bg-[#09090B] text-[#A3E635] text-[9px] sm:text-[10px] font-mono uppercase px-1.5 sm:px-2 py-0.5 font-bold tracking-wider shrink-0">
            {saleSettings.badgeText || 'SALE'}
          </span>
          <span className="truncate min-w-0 sm:max-w-none text-center">
            {saleSettings.title || 'Распродажа архива'}
          </span>
          <button
            type="button"
            onClick={() => handleLinkClick({ page: 'catalog', sale: true })}
            className="hidden sm:inline-flex items-center gap-1 underline underline-offset-2 hover:opacity-85 font-bold ml-1 cursor-pointer shrink-0"
          >
            <span>Смотреть скидки →</span>
          </button>
        </aside>
      ) : promoSettings?.enabled && promoSettings.text && (
        <aside
          aria-label="Актуальный анонс или акция"
          className="bg-[#A3E635] text-[#09090B] px-2.5 sm:px-4 py-1.5 text-[11px] sm:text-xs font-semibold tracking-wide flex items-center justify-center gap-1.5 sm:gap-2 border-b border-lime-400/80 transition-all select-none shadow-sm overflow-hidden"
        >
          {promoSettings.badge && (
            <span className="bg-[#09090B] text-[#A3E635] text-[9px] sm:text-[10px] font-mono uppercase px-1.5 sm:px-2 py-0.5 font-bold tracking-wider shrink-0">
              {promoSettings.badge}
            </span>
          )}
          <span className="truncate min-w-0 sm:max-w-none text-center">
            {promoSettings.text}
          </span>
          {promoSettings.linkText && (
            <button
              type="button"
              onClick={() => handleLinkClick({ page: 'catalog' })}
              className="hidden sm:inline-flex items-center gap-1 underline underline-offset-2 hover:opacity-85 font-bold ml-1 cursor-pointer shrink-0"
            >
              <span>{promoSettings.linkText}</span>
            </button>
          )}
        </aside>
      )}

      <div className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-6">
        {/* Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleLinkClick({ page: 'home' });
          }}
          className="font-display text-base sm:text-2xl font-bold tracking-[0.05em] sm:tracking-[0.06em] uppercase text-white hover:text-[#A3E635] transition-colors whitespace-nowrap shrink-0"
        >
          {BRAND_INFO.name}
        </a>

        {/* Quick Search Bar */}
        <form
          onSubmit={handleHeaderSearchSubmit}
          className="hidden md:flex items-center flex-1 max-w-[200px] xl:max-w-[240px] relative"
        >
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 pointer-events-none" />
          <input
            type="text"
            value={headerSearch}
            onChange={(e) => setHeaderSearch(e.target.value)}
            placeholder="Поиск вещи или бренда..."
            className="w-full bg-[#111114] border border-zinc-800 text-xs text-white placeholder:text-zinc-500 pl-9 pr-3 py-2 rounded-none focus:outline-none focus:border-[#A3E635] transition-colors"
          />
        </form>

        {/* Text Navigation Links */}
        <nav
          aria-label="Основная навигация"
          className="hidden lg:flex items-center gap-3.5 xl:gap-5 text-xs xl:text-sm font-medium uppercase tracking-wide"
        >
          {navItems.map((item) => {
            const active = item.matchKeys ? item.matchKeys.includes(currentPage) : currentPage === item.key;
            return (
              <a
                key={item.key}
                href={item.href}
                onClick={(e) => {
                  e.preventDefault();
                  handleLinkClick(item.route);
                }}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  active
                    ? 'text-white border-[#A3E635]'
                    : 'text-zinc-400 border-transparent hover:text-white hover:border-zinc-600'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Primary CTA: Cart shortcut + Order via Nikita in Telegram */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <a
            href="/cart"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick({ page: 'cart' });
            }}
            aria-label={validFittingCount > 0 ? `Корзина (${validFittingCount})` : 'Корзина'}
            className={`lg:hidden relative inline-flex items-center justify-center w-9 h-9 border transition-colors shrink-0 ${
              currentPage === 'cart' || currentPage === 'fittings'
                ? 'border-[#A3E635] text-[#A3E635] bg-[#A3E635]/10'
                : validFittingCount > 0
                ? 'border-[#A3E635]/70 text-[#A3E635] bg-[#111114]'
                : 'border-zinc-800 text-zinc-300 hover:text-white'
            }`}
          >
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            {validFittingCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[17px] h-[17px] px-1 bg-[#A3E635] text-[#09090B] text-[10px] font-mono font-bold rounded-full flex items-center justify-center leading-none">
                {validFittingCount}
              </span>
            )}
          </a>

          <a
            href={headerOrderUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              copyTextQuietly(headerOrderMessage);
              trackAnalyticsEvent('order_click', inStockCartProducts.map((p) => p.id));
            }}
            className="neon-btn inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-1.5 sm:py-2 min-h-[36px] sm:min-h-[40px] bg-[#A3E635] text-[#09090B] text-[11px] sm:text-sm font-bold uppercase tracking-wider hover:bg-lime-300 transition-colors whitespace-nowrap cursor-pointer shadow-sm"
          >
            <MessageCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 fill-current" aria-hidden="true" />
            <span>
              {inStockCartProducts.length > 0
                ? `ЗАКАЗАТЬ (${inStockCartProducts.length})`
                : 'ЗАКАЗАТЬ'}
            </span>
          </a>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Закрыть меню' : 'Открыть меню'}
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 border border-zinc-800 text-zinc-200 hover:text-white transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-zinc-800 bg-[#0D0D10] px-4 py-4 space-y-4">
          <form onSubmit={handleHeaderSearchSubmit} className="relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-3 pointer-events-none" />
            <input
              type="text"
              value={headerSearch}
              onChange={(e) => setHeaderSearch(e.target.value)}
              placeholder="Быстрый поиск вещей..."
              className="w-full bg-[#18181B] border border-zinc-700 text-sm text-white placeholder:text-zinc-500 pl-9 pr-3 py-2.5 focus:outline-none focus:border-[#A3E635]"
            />
          </form>

          <nav aria-label="Мобильная навигация" className="flex flex-col gap-1">
            {navItems.map((item) => {
              const active = item.matchKeys ? item.matchKeys.includes(currentPage) : currentPage === item.key;
              return (
                <a
                  key={item.key}
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    handleLinkClick(item.route);
                  }}
                  className={`px-3 py-3 text-lg font-display font-bold uppercase tracking-wide border-b border-zinc-800/60 last:border-b-0 ${
                    active ? 'text-[#A3E635]' : 'text-zinc-200 hover:text-white'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );
};
