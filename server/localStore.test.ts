import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createLocalStore, hasValidImageMagicBytes } from './localStore.ts';

function makeTempStorage() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'lavka-store-test-'));
}

// Valid 12+ byte fake WebP header: RIFF....WEBP....
const SAMPLE_WEBP_BYTES = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);
const SAMPLE_WEBP_DATA_URL = `data:image/webp;base64,${SAMPLE_WEBP_BYTES.toString('base64')}`;

test('hasValidImageMagicBytes accepts valid WebP/JPEG/PNG and rejects spoofed text', () => {
  assert.equal(hasValidImageMagicBytes(SAMPLE_WEBP_BYTES, 'image/webp'), true);
  assert.equal(hasValidImageMagicBytes(Buffer.from('<html>alert(1)</html>'), 'image/webp'), false);
  assert.equal(
    hasValidImageMagicBytes(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 1, 2, 3, 4, 5, 6, 7]), 'image/jpeg'),
    true
  );
  assert.equal(
    hasValidImageMagicBytes(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]), 'image/png'),
    true
  );
});

test('admin login locks out after 5 wrong attempts and changePassword revokes old session tokens', async () => {
  const dir = makeTempStorage();
  const prevPass = process.env.ADMIN_INIT_PASSWORD;
  process.env.ADMIN_INIT_PASSWORD = 'InitialPass_2026';

  try {
    const store = createLocalStore(dir);

    for (let i = 0; i < 4; i++) {
      const fail = store.verifyAdminLogin('1.2.3.4', 'nikita', 'wrong-pass', true);
      assert.equal(fail.ok, false);
      assert.equal(fail.locked, false);
    }

    const fifth = store.verifyAdminLogin('1.2.3.4', 'nikita', 'wrong-pass', true);
    assert.equal(fifth.ok, false);
    assert.equal(fifth.locked, true);

    const blockedEvenWithGoodPass = store.verifyAdminLogin('1.2.3.4', 'nikita', 'InitialPass_2026', true);
    assert.equal(blockedEvenWithGoodPass.ok, false);
    assert.equal(blockedEvenWithGoodPass.locked, true);

    const good = store.verifyAdminLogin('5.6.7.8', 'nikita', 'InitialPass_2026', true);
    assert.equal(good.ok, true);
    assert.equal(store.verifySessionToken(good.token).valid, true);

    const rotated = await store.changePassword('nikita', 'NewPass_9999');
    assert.equal(store.verifySessionToken(good.token).valid, false);
    assert.equal(store.verifySessionToken(rotated.token).valid, true);
  } finally {
    if (prevPass === undefined) delete process.env.ADMIN_INIT_PASSWORD;
    else process.env.ADMIN_INIT_PASSWORD = prevPass;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('saveProduct stores uploaded WebP on disk and purgeProducts deletes unused photo files', async () => {
  const dir = makeTempStorage();
  try {
    const store = createLocalStore(dir);
    const saved = await store.saveProduct({
      productId: 'prod_test_1',
      product: {
        title: 'Куртка Vintage Test',
        description: 'Описание',
        price: 120,
        currency: 'BYN',
        category: 'jackets',
        sizes: ['L'],
        images: [SAMPLE_WEBP_DATA_URL],
        era: '90s',
        condition: 'Отличное',
        status: 'published',
        inStock: true,
        featured: false,
      },
    });

    const imageUrl = saved.product.images[0];
    assert.match(imageUrl, /^\/api\/photo\?id=ph_/);
    const photoId = imageUrl.split('id=')[1];
    assert.ok(store.readUploadedPhoto(photoId));

    await store.purgeProducts(['prod_test_1']);
    assert.equal(store.readUploadedPhoto(photoId), null);
    assert.equal(store.getSnapshot().feedItems['prod_test_1'], undefined);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('recordView tracks cookie-free site and product views without storing personal data', async () => {
  const dir = makeTempStorage();
  try {
    const store = createLocalStore(dir);
    await store.recordView('home');
    await store.recordView('catalog', undefined, false);
    await store.recordView('product', 'vk-1675', false);
    await store.recordView('product', 'vk-1675');
    await store.recordView('invalid_page' as string);

    const analytics = store.getAnalytics();
    assert.equal(analytics.totalSiteViews, 2);
    assert.equal(analytics.totalProductViews, 2);
    assert.equal(analytics.pageViews.home, 1);
    assert.equal(analytics.pageViews.catalog || 0, 0);
    assert.equal(analytics.pageViews.product, 1);
    assert.equal(analytics.productViews['vk-1675'], 2);
    assert.equal(analytics.sectionViews.home, 1);
    assert.equal(analytics.sectionViews.catalog, 1);
    assert.equal(analytics.sectionViews.product, 2);
    const dayKeys = Object.keys(analytics.dailyProductViewMap);
    assert.equal(dayKeys.length, 1);
    assert.equal(analytics.dailyProductViewMap[dayKeys[0]]['vk-1675'], 2);

    await store.recordView('fittings', undefined, false);
    await store.recordAnalyticsEvent('cart_add', ['vk-1675']);
    await store.recordAnalyticsEvent('order_click', ['vk-1675', 'vk-100']);
    const afterEvents = store.getAnalytics();
    assert.equal(afterEvents.sectionViews.cart, 1);
    assert.equal(afterEvents.totalCartAdds, 1);
    assert.equal(afterEvents.totalOrderClicks, 1);
    assert.equal(afterEvents.productCartAdds['vk-1675'], 1);
    assert.equal(afterEvents.productOrderClicks['vk-1675'], 1);
    assert.equal(afterEvents.productOrderClicks['vk-100'], 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('saleSettings defaults to completely disabled and sanitizes tiers and item prices', async () => {
  const dir = makeTempStorage();
  try {
    const store = createLocalStore(dir);
    const initial = store.getSnapshot().state.saleSettings;
    assert.equal(initial.enabled, false);
    assert.equal(initial.showInCatalog, false);
    assert.equal(initial.showDiscountFilter, false);
    assert.equal(initial.showPriceChips, false);
    assert.equal(initial.showInPromoBar, false);
    assert.equal(initial.showNavLink, false);
    assert.deepEqual(initial.items, {});

    const updated = await store.updateSaleSettings({
      enabled: true,
      title: 'Последний день распродажи',
      showInCatalog: true,
      priceTiers: [40, 10, 5, -1, 10, 20],
      items: { 'vk-100': 20, 'bad id!': 5, 'vk-200': -10, 'vk-300': 15 },
    });
    assert.equal(updated.state.saleSettings.enabled, true);
    assert.equal(updated.state.saleSettings.showInCatalog, true);
    assert.deepEqual(updated.state.saleSettings.priceTiers, [5, 10, 20, 40]);
    assert.deepEqual(updated.state.saleSettings.items, { 'vk-100': 20, 'vk-300': 15 });

    const reset = await store.resetSaleSettings();
    assert.equal(reset.state.saleSettings.enabled, false);
    assert.deepEqual(reset.state.saleSettings.items, {});
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('setCatalogOrder and updateHeroSettings persist gallery photos and custom order', async () => {
  const dir = makeTempStorage();
  try {
    const store = createLocalStore(dir);
    await store.setCatalogOrder(['vk-2', 'vk-1', 'invalid-with-bad\nchars', 'vk-2']);
    assert.deepEqual(store.getSnapshot().state.customSortOrder, ['vk-2', 'vk-1']);

    await store.updateHeroSettings({
      storePhotos: ['/assets/images/store-1.webp', SAMPLE_WEBP_DATA_URL],
      findUsPhotos: [SAMPLE_WEBP_DATA_URL],
    });
    const hero = store.getSnapshot().state.heroSettings;
    assert.equal(hero.storePhotos?.length, 2);
    assert.equal(hero.storePhotos?.[0], '/assets/images/store-1.webp');
    assert.match(hero.storePhotos?.[1] || '', /^\/api\/photo\?id=ph_/);
    assert.equal(hero.findUsPhotos?.length, 1);
    assert.match(hero.findUsPhotos?.[0] || '', /^\/api\/photo\?id=ph_/);

    const findUsPhotoId = hero.findUsPhotos![0].split('id=')[1];
    assert.ok(store.readUploadedPhoto(findUsPhotoId));

    await store.updateHeroSettings({ findUsPhotos: [] });
    assert.equal(store.getSnapshot().state.heroSettings.findUsPhotos?.length, 0);
    assert.equal(store.readUploadedPhoto(findUsPhotoId), null);

    // Newly published products must be prepended to active customSortOrder so they appear first
    const savedNew = await store.saveProduct({
      productId: 'prod_brand_new_1',
      product: {
        title: 'Перчатки Nike',
        description: 'Новые',
        price: 45,
        currency: 'BYN',
        category: 'accessories',
        sizes: ['ONE SIZE'],
        images: [SAMPLE_WEBP_DATA_URL],
        era: 'Винтаж / Y2K',
        condition: 'Отличное',
        status: 'published',
        inStock: true,
        featured: false,
      },
    });
    assert.equal(savedNew.state.customSortOrder?.[0], 'prod_brand_new_1');
    assert.deepEqual(savedNew.state.customSortOrder?.slice(0, 3), ['prod_brand_new_1', 'vk-2', 'vk-1']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('runAiDropDescriptionsCleanupOnce clears AI descriptions on new items once while keeping future manual descriptions', async () => {
  const dir = makeTempStorage();
  try {
    fs.writeFileSync(
      path.join(dir, 'catalog_state.json'),
      JSON.stringify({ deletedIds: [], stockOverrides: {}, productOverrides: {}, soldTimestamps: {} }),
      'utf8'
    );
    fs.writeFileSync(
      path.join(dir, 'catalog_feed.json'),
      JSON.stringify({
        items: {
          prod_ai_1: {
            title: 'Олимпийка Kappa',
            description: 'Белая олимпийка с черными лампасами.',
            price: 90,
            currency: 'BYN',
            category: 'hoodies',
            sizes: ['M-L'],
            images: ['/api/photo?id=ph_1'],
            era: 'Винтаж / Y2K',
            condition: '9/10 — Отличное винтажное',
            status: 'published',
            inStock: true,
            featured: false,
          },
          'vk-99': {
            title: 'Футболка Vintage',
            description: 'Оригинальное описание ВК',
            price: 45,
            currency: 'BYN',
            category: 'tshirts',
            sizes: ['L'],
            images: ['/assets/products/vk-99.webp'],
            era: '90-е',
            condition: 'Отличное',
            status: 'published',
            inStock: true,
            featured: false,
          },
        },
        updatedAtMs: Date.now(),
      }),
      'utf8'
    );

    const store = createLocalStore(dir);
    const snap = store.getSnapshot();
    assert.equal(snap.state.aiDropDescCleanedV1, true);
    assert.equal(snap.feedItems['prod_ai_1'].description, '');
    assert.equal(snap.feedItems['prod_ai_1'].condition, '');
    assert.equal(snap.feedItems['vk-99'].description, 'Оригинальное описание ВК');

    // Manual description added AFTER one-time migration must be preserved
    const savedManual = await store.saveProduct({
      productId: 'prod_manual_2',
      product: {
        title: 'Куртка Manual',
        description: 'Ручная заметка от админа',
        price: 150,
        currency: 'BYN',
        category: 'jackets',
        sizes: ['L'],
        images: [SAMPLE_WEBP_DATA_URL],
        era: 'Винтаж / Y2K',
        condition: '',
        status: 'published',
        inStock: true,
        featured: false,
      },
    });
    assert.equal(savedManual.product.description, 'Ручная заметка от админа');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('runIntermediateSizesMigrationOnce normalizes adjacent pairs and keeps multi-size ranges intact', async () => {
  const dir = makeTempStorage();
  try {
    fs.writeFileSync(
      path.join(dir, 'catalog_state.json'),
      JSON.stringify({ deletedIds: [], stockOverrides: {}, productOverrides: {}, soldTimestamps: {}, aiDropDescCleanedV1: true }),
      'utf8'
    );
    fs.writeFileSync(
      path.join(dir, 'catalog_feed.json'),
      JSON.stringify({
        items: {
          prod_ml: {
            title: 'Олимпийка Kappa',
            description: '',
            price: 90,
            currency: 'BYN',
            category: 'hoodies',
            sizes: ['M', 'L'],
            images: ['/api/photo?id=ph_1'],
            era: 'Винтаж / Y2K',
            condition: '',
            status: 'published',
            inStock: true,
            featured: false,
          },
          prod_spaced: {
            title: 'Ветровка Nike',
            description: '',
            price: 110,
            currency: 'BYN',
            category: 'jackets',
            sizes: ['S - M'],
            images: ['/api/photo?id=ph_2'],
            era: 'Винтаж / Y2K',
            condition: '',
            status: 'published',
            inStock: true,
            featured: false,
          },
          prod_multi: {
            title: 'Майка Oakley',
            description: '',
            price: 45,
            currency: 'BYN',
            category: 'tshirts',
            sizes: ['M', 'L', 'XL'],
            images: ['/api/photo?id=ph_3'],
            era: 'Винтаж / Y2K',
            condition: '',
            status: 'published',
            inStock: true,
            featured: false,
          },
        },
        updatedAtMs: Date.now(),
      }),
      'utf8'
    );

    const store = createLocalStore(dir);
    const snap = store.getSnapshot();
    assert.equal(snap.state.intermediateSizesCleanedV1, true);
    assert.deepEqual(snap.feedItems['prod_ml'].sizes, ['M-L']);
    assert.deepEqual(snap.feedItems['prod_spaced'].sizes, ['S-M']);
    assert.deepEqual(snap.feedItems['prod_multi'].sizes, ['M', 'L', 'XL']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('runJeansWaistSizesMigrationOnce normalizes pants waist sizes cleanly while keeping vk-773 override', () => {
  const dir = makeTempStorage();
  try {
    fs.writeFileSync(
      path.join(dir, 'catalog_state.json'),
      JSON.stringify({
        deletedIds: [],
        stockOverrides: {},
        productOverrides: {},
        soldTimestamps: {},
        aiDropDescCleanedV1: true,
        intermediateSizesCleanedV1: true,
      }),
      'utf8'
    );
    fs.writeFileSync(
      path.join(dir, 'catalog_feed.json'),
      JSON.stringify({
        items: {
          prod_jeans_1: {
            title: 'Джинсы Levis',
            description: '',
            price: 75,
            currency: 'BYN',
            category: 'pants',
            sizes: ['W 34 (пояс)'],
            images: ['/api/photo?id=ph_j1'],
            era: 'Винтаж / Y2K',
            condition: '',
            status: 'published',
            inStock: true,
            featured: false,
          },
          prod_jeans_2: {
            title: 'Чиносы Dickies',
            description: '',
            price: 80,
            currency: 'BYN',
            category: 'pants',
            sizes: ['32'],
            images: ['/api/photo?id=ph_j2'],
            era: 'Винтаж / Y2K',
            condition: '',
            status: 'published',
            inStock: true,
            featured: false,
          },
          'vk-773': {
            title: 'Джинсы BeeGee',
            description: 'Pазмер: W28',
            price: 65,
            currency: 'BYN',
            category: 'pants',
            sizes: ['M'],
            images: ['/assets/products/vk-773.webp'],
            era: 'Винтаж / Y2K',
            condition: '',
            status: 'published',
            inStock: true,
            featured: false,
          },
        },
        updatedAtMs: Date.now(),
      }),
      'utf8'
    );

    const store = createLocalStore(dir);
    const snap = store.getSnapshot();
    assert.equal(snap.state.jeansWaistSizesCleanedV1, true);
    assert.deepEqual(snap.feedItems['prod_jeans_1'].sizes, ['W34']);
    assert.deepEqual(snap.feedItems['prod_jeans_2'].sizes, ['W32']);
    assert.deepEqual(snap.feedItems['vk-773'].sizes, ['M']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
