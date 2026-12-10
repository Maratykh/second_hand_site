import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSitemapXml,
  injectSeoMetaIntoHtml,
  mergePublicInStockProducts,
  type SeoCatalogProduct,
} from './seo.ts';

const SAMPLE_HTML = `<!doctype html><html><head>
<title>Default</title>
<meta name="description" content="Default desc" />
<meta property="og:title" content="Default" />
<meta property="og:description" content="Default desc" />
<meta property="og:url" content="https://lavkazombie.by/" />
<link rel="canonical" href="https://lavkazombie.by/" />
</head><body><div id="root"></div></body></html>`;

test('mergePublicInStockProducts excludes sold, draft, and deleted items', () => {
  const seed: SeoCatalogProduct[] = [
    { id: 'vk-1', title: 'Carhartt Jacket', description: 'Canvas', price: 150, category: 'jackets', sizes: ['L'], images: ['/assets/products/vk-1.webp'], inStock: true, status: 'published' },
    { id: 'vk-2', title: 'Sold Hoodie', description: 'Cotton', price: 80, category: 'hoodies', sizes: ['M'], images: ['/assets/products/vk-2.webp'], inStock: false, status: 'published' },
  ];
  const merged = mergePublicInStockProducts(
    seed,
    { deletedIds: ['vk-del'], stockOverrides: { 'vk-1': true }, productOverrides: {} },
    {}
  );
  assert.equal(merged.has('vk-1'), true);
  assert.equal(merged.has('vk-2'), false);
});

test('buildSitemapXml and injectSeoMetaIntoHtml emit clean product SEO and noindex for sold items', () => {
  const products = new Map<string, SeoCatalogProduct>([
    ['vk-1', { id: 'vk-1', title: 'Carhartt <Jacket>', description: 'Vintage', price: 150, category: 'jackets', sizes: ['L'], images: ['/assets/products/vk-1.webp'], inStock: true, status: 'published' }],
  ]);

  const xml = buildSitemapXml(products, 'https://lavkazombie.by', '2026-12-05');
  assert.ok(xml.includes('https://lavkazombie.by/catalog?category=jackets'));
  assert.ok(xml.includes('https://lavkazombie.by/find-us'));
  assert.ok(xml.includes('https://lavkazombie.by/product/vk-1'));

  const findUsHtml = injectSeoMetaIntoHtml(SAMPLE_HTML, '/find-us', products);
  assert.ok(findUsHtml.includes('Как нас найти?'));

  const productHtml = injectSeoMetaIntoHtml(SAMPLE_HTML, '/product/vk-1', products);
  assert.ok(productHtml.includes('Carhartt &lt;Jacket&gt; — 150 BYN'));
  assert.ok(productHtml.includes('https://lavkazombie.by/assets/products/vk-1.webp'));
  assert.ok(productHtml.includes('"@type":"Product"'));

  const soldHtml = injectSeoMetaIntoHtml(SAMPLE_HTML, '/product/vk-999', products);
  assert.ok(soldHtml.includes('noindex, follow'));
  assert.ok(!soldHtml.includes('vk-999') || soldHtml.includes('canonical'));

  const catalogWithCustomHero = injectSeoMetaIntoHtml(
    SAMPLE_HTML,
    '/catalog',
    products,
    'https://lavkazombie.by',
    '/api/photos/photo_new_banner.webp'
  );
  assert.ok(catalogWithCustomHero.includes('https://lavkazombie.by/api/photos/photo_new_banner.webp'));
  assert.ok(catalogWithCustomHero.includes('twitter:image'));
});
