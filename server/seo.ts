import fs from 'node:fs';
import path from 'node:path';
import type { LocalCatalogState, LocalProduct } from './localStore';

const CATEGORY_LABELS: Record<string, string> = {
  jackets: 'Куртки и ветровки',
  shirts: 'Рубашки',
  tshirts: 'Майки и поло',
  hoodies: 'Верхняя одежда',
  pants: 'Джинсы и брюки',
  shoes: 'Кроссовки',
  accessories: 'Аксессуары',
  shorts: 'Шорты',
  ski: 'Горнолыжная одежда',
  sport_pants: 'Спортивные штаны',
};

export interface SeoCatalogProduct {
  id: string;
  title: string;
  description: string;
  price: number;
  category: string;
  sizes: string[];
  images: string[];
  inStock: boolean;
  status: 'draft' | 'published';
}

export function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeXml(str: string): string {
  return escapeHtml(str);
}

export function safeJsonLd(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

export function loadSeedProductsFromDisk(seedPaths: string[]): SeoCatalogProduct[] {
  for (const p of seedPaths) {
    try {
      if (fs.existsSync(p)) {
        const parsed = JSON.parse(fs.readFileSync(p, 'utf8')) as unknown;
        if (Array.isArray(parsed)) {
          return parsed as SeoCatalogProduct[];
        }
      }
    } catch {
      // ignore invalid path and continue fallback chain
    }
  }
  return [];
}

export function mergePublicInStockProducts(
  seedProducts: SeoCatalogProduct[],
  state: Pick<LocalCatalogState, 'deletedIds' | 'stockOverrides' | 'productOverrides'>,
  feedItems: Record<string, Omit<LocalProduct, 'id'>>
): Map<string, SeoCatalogProduct> {
  const deletedSet = new Set(state.deletedIds || []);
  const map = new Map<string, SeoCatalogProduct>();

  for (const [id, entry] of Object.entries(feedItems || {})) {
    if (deletedSet.has(id)) continue;
    const override = state.productOverrides?.[id];
    const merged: SeoCatalogProduct = {
      id,
      title: String(override?.title ?? entry.title ?? '').trim(),
      description: String(override?.description ?? entry.description ?? '').trim(),
      price: Number(override?.price ?? entry.price ?? 0) || 0,
      category: String(override?.category ?? entry.category ?? 'jackets'),
      sizes: Array.isArray(override?.sizes ?? entry.sizes) ? (override?.sizes ?? entry.sizes)! : ['ONE SIZE'],
      images: Array.isArray(override?.images ?? entry.images) ? (override?.images ?? entry.images)! : [],
      status: (override?.status ?? entry.status) === 'draft' ? 'draft' : 'published',
      inStock:
        state.stockOverrides?.[id] !== undefined
          ? Boolean(state.stockOverrides[id])
          : Boolean(entry.inStock),
    };
    if (merged.status === 'published' && merged.inStock) {
      map.set(id, merged);
    }
  }

  for (const p of seedProducts) {
    if (map.has(p.id) || deletedSet.has(p.id)) continue;
    const override = state.productOverrides?.[p.id];
    const status = (override?.status ?? p.status) === 'draft' ? 'draft' : 'published';
    const inStock =
      state.stockOverrides?.[p.id] !== undefined
        ? Boolean(state.stockOverrides[p.id])
        : Boolean(p.inStock);
    if (status !== 'published' || !inStock) continue;

    map.set(p.id, {
      id: p.id,
      title: String(override?.title ?? p.title ?? '').trim(),
      description: String(override?.description ?? p.description ?? '').trim(),
      price: Number(override?.price ?? p.price ?? 0) || 0,
      category: String(override?.category ?? p.category ?? 'jackets'),
      sizes: Array.isArray(override?.sizes ?? p.sizes) ? (override?.sizes ?? p.sizes)! : ['ONE SIZE'],
      images: Array.isArray(override?.images ?? p.images) ? (override?.images ?? p.images)! : [],
      status,
      inStock,
    });
  }

  return map;
}

export function buildSitemapXml(
  inStockProducts: Map<string, SeoCatalogProduct>,
  baseUrl = 'https://lavkazombie.by',
  lastmod = new Date().toISOString().slice(0, 10)
): string {
  const urls: Array<{ loc: string; changefreq: string; priority: string }> = [
    { loc: `${baseUrl}/`, changefreq: 'daily', priority: '1.0' },
    { loc: `${baseUrl}/catalog`, changefreq: 'daily', priority: '0.9' },
    { loc: `${baseUrl}/find-us`, changefreq: 'monthly', priority: '0.7' },
    { loc: `${baseUrl}/about`, changefreq: 'monthly', priority: '0.7' },
  ];

  for (const catKey of Object.keys(CATEGORY_LABELS)) {
    urls.push({
      loc: `${baseUrl}/catalog?category=${encodeURIComponent(catKey)}`,
      changefreq: 'daily',
      priority: '0.8',
    });
  }

  for (const product of inStockProducts.values()) {
    urls.push({
      loc: `${baseUrl}/product/${encodeURIComponent(product.id)}`,
      changefreq: 'weekly',
      priority: '0.7',
    });
  }

  const body = urls
    .map(
      (u) =>
        `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

export function injectSeoMetaIntoHtml(
  templateHtml: string,
  reqUrl: string,
  inStockProducts: Map<string, SeoCatalogProduct>,
  baseUrl = 'https://lavkazombie.by',
  heroBannerPath?: string
): string {
  let pathname = '/';
  let searchParams = new URLSearchParams();
  try {
    const parsed = new URL(reqUrl || '/', baseUrl);
    pathname = parsed.pathname;
    searchParams = parsed.searchParams;
  } catch {
    pathname = '/';
  }

  const trimmedHeroBanner = typeof heroBannerPath === 'string' ? heroBannerPath.trim() : '';
  const defaultOgImage =
    trimmedHeroBanner && (trimmedHeroBanner.startsWith('https://') || trimmedHeroBanner.startsWith('http://'))
      ? trimmedHeroBanner
      : trimmedHeroBanner.startsWith('/')
      ? `${baseUrl}${trimmedHeroBanner}`
      : `${baseUrl}/assets/images/hero_banner.jpg`;

  let title = 'Лавка Зомби — Селективный винтаж & архив в Минске';
  let description =
    'Селективный магазин винтажной одежды и стритвира в Минске. Еженедельные дропы, примерка в шоуруме на ул. Веры Хоружей 3 и доставка по РБ и РФ.';
  let canonical = `${baseUrl}/`;
  let ogImage = defaultOgImage;
  let robotsMeta = '';
  let extraJsonLd = '';

  const productMatch = pathname.match(/^\/product\/([^/]+)\/?$/);
  if (pathname.startsWith('/admin')) {
    title = 'Панель управления | Лавка Зомби';
    robotsMeta = '<meta name="robots" content="noindex, nofollow" />';
    canonical = `${baseUrl}/admin`;
  } else if (productMatch) {
    const productId = decodeURIComponent(productMatch[1]);
    const product = inStockProducts.get(productId);
    canonical = `${baseUrl}/product/${encodeURIComponent(productId)}`;
    if (product) {
      const catLabel = CATEGORY_LABELS[product.category] || 'Винтаж';
      const sizeStr = product.sizes.join(', ');
      title = `${product.title} — ${product.price} BYN | Лавка Зомби`;
      description = product.description
        ? `${product.description.slice(0, 145)} (${catLabel}, размер ${sizeStr}, ${product.price} BYN). Шоурум в Минске.`
        : `${product.title} — ${catLabel}, размер ${sizeStr}, цена ${product.price} BYN. В наличии в шоуруме Лавка Зомби в Минске.`;
      if (product.images[0] && product.images[0].startsWith('/')) {
        ogImage = `${baseUrl}${product.images[0]}`;
      }
      extraJsonLd = `<script type="application/ld+json">${safeJsonLd({
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.title,
        description: product.description || title,
        image: ogImage,
        sku: product.id,
        offers: {
          '@type': 'Offer',
          url: canonical,
          priceCurrency: 'BYN',
          price: String(product.price),
          availability: 'https://schema.org/InStock',
          itemCondition: 'https://schema.org/UsedCondition',
        },
      })}</script>`;
    } else {
      title = 'Вещь снята с витрины | Лавка Зомби';
      description = 'Позиция продана и снята с витрины шоурума Лавка Зомби в Минске.';
      robotsMeta = '<meta name="robots" content="noindex, follow" />';
    }
  } else if (pathname === '/catalog') {
    const cat = searchParams.get('category') || '';
    const catLabel = CATEGORY_LABELS[cat];
    if (catLabel) {
      title = `${catLabel} — винтаж в Минске | Лавка Зомби`;
      description = `Купить винтажные ${catLabel.toLowerCase()} в шоуруме Лавка Зомби (Минск, ул. Веры Хоружей 3). Актуальное наличие, замеры, доставка по РБ и РФ.`;
      canonical = `${baseUrl}/catalog?category=${encodeURIComponent(cat)}`;
    } else {
      title = 'Каталог винтажа в наличии | Лавка Зомби Минск';
      description =
        'Весь каталог винтажной и архивной одежды в наличии в Минске: куртки, худи, футболки, джинсы, кроссовки и аксессуары.';
      canonical = `${baseUrl}/catalog`;
    }
  } else if (pathname === '/find-us') {
    title = 'Как нас найти? | Лавка Зомби Минск';
    description =
      'Адрес шоурума Лавка Зомби: г. Минск, ул. Веры Хоружей 3, офис 308 (3й этаж), ст. метро Якуба Коласа, р-н Комаровского рынка. Яндекс и Google Карты.';
    canonical = `${baseUrl}/find-us`;
  } else if (pathname === '/about') {
    title = 'О проекте и доставка | Лавка Зомби Минск';
    description =
      'О проекте Лавка Зомби (Минск, ул. Веры Хоружей 3, оф. 308, 3й этаж), режим работы и отправка Белпочтой, Европочтой по РБ и СДЭКом в РФ.';
    canonical = `${baseUrl}/about`;
  } else if (pathname === '/cart' || pathname === '/fittings' || pathname === '/favorites') {
    title = 'Корзина | Лавка Зомби';
    description = 'Выбранные вещи для заказа и примерки в шоуруме Лавка Зомби в Минске.';
    canonical = `${baseUrl}/cart`;
  }

  let html = templateHtml;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${escapeHtml(description)}" />`
  );
  html = html.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${escapeHtml(title)}" />`
  );
  html = html.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${escapeHtml(description)}" />`
  );
  html = html.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${escapeHtml(canonical)}" />`
  );
  html = html.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${escapeHtml(canonical)}" />`
  );

  html = html.replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>\s*/gi, '');
  html = html.replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>\s*/gi, '');

  const headInjections = [
    `<meta property="og:image" content="${escapeHtml(ogImage)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />`,
    robotsMeta,
    extraJsonLd,
  ]
    .filter(Boolean)
    .join('\n    ');

  if (headInjections) {
    html = html.replace('</head>', `    ${headInjections}\n  </head>`);
  }
  return html;
}
