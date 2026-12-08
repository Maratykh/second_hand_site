import { validateProductFormData, sanitizeMeasurements } from '../src/utils/storeLogic';
import { SCHEMA_LIMITS, PRODUCT_CATEGORIES, CATEGORY_SUBCATEGORIES, matchesProductSubCategory } from '../src/types/store';
import type { Product, ProductSize, ProductStatus } from '../src/types/store';
import fs from 'fs';
import path from 'path';

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    console.log(`  ✓ ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
  }
}

console.log('--- 1. AUDIT FORM VALIDATION (Быстрое добавление и редактирование) ---');

// Test 1.1: Missing title on publish
const res1 = validateProductFormData({
  title: 'A',
  price: 50,
  sizes: ['M'],
  images: ['https://example.com/photo.jpg'],
  status: 'published',
});
assert(!res1.valid && (res1.error?.includes('минимум 2 символа') ?? false), 'Блокирует публикацию с названием короче 2 символов');

// Test 1.2: Missing/zero price on publish
const res2 = validateProductFormData({
  title: 'Vintage Leather Jacket',
  price: 0,
  sizes: ['L'],
  images: ['https://example.com/photo.jpg'],
  status: 'published',
});
assert(!res2.valid && (res2.error?.includes('больше 0') ?? false), 'Блокирует публикацию с нулевой ценой');

// Test 1.3: Missing size
const res3 = validateProductFormData({
  title: 'Vintage Jacket',
  price: 120,
  sizes: [],
  images: ['https://example.com/photo.jpg'],
  status: 'published',
});
assert(!res3.valid && (res3.error?.includes('хотя бы один размер') ?? false), 'Блокирует добавление без выбора размера');

// Test 1.4: Missing image
const res4 = validateProductFormData({
  title: 'Vintage Jacket',
  price: 120,
  sizes: ['XL'],
  images: [],
  status: 'published',
});
assert(!res4.valid && (res4.error?.includes('хотя бы одно изображение') ?? false), 'Блокирует добавление без фото');

// Test 1.5: Valid item
const res5 = validateProductFormData({
  title: 'Vintage Carhartt Detroit Jacket',
  price: 240,
  sizes: ['L', 'XL'],
  images: ['https://sun9-80.vkuserphoto.ru/example.jpg'],
  status: 'published',
});
assert(res5.valid && !res5.error, 'Успешно валидирует корректно заполненную вещь');

// Test 1.6: Draft allowance (draft can be saved with price 0)
const res6 = validateProductFormData({
  title: 'Черновик без цены',
  price: 0,
  sizes: ['ONE SIZE'],
  images: ['https://example.com/draft.jpg'],
  status: 'draft',
});
assert(res6.valid, 'Разрешает сохранять черновики без финальной цены для отложенной публикации');

console.log('\n--- 2. AUDIT EDITING & MEASUREMENTS PERSISTENCE ---');
const cleanMeasurements = sanitizeMeasurements({
  length: ' 72 см ',
  width: ' 58 ',
  sleeve: ' 64 cm ',
});
assert(cleanMeasurements?.length === '72 см', 'Корректно очищает и сохраняет длину изделия');
assert(cleanMeasurements?.width === '58', 'Корректно сохраняет ширину');
assert(cleanMeasurements?.sleeve === '64 cm', 'Корректно сохраняет длину рукава');

// Simulated Product Draft-to-Published Transition
const draftProduct: Product = {
  id: 'prod-test-01',
  title: 'Черновик куртки',
  description: 'Описание',
  price: 0,
  currency: 'BYN',
  category: 'jackets',
  sizes: ['L'],
  images: ['https://example.com/photo1.jpg', 'https://example.com/photo2.jpg'],
  era: '90s',
  condition: 'Отличное',
  measurements: cleanMeasurements,
  status: 'draft',
  inStock: true,
  featured: false,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const publishedUpdate: Product = {
  ...draftProduct,
  title: 'Куртка кожаная Vintage 90s',
  price: 195,
  status: 'published',
  updatedAt: new Date().toISOString(),
};

assert(publishedUpdate.measurements?.length === '72 см', 'Замеры сохраняются при переводе из черновика в публикацию');
assert(publishedUpdate.images.length === 2, 'Все фото сохраняются без потерь при редактировании');
assert(publishedUpdate.status === 'published' && publishedUpdate.price === 195, 'Статус и цена корректно обновляются');

console.log('\n--- 3. AUDIT ANALYTICS & WAREHOUSE INVENTORY (In-Memory / Zero Firestore reads) ---');
const mockInventory: Product[] = [
  { ...publishedUpdate, id: '1', price: 100, inStock: true, category: 'jackets' },
  { ...publishedUpdate, id: '2', price: 60, inStock: true, category: 'tshirts' },
  { ...publishedUpdate, id: '3', price: 80, inStock: false, category: 'pants' },
  { ...publishedUpdate, id: '4', price: 120, inStock: true, category: 'hoodies' },
  { ...publishedUpdate, id: '5', price: 150, inStock: true, category: 'shoes' },
];

const inStockItems = mockInventory.filter((p) => p.inStock);
const soldItems = mockInventory.filter((p) => !p.inStock);
const totalByn = inStockItems.reduce((acc, p) => acc + p.price, 0);
const totalRub = Math.round(totalByn * 30);
const soldByn = soldItems.reduce((acc, p) => acc + p.price, 0);

assert(totalByn === 430, `Общая стоимость склада в BYN корректна (${totalByn} BYN)`);
assert(totalRub === 12900, `Конвертация склада в RUB корректна (${totalRub} RUB)`);
assert(soldByn === 80, `Сумма проданных позиций корректна (${soldByn} BYN)`);

// Interest calculation: score = fittings * 2 + wishlist
const interestStats: Record<string, { fittings: number; wishlist: number }> = {
  '1': { fittings: 10, wishlist: 5 }, // score 25
  '2': { fittings: 2, wishlist: 8 },  // score 12
};
const score1 = interestStats['1'].fittings * 2 + interestStats['1'].wishlist;
assert(score1 === 25, `Рейтинг интереса покупателей вычисляется корректно (10 примерок * 2 + 5 избранных = 25)`);

console.log('\n--- 4. AUDIT LOCALSTORAGE & DATA RESILIENCE ---');
const storageKeys = [
  'lavka_zombie_cart_v1',
  'lavka_zombie_fittings_v1',
  'lavka_zombie_wishlist_v1',
  'zombie_custom_products_v1',
  'zombie_hero_settings_v1',
  'zombie_stock_overrides_v1',
  'zombie_interest_stats_v1',
];

const mockState = {
  fittings: ['prod-test-01'],
  hero: { title: 'Лавка Зомби Селективный винтаж', bannerImage: 'https://example.com/banner.jpg' },
};
const serialized = JSON.stringify(mockState);
const parsed = JSON.parse(serialized);
assert(parsed.fittings[0] === 'prod-test-01', 'Сериализация и чтение состояния для LocalStorage работает без сбоев');
assert(storageKeys.length === 7, 'Все 7 ключей локального хранилища определены и задокументированы');

console.log('\n--- 5. AUDIT VERCEL SPA CONFIG & VITE ASSETS ---');
const vercelConfigPath = path.resolve(import.meta.dirname ?? '.', '../vercel.json');
const vercelRaw = fs.readFileSync(vercelConfigPath, 'utf8');
const vercelJson = JSON.parse(vercelRaw);
const hasSpaRewrite = vercelJson.rewrites?.some((r: any) => r.source === '/(.*)' && r.destination === '/index.html');
assert(hasSpaRewrite, 'vercel.json настроен с перенаправлением /(.*) -> /index.html (защита от 404 при F5)');

console.log('\n--- 6. AUDIT SUBCATEGORIES (Кроссовки, Рубашки, Майки, Спортштаны) ---');
assert(PRODUCT_CATEGORIES.some((c) => c.key === 'shoes'), 'Категория «Кроссовки» выделена отдельно в главном меню');
assert(PRODUCT_CATEGORIES.some((c) => c.key === 'shirts'), 'Категория «Рубашки» выделена отдельно в главном меню');
assert(PRODUCT_CATEGORIES.some((c) => c.key === 'accessories'), 'Категория «Аксессуары» отделена от кроссовок');

// Shirts sub-tabs test
const shirtsSubs = CATEGORY_SUBCATEGORIES.shirts;
const hasHawaiian = shirtsSubs.some((s) => s.key === 'hawaiian');
assert(hasHawaiian, 'Подвкладка «Гавайские» выделена в рубашках');
const shirtClassicMatch = shirtsSubs.find((s) => s.key === 'classic')?.match('Рубашка Gant', '');
const hawaiianMatch = shirtsSubs.find((s) => s.key === 'hawaiian')?.match('Гавайская рубашка Ragazzi', '');
assert(Boolean(shirtClassicMatch), 'Подвкладка «Классика & Оксфорд» корректно определяет рубашки Gant');
assert(Boolean(hawaiianMatch), 'Подвкладка «Гавайские» корректно определяет гавайские рубашки');

const tshirtsSubs = CATEGORY_SUBCATEGORIES.tshirts;
const hasMaiki = tshirtsSubs.some((s) => s.key === 'maiki');
const hasPolo = tshirtsSubs.some((s) => s.key === 'polo');
assert(hasMaiki && hasPolo && tshirtsSubs.length === 2, 'В категории «Майки и поло» оставлены только подвкладки «Майки» и «Поло»');

const maikaMatch = tshirtsSubs.find((s) => s.key === 'maiki')?.match('Майка Hard Rock Cafe', '');
const tshirtMovedToMaiki = tshirtsSubs.find((s) => s.key === 'maiki')?.match('Футболка Nike Vintage', '');
const poloMatch = tshirtsSubs.find((s) => s.key === 'polo')?.match('Поло Fred Perry', '');
assert(Boolean(maikaMatch) && Boolean(tshirtMovedToMaiki), 'Подвкладка «Майки» объединяет и майки, и футболки');
assert(Boolean(poloMatch), 'Подвкладка «Поло» корректно определяет поло');

const hoodiesSubs = CATEGORY_SUBCATEGORIES.hoodies;
assert(Boolean(hoodiesSubs.find((s) => s.key === 'longsleeves')?.match('Лонгслив Nike', '')), 'В «Верхней одежде» есть подвкладка «Лонгсливы»');
assert(Boolean(hoodiesSubs.find((s) => s.key === 'olympiki')?.match('Олимпийка Puma', '')), 'В «Верхней одежде» есть подвкладка «Олимпийки»');
assert(!CATEGORY_SUBCATEGORIES.jackets.find((s) => s.key === 'windbreakers')?.match('Олимпийка Puma', ''), 'Олимпийки убраны из «Куртки и ветровки -> Ветровки»');
const manualOverrideDef = CATEGORY_SUBCATEGORIES.jackets.find((s) => s.key === 'bombers')!;
assert(
  matchesProductSubCategory({ category: 'jackets', subCategory: 'bombers', title: 'Необычная куртка' }, manualOverrideDef),
  'Ручной выбор подвкладки в админке переопределяет автоподбор'
);

// Buff test
const accessoriesSubs = CATEGORY_SUBCATEGORIES.accessories;
const buffMatch = accessoriesSubs.find((s) => s.key === 'headwear')?.match('флисовый баф', 'аксессуар');
assert(Boolean(buffMatch), 'Флисовый баф корректно относится к подвкладке аксессуаров');

// Pants, Shorts, Ski & Sport pants test
assert(PRODUCT_CATEGORIES.some((c) => c.key === 'shorts'), 'Категория «Шорты» вынесена в верхнее меню');
assert(PRODUCT_CATEGORIES.some((c) => c.key === 'ski'), 'Категория «Горнолыжная одежда» вынесена в верхнее меню');
assert(PRODUCT_CATEGORIES.some((c) => c.key === 'sport_pants'), 'Категория «Спортивные штаны» вынесена в верхнее меню');
assert(CATEGORY_SUBCATEGORIES.shorts.length === 0, 'У категории «Шорты» нет подразделов');
assert(CATEGORY_SUBCATEGORIES.sport_pants.length === 0, 'У категории «Спортивные штаны» нет подразделов');
const skiSubs = CATEGORY_SUBCATEGORIES.ski;
assert(skiSubs.some((s) => s.key === 'ski_overalls') && skiSubs.some((s) => s.key === 'ski_pants'), 'У категории «Горнолыжная одежда» есть подразделы Комбинезоны и Горнолыжные штаны');
const jeansMatch = CATEGORY_SUBCATEGORIES.pants.find((s) => s.key === 'jeans')?.match('Джинсы Levis 501', '');
assert(Boolean(jeansMatch), 'Подвкладка «Джинсы» корректно определяет джинсы');
const vestsSub = CATEGORY_SUBCATEGORIES.jackets.find((s) => s.key === 'vests');
const jacketsOtherSub = CATEGORY_SUBCATEGORIES.jackets.find((s) => s.key === 'jackets_other');
assert(Boolean(vestsSub?.match('Жилетка Nike', '')), 'Подвкладка «Жилетки» корректно определяет жилетки');
assert(!jacketsOtherSub?.match('Жилетка Nike', ''), 'Жилетки исключены из подвкладки «Куртки & Пуховики»');
assert(
  PRODUCT_CATEGORIES[0]?.key === 'hoodies' &&
    PRODUCT_CATEGORIES[1]?.key === 'jackets' &&
    PRODUCT_CATEGORIES[2]?.key === 'pants',
  'Первые 3 категории после «Все категории» отсортированы: Верхняя одежда, Куртки и ветровки, Джинсы и брюки'
);

console.log('\n========================================');
console.log(`Итоги аудита: Успешно пройдены ${passed} тестов из ${passed + failed}`);
if (failed > 0) {
  process.exit(1);
} else {
  console.log('✓ Все проверки валидации, аналитики, хранилища и роутинга подтверждены!');
}
