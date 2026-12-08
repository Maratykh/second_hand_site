import React, { useCallback, useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header, type AppRoute } from './components/Header';
import { StoreProvider, useStore } from './context/StoreContext';
import { AboutPage } from './pages/AboutPage';
import { AdminPage } from './pages/AdminPage';
import { CatalogPage } from './pages/CatalogPage';
import { FindUsPage } from './pages/FindUsPage';
import { FittingsPage } from './pages/FittingsPage';
import { HomePage } from './pages/HomePage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { ZombieBackgroundMascots } from './components/ZombieBackgroundMascots';

function parseUrlStringToRoute(rawUrl: string): AppRoute {
  const cleaned = rawUrl.replace(/^#/, '');
  const [pathPart, queryPart = ''] = cleaned.split('?');
  const segments = pathPart.split('/').filter(Boolean);

  if (segments.length === 0) return { page: 'home' };
  const [first, second] = segments;

  if (first === 'catalog') {
    const params = new URLSearchParams(queryPart);
    const inStockParam = params.get('inStock');
    return {
      page: 'catalog',
      category: params.get('category') || undefined,
      search: params.get('search') || undefined,
      inStock: inStockParam !== null ? inStockParam === 'true' : undefined,
    };
  }
  if (first === 'product' && second) {
    return { page: 'product', productId: decodeURIComponent(second) };
  }
  if (first === 'find-us') return { page: 'find-us' };
  if (first === 'cart' || first === 'fittings' || first === 'favorites') {
    return { page: 'cart' };
  }
  if (first === 'about') return { page: 'about' };
  if (first === 'admin') {
    const params = new URLSearchParams(queryPart);
    return { page: 'admin', editProductId: params.get('edit') || undefined };
  }
  return { page: 'home' };
}

function parseLocationToRoute(): AppRoute {
  if (window.location.hash && window.location.hash.startsWith('#/')) {
    return parseUrlStringToRoute(window.location.hash.slice(1));
  }
  return parseUrlStringToRoute(`${window.location.pathname}${window.location.search}`);
}

function routeToPath(route: AppRoute): string {
  switch (route.page) {
    case 'home':
      return '/';
    case 'catalog': {
      const params = new URLSearchParams();
      if (route.category) params.set('category', route.category);
      if (route.search) params.set('search', route.search);
      if (route.inStock !== undefined) params.set('inStock', String(route.inStock));
      const qs = params.toString();
      return qs ? `/catalog?${qs}` : '/catalog';
    }
    case 'product':
      return `/product/${encodeURIComponent(route.productId)}`;
    case 'find-us':
      return '/find-us';
    case 'fittings':
    case 'cart':
    case 'checkout':
      return '/cart';
    case 'about':
      return '/about';
    case 'admin': {
      if (route.editProductId) {
        return `/admin?edit=${encodeURIComponent(route.editProductId)}`;
      }
      return '/admin';
    }
    default:
      return '/';
  }
}

const CATALOG_RETURN_STORAGE_KEY = 'lavka_catalog_return_v1';

const AppShell: React.FC = () => {
  const [route, setRoute] = useState<AppRoute>(() => parseLocationToRoute());
  const { toastMessage, trackPageView } = useStore();
  const prevRouteRef = React.useRef<AppRoute>(route);

  useEffect(() => {
    // Upgrade legacy #/... links to clean URLs automatically
    if (window.location.hash && window.location.hash.startsWith('#/')) {
      const cleanPath = routeToPath(parseLocationToRoute());
      window.history.replaceState(null, '', cleanPath);
    }

    const onRouteChange = () => {
      setRoute(parseLocationToRoute());
    };
    window.addEventListener('popstate', onRouteChange);
    window.addEventListener('hashchange', onRouteChange);
    return () => {
      window.removeEventListener('popstate', onRouteChange);
      window.removeEventListener('hashchange', onRouteChange);
    };
  }, []);

  useEffect(() => {
    const prev = prevRouteRef.current;
    prevRouteRef.current = route;

    if (route.page === 'home') {
      document.title = 'Лавка Зомби — Селективный винтаж & архив в Минске';
    } else if (route.page === 'catalog') {
      document.title = 'Каталог винтажа | Лавка Зомби Минск';
    } else if (route.page === 'find-us') {
      document.title = 'Как нас найти? | Лавка Зомби Минск';
    } else if (route.page === 'about') {
      document.title = 'О проекте и доставка | Лавка Зомби Минск';
    } else if (route.page === 'cart' || route.page === 'fittings') {
      document.title = 'Корзина | Лавка Зомби';
    } else if (route.page === 'admin') {
      document.title = 'Панель управления | Лавка Зомби';
    }

    if (route.page !== 'admin' && route.page !== 'checkout') {
      trackPageView(route.page, route.page === 'product' ? route.productId : undefined);
    }

    // Preserve catalog scroll when returning from a product page
    if (route.page === 'catalog' && prev.page === 'product') {
      return;
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [route, trackPageView]);

  const navigate = useCallback(
    (next: AppRoute) => {
      const targetPath = routeToPath(next);

      if (route.page === 'catalog' && next.page === 'product') {
        try {
          window.sessionStorage.setItem(
            CATALOG_RETURN_STORAGE_KEY,
            JSON.stringify({
              hash: `${window.location.pathname}${window.location.search}` || '/catalog',
              scrollY: window.scrollY,
            })
          );
        } catch {}
      } else if (next.page === 'product' || (next.page === 'catalog' && route.page !== 'product')) {
        try {
          window.sessionStorage.removeItem(CATALOG_RETURN_STORAGE_KEY);
        } catch {}
      }

      if (route.page === 'product' && next.page === 'catalog' && !next.category && !next.search && next.inStock === undefined) {
        try {
          const raw = window.sessionStorage.getItem(CATALOG_RETURN_STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as { hash?: string };
            if (parsed.hash && parsed.hash.startsWith('/catalog')) {
              window.history.pushState(null, '', parsed.hash);
              setRoute(parseUrlStringToRoute(parsed.hash));
              return;
            }
          }
        } catch {}
      }

      const currentFullPath = `${window.location.pathname}${window.location.search}`;
      if (currentFullPath !== targetPath || window.location.hash) {
        window.history.pushState(null, '', targetPath);
        setRoute(next);
      } else {
        setRoute(next);
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      }
    },
    [route.page]
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#09090B] text-[#F4F4F5] relative overflow-x-hidden">
      <ZombieBackgroundMascots />
      <Header currentPage={route.page} onNavigate={navigate} />

      <main className="flex-1 relative z-10">
        {route.page === 'home' && <HomePage onNavigate={navigate} />}
        {route.page === 'catalog' && (
          <CatalogPage
            key={`${route.category || 'all'}-${route.search || ''}-${route.inStock}`}
            initialCategory={route.category}
            initialSearch={route.search}
            initialInStock={route.inStock}
            onNavigate={navigate}
          />
        )}
        {route.page === 'product' && (
          <ProductDetailPage productId={route.productId} onNavigate={navigate} />
        )}
        {route.page === 'find-us' && <FindUsPage />}
        {(route.page === 'cart' || route.page === 'fittings') && (
          <FittingsPage onNavigate={navigate} />
        )}
        {route.page === 'about' && <AboutPage />}
        {route.page === 'admin' && (
          <AdminPage
            editProductId={route.editProductId}
            onNavigate={navigate}
          />
        )}
      </main>

      <div className={route.page === 'product' ? 'pb-20 lg:pb-0' : ''}>
        <Footer onNavigate={navigate} />
      </div>

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed right-4 left-4 sm:left-auto sm:right-5 z-50 sm:max-w-sm bg-[#18181B] border border-[#A3E635] text-zinc-100 px-4 py-3 text-xs font-medium shadow-xl ${
            route.page === 'catalog' || route.page === 'product' ? 'bottom-20 sm:bottom-20' : 'bottom-5'
          }`}
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <AppShell />
      </StoreProvider>
    </ErrorBoundary>
  );
}
