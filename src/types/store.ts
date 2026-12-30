export type ProductCategory =
  | 'jackets'
  | 'shirts'
  | 'tshirts'
  | 'hoodies'
  | 'pants'
  | 'shoes'
  | 'accessories'
  | 'shorts'
  | 'ski'
  | 'sport_pants';

export type ClothingSize =
  | 'XS'
  | 'XS-S'
  | 'S'
  | 'S-M'
  | 'M'
  | 'M-L'
  | 'L'
  | 'L-XL'
  | 'XL'
  | 'XL-XXL'
  | 'XXL'
  | 'ONE SIZE';
export type ShoeSize = '36' | '37' | '38' | '39' | '40' | '41' | '42' | '43' | '44' | '45' | '46' | '47' | '48' | '49';
export type ProductSize = ClothingSize | ShoeSize | string;

export type ProductStatus = 'draft' | 'published';

export type CurrencyCode = 'BYN' | 'RUB';

export type DeliveryMethod = 'post' | 'europost' | 'cdek';

export type OrderStatus = 'new' | 'confirmed' | 'shipped' | 'completed' | 'cancelled';

export interface ProductMeasurements {
  length?: string;
  width?: string;
  sleeve?: string;
}

export interface Product {
  id: string;
  title: string;
  description: string;
  price: number;
  originalPrice?: number;
  saleBadge?: string;
  currency: 'BYN';
  category: ProductCategory;
  subCategory?: string;
  sizes: ProductSize[];
  images: string[];
  era: string;
  condition: string;
  measurements?: ProductMeasurements;
  status: ProductStatus;
  inStock: boolean;
  featured: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartItem {
  productId: string;
  title: string;
  price: number;
  size: ProductSize;
  quantity: number;
  image: string;
  category: ProductCategory;
}

export interface OrderItem {
  productId: string;
  title: string;
  price: number;
  size: ProductSize;
  quantity: number;
  image: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  deliveryAddress: string;
  deliveryMethod: DeliveryMethod;
  comment: string;
  items: OrderItem[];
  totalAmount: number;
  currency: 'BYN';
  status: OrderStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CheckoutFormInput {
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  deliveryAddress: string;
  deliveryMethod: DeliveryMethod;
  comment: string;
}

export interface PromoBannerSettings {
  enabled: boolean;
  text: string;
  badge?: string;
  linkText?: string;
  linkUrl?: string;
}

export const DEFAULT_PROMO_SETTINGS: PromoBannerSettings = {
  enabled: true,
  badge: '🔥 СВЕЖИЙ ДРОП',
  text: 'Большой завоз архивных курток и свитшотов! Ждём на примерку на ул. Веры Хоружей 3',
  linkText: 'Смотреть каталог →',
  linkUrl: '#/catalog',
};

export interface SaleSettings {
  enabled: boolean;
  title: string;
  badgeText: string;
  showInCatalog: boolean;
  showDiscountFilter: boolean;
  showPriceChips: boolean;
  showInPromoBar: boolean;
  showNavLink: boolean;
  endsAt?: string;
  priceTiers: number[];
  items: Record<string, number>;
}

export const DEFAULT_SALE_SETTINGS: SaleSettings = {
  enabled: false,
  title: 'Распродажа архива',
  badgeText: 'SALE',
  showInCatalog: false,
  showDiscountFilter: false,
  showPriceChips: false,
  showInPromoBar: false,
  showNavLink: false,
  endsAt: '',
  priceTiers: [5, 10, 15, 20, 25, 30, 40],
  items: {},
};

export function isSaleExpired(sale?: SaleSettings | null, nowMs = Date.now()): boolean {
  if (!sale?.endsAt) return false;
  const endMs = Date.parse(sale.endsAt);
  return Number.isFinite(endMs) && endMs <= nowMs;
}

export function isSaleActive(sale?: SaleSettings | null, nowMs = Date.now()): boolean {
  if (!sale?.enabled) return false;
  return !isSaleExpired(sale, nowMs);
}

export function formatSaleBadge(basePrice: number, salePrice: number, customBadge?: string): string {
  const custom = String(customBadge || '').trim();
  if (custom && custom.toUpperCase() !== 'SALE') return custom;
  if (basePrice > 0 && salePrice < basePrice) {
    const pct = Math.round((1 - salePrice / basePrice) * 100);
    if (pct >= 5) return `-${pct}%`;
  }
  return custom || 'SALE';
}

export const BRAND_INFO = {
  name: 'Лавка Зомби',
  latinName: 'Lavka Zombie',
  tagline: 'Селективный архив винтажной одежды и стритвира в Минске. Еженедельные дропы.',
  address: 'г. Минск, ул. Веры Хоружей 3, офис 308 (3й этаж)',
  hoursWeekdays: 'Пн–Пт: 11:00 – 20:00',
  hoursWeekend: 'Сб–Вс: 11:00 – 19:00',
  deliverySummary: 'Отправка Белпочтой и Европочтой по РБ и СДЭКом в РФ',
  mapCoords: {
    lat: 53.917124,
    lon: 27.579249,
  },
  yandexMapsUrl: 'https://yandex.by/maps/?pt=27.579249,53.917124&z=17&l=map&text=%D0%9C%D0%B8%D0%BD%D1%81%D0%BA%2C%20%D1%83%D0%BB.%20%D0%92%D0%B5%D1%80%D1%8B%20%D0%A5%D0%BE%D1%80%D1%83%D0%B6%D0%B5%D0%B9%203',
  googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=53.917124,27.579249',
  supportHandle: '@NikitaZombie',
  supportUrl: 'https://t.me/NikitaZombie',
  vkOwnerId: '-139575762',
  reviewsUrl: 'https://vk.com/photo-139575762_456239018',
  socials: {
    telegram: 'https://t.me/lavkazombie',
    vk: 'https://vk.com/public139575762',
    instagram: 'https://www.instagram.com/lavkazombie/',
    tiktok: '@lavkazombie',
    tiktokUrl: 'https://www.tiktok.com/@lavkazombie',
  },
  legal: {
    owner: 'ИП Горбунов Никита',
    unp: '391881806',
    registryInfo: 'Свидетельство о гос. регистрации от 12.02.2020 (ИМНС по Советскому р-ну г. Минска)',
  },
} as const;

export const ADMIN_EMAIL = 'gotdehgot@gmail.com';

export const DEFAULT_STORE_PHOTOS: string[] = [
  '/assets/images/store-1.webp?v=2',
  '/assets/images/store-2.webp?v=2',
  '/assets/images/store-3.webp?v=2',
  '/assets/images/store-4.webp?v=2',
  '/assets/images/store-5.webp?v=2',
  '/assets/images/store-6.webp?v=2',
  '/assets/images/store-7.webp?v=2',
  '/assets/images/store-8.webp?v=2',
  '/assets/images/store-9.webp?v=2',
  '/assets/images/store-10.webp?v=2',
  '/assets/images/store-11.webp?v=2',
  '/assets/images/store-12.webp?v=2',
  '/assets/images/store-13.webp?v=2',
  '/assets/images/store-14.webp?v=2',
  '/assets/images/store-15.webp?v=2',
];

export const PRODUCT_CATEGORIES: { key: ProductCategory; label: string }[] = [
  { key: 'hoodies', label: 'Верхняя одежда' },
  { key: 'jackets', label: 'Куртки и ветровки' },
  { key: 'pants', label: 'Джинсы и брюки' },
  { key: 'shirts', label: 'Рубашки' },
  { key: 'tshirts', label: 'Майки и поло' },
  { key: 'shoes', label: 'Кроссовки' },
  { key: 'accessories', label: 'Аксессуары' },
  { key: 'shorts', label: 'Шорты' },
  { key: 'ski', label: 'Горнолыжная одежда' },
  { key: 'sport_pants', label: 'Спортивные штаны' },
];

export const CATEGORY_LABELS: Record<ProductCategory, string> = {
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

export interface SubCategoryDef {
  key: string;
  label: string;
  match: (title: string, description: string) => boolean;
}

export const CATEGORY_SUBCATEGORIES: Record<ProductCategory, SubCategoryDef[]> = {
  shirts: [
    {
      key: 'classic',
      label: 'Классика & Оксфорд',
      match: (t) =>
        /gant|ralph|tommy|burberry|lacoste|barbour|paul smith|boss|dressman|tailor|fuxiaopan|zornica|s\.oliver/i.test(t) ||
        !/гавайск|куртка-рубашка|dickies|vans|dc|acne|nudie|wrangler|lee|edhardy/i.test(t),
    },
    {
      key: 'hawaiian',
      label: 'Гавайские',
      match: (t) => /гавайск/i.test(t),
    },
    {
      key: 'casual',
      label: 'Casual & Деним',
      match: (t) =>
        /lee|wrangler|dickies|vans|hollister|pull&bear|dc|acne|nudie|edhardy|saturdays|ben sherman/i.test(t),
    },
    {
      key: 'overshirts',
      label: 'Куртки-рубашки',
      match: (t) => /куртка-рубашка/i.test(t),
    },
  ],
  tshirts: [
    {
      key: 'maiki',
      label: 'Майки',
      match: (t, d) => !/поло|polo/i.test(`${t} ${d}`),
    },
    {
      key: 'polo',
      label: 'Поло',
      match: (t, d) => /поло|polo/i.test(`${t} ${d}`),
    },
  ],
  shoes: [
    {
      key: 'sneakers',
      label: 'Кроссовки',
      match: (t, d) => /кроссов|sneakers|runner/i.test(`${t} ${d}`),
    },
    {
      key: 'skate_shoes',
      label: 'Кеды',
      match: (t, d) => /кед|vans|converse|dunk/i.test(`${t} ${d}`),
    },
  ],
  accessories: [
    {
      key: 'bags',
      label: 'Сумки & Рюкзаки',
      match: (t, d) => /сумк|шопер|шоппер|рюкзак|мешок|кошел|bag|backpack/i.test(`${t} ${d}`),
    },
    {
      key: 'eyewear',
      label: 'Очки',
      match: (t, d) => /очк|glasses|sunglasses/i.test(`${t} ${d}`),
    },
    {
      key: 'headwear',
      label: 'Шапки, кепки & бафы',
      match: (t, d) => /шапк|кепк|кепи|панам|бейсболк|берет|балаклав|ушанк|баф|бафф|buff|снуд|шарф|перчатк|варежк|носки|повязк|beanie|cap|hat/i.test(`${t} ${d}`),
    },
    {
      key: 'jewelry_belts',
      label: 'Украшения, ремни & брелоки',
      match: (t, d) =>
        /кольц|ремен|цеп|браслет|значок|брелок|подвеск|ring|belt/i.test(`${t} ${d}`) ||
        !/сумк|шопер|шоппер|рюкзак|мешок|кошел|bag|backpack|очк|glasses|sunglasses|шапк|кепк|кепи|панам|бейсболк|берет|балаклав|ушанк|баф|бафф|buff|снуд|шарф|перчатк|варежк|носки|повязк|beanie|cap|hat/i.test(`${t} ${d}`),
    },
  ],
  pants: [
    {
      key: 'jeans',
      label: 'Джинсы',
      match: (t) => /джинс|denim|jean/i.test(t) && !/шорт|комбинезон/i.test(t),
    },
    {
      key: 'cargo_chinos',
      label: 'Брюки & Чиносы',
      match: (t) =>
        /брюк|чинос|карго|штан|cargo|chino/i.test(t) &&
        !/джинс|шорт|спорт|треник|комбинезон/i.test(t),
    },
    {
      key: 'overalls',
      label: 'Комбинезоны',
      match: (t) => /комбинезон/i.test(t),
    },
  ],
  shorts: [],
  ski: [
    {
      key: 'ski_overalls',
      label: 'Комбинезоны',
      match: (t, d) => /комбинезон/i.test(`${t} ${d}`),
    },
    {
      key: 'ski_pants',
      label: 'Горнолыжные штаны',
      match: (t) => /штан|брюк|полукомбинезон/i.test(t) && !/комбинезон/i.test(t),
    },
  ],
  sport_pants: [],
  hoodies: [
    {
      key: 'hoodies_zip',
      label: 'Худи & Зипки',
      match: (t, d) => /худи|hoodie|зип/i.test(`${t} ${d}`),
    },
    {
      key: 'sweatshirts',
      label: 'Свитшоты',
      match: (t, d) => /свитшот|толстовк|кардиган|sweatshirt|crewneck/i.test(`${t} ${d}`),
    },
    {
      key: 'sweaters',
      label: 'Свитеры & Флиски',
      match: (t, d) => /свитер|джемпер|кофт|вязаный|флис|fleece|knit|sweater|пуловер|водолазк/i.test(`${t} ${d}`),
    },
    {
      key: 'longsleeves',
      label: 'Лонгсливы',
      match: (t, d) => /лонгслив|long\s*sleeve/i.test(`${t} ${d}`),
    },
    {
      key: 'olympiki',
      label: 'Олимпийки',
      match: (t, d) => /олимпийк|мастерк/i.test(`${t} ${d}`),
    },
  ],
  jackets: [
    {
      key: 'windbreakers',
      label: 'Ветровки',
      match: (t) => /ветровк|дождевик|windbreaker|анорак|коуч|coach/i.test(t),
    },
    {
      key: 'bombers',
      label: 'Бомберы',
      match: (t) => /бомбер|bomber|varsity/i.test(t),
    },
    {
      key: 'leather_denim',
      label: 'Кожа & Джинс',
      match: (t) => /кож|косух|джинсовк|leather/i.test(t),
    },
    {
      key: 'vests',
      label: 'Жилетки',
      match: (t) => /жилет|\bvest\b|\bgilet\b/i.test(t),
    },
    {
      key: 'jackets_other',
      label: 'Куртки & Пуховики',
      match: (t) =>
        /куртк|пуховик|пальто|плащ/i.test(t) &&
        !/ветровк|дождевик|бомбер|косух|джинсовк|олимпийк|жилет|коуч|coach|\bvest\b|\bgilet\b/i.test(t),
    },
  ],
};

export function resolveProductSubCategoryKey(product: {
  category: ProductCategory;
  subCategory?: string;
  title?: string;
  description?: string;
}): string | null {
  const defs = CATEGORY_SUBCATEGORIES[product.category] || [];
  if (defs.length === 0) return null;
  if (product.subCategory && defs.some((d) => d.key === product.subCategory)) {
    return product.subCategory;
  }
  const matched = defs.find((d) => d.match(product.title || '', product.description || ''));
  return matched ? matched.key : null;
}

export function matchesProductSubCategory(
  product: { category: ProductCategory; subCategory?: string; title?: string; description?: string },
  subDef: SubCategoryDef
): boolean {
  const defs = CATEGORY_SUBCATEGORIES[product.category] || [];
  if (product.subCategory && defs.some((d) => d.key === product.subCategory)) {
    return product.subCategory === subDef.key;
  }
  return subDef.match(product.title || '', product.description || '');
}

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  draft: 'Черновик',
  published: 'Опубликован',
};

export const CLOTHING_SIZES: ProductSize[] = [
  'XS',
  'XS-S',
  'S',
  'S-M',
  'M',
  'M-L',
  'L',
  'L-XL',
  'XL',
  'XL-XXL',
  'XXL',
  'ONE SIZE',
];
export const SHOE_SIZES: ProductSize[] = [
  '35', '36', '37', '38', '39', '40', '41', '42', '43', '44', '45', '46', '47', '48', '49', '50'
];
export const JEANS_SIZES: ProductSize[] = [
  'W26', 'W27', 'W28', 'W29', 'W30', 'W31', 'W32', 'W33', 'W34', 'W35', 'W36', 'W37', 'W38', 'W40', 'W42',
];
export const JEANS_SIZE_FILTERS: ProductSize[] = [
  'W28 и менее',
  'W29',
  'W30',
  'W31',
  'W32',
  'W33',
  'W34',
  'W36',
  'W38 и более',
];
export const ALL_SIZES: ProductSize[] = CLOTHING_SIZES;

export const DELIVERY_METHODS: { key: DeliveryMethod; label: string; note: string }[] = [
  { key: 'europost', label: 'Европочта (Беларусь)', note: '2–3 рабочих дня до отделения' },
  { key: 'post', label: 'Белпочта (Беларусь)', note: '2–4 рабочих дня по всей РБ' },
  { key: 'cdek', label: 'СДЭК (Доставка в Россию)', note: '5–7 рабочих дней до ПВЗ в РФ' },
];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'Новый',
  confirmed: 'Подтверждён',
  shipped: 'Отправлен',
  completed: 'Завершён',
  cancelled: 'Отменён',
};

// Synchronized verbatim with firebase-blueprint.json constraints
export const SCHEMA_LIMITS = {
  productTitleMax: 140,
  productDescMax: 2000,
  productPriceMax: 100000,
  productSizesMax: 10,
  productImagesMax: 8,
  productEraMax: 40,
  productConditionMax: 80,
  productMeasurementMax: 32,
  orderNameMax: 100,
  orderPhoneMax: 32,
  orderEmailMax: 120,
  orderAddressMax: 300,
  orderCommentMax: 500,
  orderItemsMax: 30,
} as const;
