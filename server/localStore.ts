import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface LocalMeasurements {
  length?: string;
  width?: string;
  waist?: string;
  hips?: string;
  inseam?: string;
  legOpening?: string;
  sleeve?: string;
}

export interface LocalProduct {
  id: string;
  title: string;
  description: string;
  price: number;
  currency: 'BYN';
  category: string;
  subCategory?: string;
  sizes: string[];
  images: string[];
  era: string;
  condition: string;
  status: 'draft' | 'published';
  inStock: boolean;
  featured: boolean;
  measurements?: LocalMeasurements;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface LocalHeroSettings {
  badge: string;
  title: string;
  description: string;
  bannerImage: string;
  featuredProductIds?: string[];
  storePhotos?: string[];
  findUsPhotos?: string[];
}

export interface LocalPromoSettings {
  enabled: boolean;
  text: string;
  badge?: string;
  linkText?: string;
  linkUrl?: string;
}

export interface LocalSaleSettings {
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

export interface LocalCatalogState {
  deletedIds: string[];
  stockOverrides: Record<string, boolean>;
  productOverrides: Record<string, Partial<LocalProduct>>;
  soldTimestamps: Record<string, number>;
  customSortOrder?: string[];
  aiDropDescCleanedV1?: boolean;
  intermediateSizesCleanedV1?: boolean;
  jeansWaistSizesCleanedV1?: boolean;
  heroSettings: LocalHeroSettings;
  promoSettings: LocalPromoSettings;
  saleSettings: LocalSaleSettings;
  updatedAtMs: number;
}

export interface LocalCatalogFeed {
  items: Record<string, Omit<LocalProduct, 'id'>>;
  updatedAtMs: number;
}

export interface LocalAdminAuth {
  secret: string;
  salt: string;
  passwordScrypt: string;
  updatedAtMs: number;
}

export interface LocalOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  deliveryAddress: string;
  deliveryMethod: string;
  comment: string;
  items: Array<{
    productId: string;
    title: string;
    price: number;
    size: string;
    quantity: number;
    image: string;
  }>;
  totalAmount: number;
  currency: 'BYN';
  status: 'new' | 'confirmed' | 'shipped' | 'completed' | 'cancelled';
  createdAtMs: number;
  updatedAtMs: number;
}

export type TrackablePage = 'home' | 'catalog' | 'product' | 'fittings' | 'cart' | 'find-us' | 'about';

export interface LocalAnalyticsData {
  totalSiteViews: number;
  totalProductViews: number;
  dailySiteViews: Record<string, number>;
  dailyProductViews: Record<string, number>;
  pageViews: Record<string, number>;
  sectionViews: Record<string, number>;
  productViews: Record<string, number>;
  dailyProductViewMap: Record<string, Record<string, number>>;
  totalCartAdds: number;
  totalOrderClicks: number;
  dailyCartAdds: Record<string, number>;
  dailyOrderClicks: Record<string, number>;
  productCartAdds: Record<string, number>;
  productOrderClicks: Record<string, number>;
  updatedAtMs: number;
}

export const DEFAULT_HERO: LocalHeroSettings = {
  badge: 'Минск · ул. Веры Хоружей 3, оф. 308 (3й этаж)',
  title: 'Селективный винтаж & архив',
  description:
    'Оригинальные вещи 80-х, 90-х и Y2K штучного селектива. Европейский и американский архив с еженедельными дропами.',
  bannerImage: '/assets/images/hero_banner.jpg',
};

export const DEFAULT_PROMO: LocalPromoSettings = {
  enabled: true,
  badge: '🔥 СВЕЖИЙ ДРОП',
  text: 'Большой завоз архивных курток и свитшотов! Ждём на примерку на ул. Веры Хоружей 3',
  linkText: 'Смотреть каталог →',
  linkUrl: '#/catalog',
};

export const DEFAULT_SALE: LocalSaleSettings = {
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

export const ALLOWED_ADMIN_USERNAMES = new Set([
  'zombie_boss',
  'lz_minsk',
  'nikita_zombie',
  'zombie_owner',
  'nikita',
  'gotdehgot@gmail.com',
]);

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const DATA_URL_RE = /^data:(image\/(?:webp|jpeg|jpg|png));base64,([A-Za-z0-9+/=]+)$/i;

export function hasValidImageMagicBytes(buf: Buffer, mime: string): boolean {
  if (buf.length < 12) return false;
  const normalized = mime.toLowerCase();
  if (normalized === 'image/webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (normalized === 'image/jpeg' || normalized === 'image/jpg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (normalized === 'image/png') {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  return false;
}

export function extractPhotoIdFromUrl(url: string): string | null {
  const m = String(url || '').trim().match(/^\/api\/photo\?id=([a-zA-Z0-9_-]{3,128})$/);
  return m ? m[1] : null;
}

export function createLocalStore(storageRoot: string) {
  const uploadsDir = path.join(storageRoot, 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });

  const statePath = path.join(storageRoot, 'catalog_state.json');
  const feedPath = path.join(storageRoot, 'catalog_feed.json');
  const authPath = path.join(storageRoot, 'admin_auth.json');
  const interestPath = path.join(storageRoot, 'interest_stats.json');
  const analyticsPath = path.join(storageRoot, 'analytics.json');
  const ordersPath = path.join(storageRoot, 'orders.json');

  let writeChain = Promise.resolve();
  const enqueue = <T>(fn: () => Promise<T> | T): Promise<T> => {
    const next = writeChain.then(fn, fn);
    writeChain = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  };

  function atomicWriteJson(filePath: string, data: unknown): void {
    const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, filePath);
  }

  function readJson<T>(filePath: string, fallback: T): T {
    try {
      if (!fs.existsSync(filePath)) return fallback;
      const raw = fs.readFileSync(filePath, 'utf8');
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  function hashScrypt(password: string, salt: string): string {
    return crypto.scryptSync(password, salt, 64).toString('hex');
  }

  function getOrInitAuth(): { auth: LocalAdminAuth; generatedInitialPassword?: string } {
    if (fs.existsSync(authPath)) {
      const parsed = readJson<LocalAdminAuth | null>(authPath, null);
      if (parsed && parsed.secret && parsed.salt && parsed.passwordScrypt) {
        return { auth: parsed };
      }
    }

    const secret = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
    const envPass = process.env.ADMIN_INIT_PASSWORD?.trim();
    const initialPassword = envPass || crypto.randomBytes(12).toString('base64url');
    const salt = crypto.randomBytes(16).toString('hex');
    const auth: LocalAdminAuth = {
      secret,
      salt,
      passwordScrypt: hashScrypt(initialPassword, salt),
      updatedAtMs: Date.now(),
    };
    atomicWriteJson(authPath, auth);
    return {
      auth,
      generatedInitialPassword: envPass ? undefined : initialPassword,
    };
  }

  function loadState(): LocalCatalogState {
    const raw = readJson<Partial<LocalCatalogState>>(statePath, {});
    return {
      deletedIds: Array.isArray(raw.deletedIds) ? raw.deletedIds.filter((x) => typeof x === 'string') : [],
      stockOverrides: raw.stockOverrides && typeof raw.stockOverrides === 'object' ? raw.stockOverrides : {},
      productOverrides: raw.productOverrides && typeof raw.productOverrides === 'object' ? raw.productOverrides : {},
      soldTimestamps: raw.soldTimestamps && typeof raw.soldTimestamps === 'object' ? raw.soldTimestamps : {},
      customSortOrder: Array.isArray(raw.customSortOrder)
        ? raw.customSortOrder.filter((x) => typeof x === 'string')
        : [],
      aiDropDescCleanedV1: Boolean(raw.aiDropDescCleanedV1),
      intermediateSizesCleanedV1: Boolean(raw.intermediateSizesCleanedV1),
      jeansWaistSizesCleanedV1: Boolean(raw.jeansWaistSizesCleanedV1),
      heroSettings: { ...DEFAULT_HERO, ...(raw.heroSettings || {}) },
      promoSettings: { ...DEFAULT_PROMO, ...(raw.promoSettings || {}) },
      saleSettings: sanitizeSaleSettings(raw.saleSettings),
      updatedAtMs: typeof raw.updatedAtMs === 'number' ? raw.updatedAtMs : Date.now(),
    };
  }

  function sanitizeSaleSettings(raw?: Partial<LocalSaleSettings>): LocalSaleSettings {
    const src = raw && typeof raw === 'object' ? raw : {};
    const tiersRaw = Array.isArray(src.priceTiers) ? src.priceTiers : DEFAULT_SALE.priceTiers;
    const cleanTiers = Array.from(
      new Set(
        tiersRaw
          .map((n) => Math.round(Number(n)))
          .filter((n) => Number.isFinite(n) && n >= 1 && n <= 10000)
      )
    )
      .sort((a, b) => a - b)
      .slice(0, 20);

    const cleanItems: Record<string, number> = {};
    if (src.items && typeof src.items === 'object') {
      let count = 0;
      for (const [id, val] of Object.entries(src.items)) {
        if (count >= 2000) break;
        if (!VALID_ID_RE.test(id)) continue;
        const price = Math.round(Number(val) * 100) / 100;
        if (!Number.isFinite(price) || price <= 0 || price > 100000) continue;
        cleanItems[id] = price;
        count++;
      }
    }

    const endsAtRaw = typeof src.endsAt === 'string' ? src.endsAt.trim().slice(0, 40) : '';
    return {
      enabled: Boolean(src.enabled),
      title: String(src.title ?? DEFAULT_SALE.title).trim().slice(0, 120),
      badgeText: String(src.badgeText ?? DEFAULT_SALE.badgeText).trim().slice(0, 24),
      showInCatalog: Boolean(src.showInCatalog),
      showDiscountFilter: Boolean(src.showDiscountFilter),
      showPriceChips: Boolean(src.showPriceChips),
      showInPromoBar: Boolean(src.showInPromoBar),
      showNavLink: Boolean(src.showNavLink),
      endsAt: endsAtRaw,
      priceTiers: cleanTiers.length > 0 ? cleanTiers : [...DEFAULT_SALE.priceTiers],
      items: cleanItems,
    };
  }

  function loadFeed(): LocalCatalogFeed {
    const raw = readJson<Partial<LocalCatalogFeed>>(feedPath, {});
    return {
      items: raw.items && typeof raw.items === 'object' ? raw.items : {},
      updatedAtMs: typeof raw.updatedAtMs === 'number' ? raw.updatedAtMs : Date.now(),
    };
  }

  function loadInterest(): Record<string, { fittings: number; wishlist: number }> {
    return readJson<Record<string, { fittings: number; wishlist: number }>>(interestPath, {});
  }

  function loadAnalytics(): LocalAnalyticsData {
    const raw = readJson<Partial<LocalAnalyticsData>>(analyticsPath, {});
    return {
      totalSiteViews: typeof raw.totalSiteViews === 'number' ? raw.totalSiteViews : 0,
      totalProductViews: typeof raw.totalProductViews === 'number' ? raw.totalProductViews : 0,
      dailySiteViews:
        raw.dailySiteViews && typeof raw.dailySiteViews === 'object' ? raw.dailySiteViews : {},
      dailyProductViews:
        raw.dailyProductViews && typeof raw.dailyProductViews === 'object'
          ? raw.dailyProductViews
          : {},
      pageViews: raw.pageViews && typeof raw.pageViews === 'object' ? raw.pageViews : {},
      sectionViews:
        raw.sectionViews && typeof raw.sectionViews === 'object' ? raw.sectionViews : {},
      productViews:
        raw.productViews && typeof raw.productViews === 'object' ? raw.productViews : {},
      dailyProductViewMap:
        raw.dailyProductViewMap && typeof raw.dailyProductViewMap === 'object'
          ? raw.dailyProductViewMap
          : {},
      totalCartAdds: typeof raw.totalCartAdds === 'number' ? raw.totalCartAdds : 0,
      totalOrderClicks: typeof raw.totalOrderClicks === 'number' ? raw.totalOrderClicks : 0,
      dailyCartAdds:
        raw.dailyCartAdds && typeof raw.dailyCartAdds === 'object' ? raw.dailyCartAdds : {},
      dailyOrderClicks:
        raw.dailyOrderClicks && typeof raw.dailyOrderClicks === 'object'
          ? raw.dailyOrderClicks
          : {},
      productCartAdds:
        raw.productCartAdds && typeof raw.productCartAdds === 'object' ? raw.productCartAdds : {},
      productOrderClicks:
        raw.productOrderClicks && typeof raw.productOrderClicks === 'object'
          ? raw.productOrderClicks
          : {},
      updatedAtMs: typeof raw.updatedAtMs === 'number' ? raw.updatedAtMs : Date.now(),
    };
  }

  function pruneRecentDailyProductMap(
    map: Record<string, Record<string, number>>,
    maxDays = 30
  ): Record<string, Record<string, number>> {
    const keys = Object.keys(map).sort();
    if (keys.length <= maxDays) return map;
    const trimmed: Record<string, Record<string, number>> = {};
    for (const k of keys.slice(keys.length - maxDays)) {
      trimmed[k] = map[k];
    }
    return trimmed;
  }

  function pruneRecentDailyMap(map: Record<string, number>, maxDays = 90): Record<string, number> {
    const keys = Object.keys(map).sort();
    if (keys.length <= maxDays) return map;
    const trimmed: Record<string, number> = {};
    for (const k of keys.slice(keys.length - maxDays)) {
      trimmed[k] = map[k];
    }
    return trimmed;
  }

  function getMinskDateKey(nowMs = Date.now()): string {
    return new Date(nowMs + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
  }

  function loadOrders(): LocalOrder[] {
    const list = readJson<LocalOrder[]>(ordersPath, []);
    return Array.isArray(list) ? list : [];
  }

  const loginAttempts = new Map<string, { count: number; firstAt: number; lockoutUntil: number }>();

  function getLoginLockout(ip: string): { locked: boolean; remainingSeconds: number; remainingAttempts: number } {
    const entry = loginAttempts.get(ip);
    const now = Date.now();
    if (!entry) return { locked: false, remainingSeconds: 0, remainingAttempts: 5 };
    if (entry.lockoutUntil > now) {
      return {
        locked: true,
        remainingSeconds: Math.ceil((entry.lockoutUntil - now) / 1000),
        remainingAttempts: 0,
      };
    }
    if (now - entry.firstAt > 15 * 60_000) {
      loginAttempts.delete(ip);
      return { locked: false, remainingSeconds: 0, remainingAttempts: 5 };
    }
    return { locked: false, remainingSeconds: 0, remainingAttempts: Math.max(0, 5 - entry.count) };
  }

  function recordFailedAttempt(ip: string): { locked: boolean; remainingSeconds: number; remainingAttempts: number } {
    const now = Date.now();
    const cur = loginAttempts.get(ip);
    const reset = !cur || now - cur.firstAt > 15 * 60_000;
    const count = reset ? 1 : cur.count + 1;
    const lockoutUntil = count >= 5 ? now + 15 * 60_000 : 0;
    loginAttempts.set(ip, {
      count,
      firstAt: reset ? now : cur.firstAt,
      lockoutUntil,
    });
    return getLoginLockout(ip);
  }

  function signSessionToken(username: string, ttlMs: number): string {
    const { auth } = getOrInitAuth();
    const exp = Date.now() + ttlMs;
    const payload = Buffer.from(
      JSON.stringify({ u: username, exp, v: auth.updatedAtMs }),
      'utf8'
    ).toString('base64url');
    const sig = crypto.createHmac('sha256', auth.secret).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  function verifySessionToken(token: string | undefined): { valid: boolean; username?: string } {
    if (!token || typeof token !== 'string') return { valid: false };
    const parts = token.split('.');
    if (parts.length !== 2) return { valid: false };
    const [payload, sig] = parts;
    if (!payload || !sig) return { valid: false };

    const { auth } = getOrInitAuth();
    const expectedSig = crypto.createHmac('sha256', auth.secret).update(payload).digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { valid: false };

    try {
      const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
        u?: string;
        exp?: number;
        v?: number;
      };
      if (!data.u || typeof data.exp !== 'number' || Date.now() > data.exp) return { valid: false };
      // Invalidate old sessions when admin password changes
      if (data.v !== auth.updatedAtMs) return { valid: false };
      if (!ALLOWED_ADMIN_USERNAMES.has(data.u.toLowerCase())) return { valid: false };
      return { valid: true, username: data.u };
    } catch {
      return { valid: false };
    }
  }

  function verifyAdminLogin(ip: string, username: string, password: string, rememberMe: boolean) {
    const lock = getLoginLockout(ip);
    if (lock.locked) {
      return { ok: false as const, error: `Слишком много попыток. Повторите через ${lock.remainingSeconds} сек.`, ...lock };
    }

    const cleanUser = String(username || '').trim().toLowerCase();
    if (!ALLOWED_ADMIN_USERNAMES.has(cleanUser) || !password || password.length > 200) {
      const nextLock = recordFailedAttempt(ip);
      return { ok: false as const, error: 'Неверный логин или пароль.', ...nextLock };
    }

    const { auth } = getOrInitAuth();
    const candidate = Buffer.from(hashScrypt(password, auth.salt), 'hex');
    const stored = Buffer.from(auth.passwordScrypt, 'hex');
    if (candidate.length !== stored.length || !crypto.timingSafeEqual(candidate, stored)) {
      const nextLock = recordFailedAttempt(ip);
      return { ok: false as const, error: 'Неверный логин или пароль.', ...nextLock };
    }

    loginAttempts.delete(ip);
    const ttlMs = rememberMe ? 7 * 24 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;
    const token = signSessionToken(cleanUser, ttlMs);
    return {
      ok: true as const,
      token,
      ttlMs,
      username: cleanUser,
      remainingAttempts: 5,
      remainingSeconds: 0,
    };
  }

  function changePassword(username: string, newPassword: string): Promise<{ token: string; ttlMs: number }> {
    return enqueue(() => {
      if (!newPassword || newPassword.length < 6 || newPassword.length > 128) {
        throw new Error('Пароль должен содержать от 6 до 128 символов.');
      }
      const { auth } = getOrInitAuth();
      const newSalt = crypto.randomBytes(16).toString('hex');
      const nextAuth: LocalAdminAuth = {
        secret: auth.secret,
        salt: newSalt,
        passwordScrypt: hashScrypt(newPassword, newSalt),
        updatedAtMs: Date.now(),
      };
      atomicWriteJson(authPath, nextAuth);
      const ttlMs = 7 * 24 * 60 * 60 * 1000;
      return { token: signSessionToken(username, ttlMs), ttlMs };
    });
  }

  function saveUploadedDataUrl(dataUrl: string): { id: string; url: string } {
    const trimmed = String(dataUrl || '').trim();
    const match = trimmed.match(DATA_URL_RE);
    if (!match || trimmed.length > 550_000) {
      throw new Error('Некорректный формат или слишком большой размер изображения.');
    }
    const mime = match[1].toLowerCase();
    const buf = Buffer.from(match[2], 'base64');
    if (!hasValidImageMagicBytes(buf, mime)) {
      throw new Error('Содержимое файла не соответствует изображению.');
    }
    const ext = mime === 'image/webp' ? 'webp' : mime === 'image/png' ? 'png' : 'jpg';
    const photoId = `ph_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    const dest = path.join(uploadsDir, `${photoId}.${ext}`);
    fs.writeFileSync(dest, buf);
    return { id: photoId, url: `/api/photo?id=${photoId}` };
  }

  function readUploadedPhoto(photoId: string): { buffer: Buffer; mimeType: string } | null {
    if (!VALID_ID_RE.test(photoId)) return null;
    const candidates: Array<{ ext: string; mime: string }> = [
      { ext: 'webp', mime: 'image/webp' },
      { ext: 'jpg', mime: 'image/jpeg' },
      { ext: 'png', mime: 'image/png' },
    ];
    for (const c of candidates) {
      const p = path.join(uploadsDir, `${photoId}.${c.ext}`);
      if (fs.existsSync(p)) {
        return { buffer: fs.readFileSync(p), mimeType: c.mime };
      }
    }
    return null;
  }

  function deletePhotoFilesIfUnused(photoIds: string[], state: LocalCatalogState, feed: LocalCatalogFeed): void {
    if (photoIds.length === 0) return;
    const used = new Set<string>();
    const scanObj = (obj: unknown) => {
      const str = JSON.stringify(obj || {});
      for (const m of str.matchAll(/\/api\/photo\?id=([a-zA-Z0-9_-]+)/g)) {
        used.add(m[1]);
      }
    };
    scanObj(state);
    scanObj(feed);

    for (const pid of photoIds) {
      if (!VALID_ID_RE.test(pid) || used.has(pid)) continue;
      for (const ext of ['webp', 'jpg', 'png']) {
        const p = path.join(uploadsDir, `${pid}.${ext}`);
        if (fs.existsSync(p)) {
          try {
            fs.unlinkSync(p);
          } catch {}
        }
      }
    }
  }

  function resolveImagesArray(images: string[]): string[] {
    return images.map((img) => {
      if (typeof img === 'string' && img.startsWith('data:')) {
        return saveUploadedDataUrl(img).url;
      }
      return img;
    });
  }

  const prependToCustomOrderIfActive = (state: LocalCatalogState, productId: string): void => {
    if (Array.isArray(state.customSortOrder) && state.customSortOrder.length > 0) {
      if (!state.customSortOrder.includes(productId)) {
        state.customSortOrder = [productId, ...state.customSortOrder].slice(0, 2000);
      }
    }
  };

  const isAiDefaultCondition = (raw: unknown): boolean =>
    /^(?:8\/10|9\/10|10\/10|9\s+из\s+10|Отличное(?:\s+селективное|\s+винтажное)?|Есть\s+нюанс)/i.test(
      String(raw || '').trim()
    );

  function runAiDropDescriptionsCleanupOnce(): void {
    if (!fs.existsSync(statePath) && !fs.existsSync(feedPath)) return;
    const state = loadState();
    if (state.aiDropDescCleanedV1) return;

    const nowMs = Date.now();
    const feed = loadFeed();
    let feedChanged = false;

    for (const [id, item] of Object.entries(feed.items)) {
      if (id.startsWith('vk-') || !item || typeof item !== 'object') continue;
      if (typeof item.description === 'string' && item.description.trim() !== '') {
        item.description = '';
        feedChanged = true;
      }
      if (isAiDefaultCondition(item.condition)) {
        item.condition = '';
        feedChanged = true;
      }
    }

    for (const [id, ov] of Object.entries(state.productOverrides)) {
      if (id.startsWith('vk-') || !ov || typeof ov !== 'object') continue;
      if (typeof ov.description === 'string' && ov.description.trim() !== '') {
        ov.description = '';
      }
      if (isAiDefaultCondition(ov.condition)) {
        ov.condition = '';
      }
    }

    if (feedChanged) {
      feed.updatedAtMs = nowMs;
      atomicWriteJson(feedPath, feed);
    }

    state.aiDropDescCleanedV1 = true;
    state.updatedAtMs = nowMs;
    atomicWriteJson(statePath, state);
  }

  const INTERMEDIATE_PAIR_MAP: Record<string, string> = {
    'XS|S': 'XS-S',
    'S|M': 'S-M',
    'M|L': 'M-L',
    'L|XL': 'L-XL',
    'XL|XXL': 'XL-XXL',
  };

  function normalizeIntermediateSizeArray(rawSizes: unknown, category: unknown): string[] | null {
    if (!Array.isArray(rawSizes) || rawSizes.length === 0 || category === 'shoes') return null;
    const upper = rawSizes.map((s) =>
      String(s || '')
        .trim()
        .toUpperCase()
        .replace(/\s*-\s*/g, '-')
    );
    if (upper.length === 2) {
      const pairKey = `${upper[0]}|${upper[1]}`;
      if (INTERMEDIATE_PAIR_MAP[pairKey]) {
        return [INTERMEDIATE_PAIR_MAP[pairKey]];
      }
    }
    const changed = upper.some((v, idx) => v !== String(rawSizes[idx] || ''));
    return changed ? Array.from(new Set(upper.filter(Boolean))) : null;
  }

  function runIntermediateSizesMigrationOnce(): void {
    if (!fs.existsSync(statePath) && !fs.existsSync(feedPath)) return;
    const state = loadState();
    if (state.intermediateSizesCleanedV1) return;

    const nowMs = Date.now();
    const feed = loadFeed();
    let feedChanged = false;
    const descRangeRe =
      /(?:[рp]азмер|size)(?:\s*\([^)]*\))?[:\s-]*((?:xs\s*[-/]\s*s|s\s*[-/]\s*m|m\s*[-/]\s*l|l\s*[-/]\s*xl|xl\s*[-/]\s*xxl))\b/i;

    for (const [id, item] of Object.entries(feed.items)) {
      if (!item || typeof item !== 'object') continue;
      const descMatch = typeof item.description === 'string' ? item.description.match(descRangeRe) : null;
      if (descMatch) {
        const rangeSize = descMatch[1].toUpperCase().replace(/\s+/g, '').replace('/', '-');
        if (JSON.stringify(item.sizes) !== JSON.stringify([rangeSize])) {
          item.sizes = [rangeSize];
          feedChanged = true;
        }
        continue;
      }
      const normalized = normalizeIntermediateSizeArray(item.sizes, item.category);
      if (normalized && JSON.stringify(item.sizes) !== JSON.stringify(normalized)) {
        item.sizes = normalized;
        feedChanged = true;
      }
    }

    for (const ov of Object.values(state.productOverrides)) {
      if (!ov || typeof ov !== 'object' || !Array.isArray(ov.sizes)) continue;
      const normalized = normalizeIntermediateSizeArray(ov.sizes, ov.category);
      if (normalized) {
        ov.sizes = normalized;
      }
    }

    if (feedChanged) {
      feed.updatedAtMs = nowMs;
      atomicWriteJson(feedPath, feed);
    }

    state.intermediateSizesCleanedV1 = true;
    state.updatedAtMs = nowMs;
    atomicWriteJson(statePath, state);
  }

  function normalizePantsWaistSizeToken(raw: unknown): string | null {
    const str = String(raw || '')
      .trim()
      .toUpperCase()
      .replace(/\s+/g, ' ');
    if (!str) return null;
    const wMatch = str.match(/^W\s*(\d{2})(?:\s*(?:\/L\s*\d{2}|\([^)]*\)|ПОЯС|WAIST))?$/i) || str.match(/^W\s*(\d{2})\b/i);
    if (wMatch) return `W${wMatch[1]}`;
    const bare = str.match(/^(\d{2})(?:\s*(?:ПОЯС|WAIST|X\s*\d{2}))?$/i);
    if (bare) {
      const n = parseInt(bare[1], 10);
      if (n >= 24 && n <= 50) return `W${n}`;
    }
    return null;
  }

  function runJeansWaistSizesMigrationOnce(): void {
    if (!fs.existsSync(statePath) && !fs.existsSync(feedPath)) return;
    const state = loadState();
    if (state.jeansWaistSizesCleanedV1) return;

    const nowMs = Date.now();
    const feed = loadFeed();
    let feedChanged = false;
    const descWRe = /(?:[рp]азмер[ыа]?|size)(?:\s*\([^)]*\))?[:\s-]*([^\n]+)/i;

    for (const [id, item] of Object.entries(feed.items)) {
      if (!item || typeof item !== 'object' || item.category !== 'pants' || id === 'vk-773') continue;
      let nextSizes: string[] | null = null;
      if (typeof item.description === 'string') {
        const m = item.description.match(descWRe);
        if (m) {
          const line = m[1].trim().toUpperCase().replace(/\s+/g, ' ');
          const wm = line.match(/\bW\s*(\d{2})\b/) || line.match(/^(\d{2})(?:\s*(?:ПОЯС|WAIST|X\s*\d{2})|\s|$)/);
          if (wm) {
            const n = parseInt(wm[1], 10);
            if (n >= 24 && n <= 50) {
              nextSizes = [`W${n}`];
            }
          }
        }
      }
      if (!nextSizes && Array.isArray(item.sizes)) {
        const normalized = item.sizes.map((s) => normalizePantsWaistSizeToken(s) || String(s || '').trim());
        if (JSON.stringify(normalized) !== JSON.stringify(item.sizes)) {
          nextSizes = normalized;
        }
      }
      if (nextSizes && JSON.stringify(item.sizes) !== JSON.stringify(nextSizes)) {
        item.sizes = nextSizes;
        feedChanged = true;
      }
    }

    for (const [id, ov] of Object.entries(state.productOverrides)) {
      if (!ov || typeof ov !== 'object' || id === 'vk-773' || !Array.isArray(ov.sizes)) continue;
      if (ov.category === 'pants') {
        const normalized = ov.sizes.map((s) => normalizePantsWaistSizeToken(s) || String(s || '').trim());
        if (JSON.stringify(normalized) !== JSON.stringify(ov.sizes)) {
          ov.sizes = normalized;
        }
      }
    }

    if (feedChanged) {
      feed.updatedAtMs = nowMs;
      atomicWriteJson(feedPath, feed);
    }

    state.jeansWaistSizesCleanedV1 = true;
    state.updatedAtMs = nowMs;
    atomicWriteJson(statePath, state);
  }

  const init = getOrInitAuth();
  runAiDropDescriptionsCleanupOnce();
  runIntermediateSizesMigrationOnce();
  runJeansWaistSizesMigrationOnce();

  return {
    initialGeneratedPassword: init.generatedInitialPassword,
    uploadsDir,
    verifyAdminLogin,
    verifySessionToken,
    changePassword,
    saveUploadedDataUrl,
    readUploadedPhoto,
    getSnapshot() {
      const state = loadState();
      const feed = loadFeed();
      const interestStats = loadInterest();
      return {
        state,
        feedItems: feed.items,
        interestStats,
      };
    },
    saveProduct(payload: {
      productId: string;
      product: Omit<LocalProduct, 'id'>;
    }) {
      return enqueue(() => {
        const { productId, product } = payload;
        if (!VALID_ID_RE.test(productId)) throw new Error('Invalid productId');
        const state = loadState();
        const feed = loadFeed();
        const resolvedImages = resolveImagesArray(Array.isArray(product.images) ? product.images : []);
        if (resolvedImages.length === 0) throw new Error('Необходимо хотя бы одно фото.');

        const nowMs = Date.now();
        const cleanEntry: Omit<LocalProduct, 'id'> = {
          title: String(product.title || '').trim().slice(0, 140),
          description: String(product.description || '').slice(0, 2000),
          price: Math.max(0, Math.min(100000, Number(product.price) || 0)),
          currency: 'BYN',
          category: product.category,
          ...(typeof product.subCategory === 'string' && product.subCategory.trim()
            ? { subCategory: product.subCategory.trim().slice(0, 40) }
            : {}),
          sizes: Array.isArray(product.sizes) && product.sizes.length > 0 ? product.sizes.slice(0, 10) : ['ONE SIZE'],
          images: resolvedImages.slice(0, 8),
          era: String(product.era || 'Винтаж / Y2K').slice(0, 40),
          condition: String(product.condition || '').slice(0, 80),
          ...(product.measurements && Object.keys(product.measurements).length > 0
            ? { measurements: product.measurements }
            : {}),
          status: product.status === 'draft' ? 'draft' : 'published',
          inStock: Boolean(product.inStock),
          featured: Boolean(product.featured),
          createdAtMs: feed.items[productId]?.createdAtMs || nowMs,
          updatedAtMs: nowMs,
        };

        state.deletedIds = state.deletedIds.filter((id) => id !== productId);
        state.stockOverrides[productId] = cleanEntry.inStock;
        if (cleanEntry.inStock) {
          delete state.soldTimestamps[productId];
        } else if (!state.soldTimestamps[productId]) {
          state.soldTimestamps[productId] = nowMs;
        }

        if (cleanEntry.status === 'published') {
          delete state.productOverrides[productId];
          feed.items[productId] = cleanEntry;
          prependToCustomOrderIfActive(state, productId);
        } else {
          delete feed.items[productId];
          state.productOverrides[productId] = cleanEntry;
        }

        state.updatedAtMs = nowMs;
        feed.updatedAtMs = nowMs;
        atomicWriteJson(statePath, state);
        atomicWriteJson(feedPath, feed);

        return { productId, product: { id: productId, ...cleanEntry }, state, feedItems: feed.items };
      });
    },
    setProductStatus(productId: string, status: 'draft' | 'published') {
      return enqueue(() => {
        if (!VALID_ID_RE.test(productId)) throw new Error('Invalid productId');
        const state = loadState();
        const feed = loadFeed();
        const nowMs = Date.now();
        const fromFeed = feed.items[productId];
        const fromOverrides = state.productOverrides[productId];

        if (status === 'published') {
          if (fromOverrides && fromOverrides.title && Array.isArray(fromOverrides.images)) {
            feed.items[productId] = {
              ...(fromOverrides as Omit<LocalProduct, 'id'>),
              status: 'published',
              updatedAtMs: nowMs,
            };
          }
          state.productOverrides[productId] = { ...(fromOverrides || {}), status: 'published' };
          prependToCustomOrderIfActive(state, productId);
        } else {
          if (fromFeed) {
            state.productOverrides[productId] = { ...fromFeed, status: 'draft', updatedAtMs: nowMs };
            delete feed.items[productId];
          } else {
            state.productOverrides[productId] = { ...(fromOverrides || {}), status: 'draft' };
          }
        }

        state.updatedAtMs = nowMs;
        feed.updatedAtMs = nowMs;
        atomicWriteJson(statePath, state);
        atomicWriteJson(feedPath, feed);
        return { state, feedItems: feed.items };
      });
    },
    setProductInStock(productId: string, inStock: boolean) {
      return enqueue(() => {
        if (!VALID_ID_RE.test(productId)) throw new Error('Invalid productId');
        const state = loadState();
        const nowMs = Date.now();
        state.stockOverrides[productId] = Boolean(inStock);
        if (inStock) delete state.soldTimestamps[productId];
        else state.soldTimestamps[productId] = nowMs;
        state.updatedAtMs = nowMs;
        atomicWriteJson(statePath, state);
        return { state };
      });
    },
    resetAllStockOverrides() {
      return enqueue(() => {
        const state = loadState();
        state.stockOverrides = {};
        state.soldTimestamps = {};
        state.updatedAtMs = Date.now();
        atomicWriteJson(statePath, state);
        return { state };
      });
    },
    purgeProducts(productIds: string[]) {
      return enqueue(() => {
        const state = loadState();
        const feed = loadFeed();
        const nowMs = Date.now();
        const candidatePhotoIds: string[] = [];
        const deletedSet = new Set(state.deletedIds);

        for (const pid of productIds) {
          if (!VALID_ID_RE.test(pid)) continue;
          deletedSet.add(pid);
          const item = feed.items[pid] || state.productOverrides[pid];
          for (const url of item?.images || []) {
            const photoId = extractPhotoIdFromUrl(url);
            if (photoId) candidatePhotoIds.push(photoId);
          }
          delete state.stockOverrides[pid];
          delete state.productOverrides[pid];
          delete state.soldTimestamps[pid];
          delete feed.items[pid];
        }

        state.deletedIds = Array.from(deletedSet);
        state.updatedAtMs = nowMs;
        feed.updatedAtMs = nowMs;
        atomicWriteJson(statePath, state);
        atomicWriteJson(feedPath, feed);
        deletePhotoFilesIfUnused(candidatePhotoIds, state, feed);

        if (fs.existsSync(analyticsPath)) {
          const analytics = loadAnalytics();
          let changed = false;
          for (const pid of productIds) {
            if (pid in analytics.productViews) {
              delete analytics.productViews[pid];
              changed = true;
            }
          }
          if (changed) {
            analytics.updatedAtMs = nowMs;
            atomicWriteJson(analyticsPath, analytics);
          }
        }

        return { state, feedItems: feed.items };
      });
    },
    updateHeroSettings(patch: Partial<LocalHeroSettings>) {
      return enqueue(() => {
        const state = loadState();
        const prevBanner = state.heroSettings.bannerImage;
        const prevGalleryIds = [
          ...(state.heroSettings.storePhotos || []),
          ...(state.heroSettings.findUsPhotos || []),
        ]
          .map(extractPhotoIdFromUrl)
          .filter((x): x is string => Boolean(x));

        const resolvedBanner =
          typeof patch.bannerImage === 'string' && patch.bannerImage.startsWith('data:')
            ? saveUploadedDataUrl(patch.bannerImage).url
            : patch.bannerImage;

        const resolvePhotoList = (list?: string[]) =>
          Array.isArray(list)
            ? list
                .slice(0, 24)
                .map((u) => (typeof u === 'string' && u.startsWith('data:') ? saveUploadedDataUrl(u).url : String(u || '').trim()))
                .filter(Boolean)
            : undefined;

        const resolvedStorePhotos = resolvePhotoList(patch.storePhotos);
        const resolvedFindUsPhotos = resolvePhotoList(patch.findUsPhotos);

        const nextHero: LocalHeroSettings = {
          ...state.heroSettings,
          ...patch,
          ...(resolvedBanner !== undefined ? { bannerImage: resolvedBanner } : {}),
          ...(resolvedStorePhotos !== undefined ? { storePhotos: resolvedStorePhotos } : {}),
          ...(resolvedFindUsPhotos !== undefined ? { findUsPhotos: resolvedFindUsPhotos } : {}),
        };
        state.heroSettings = nextHero;
        state.updatedAtMs = Date.now();
        atomicWriteJson(statePath, state);

        const candidateCleanup = [
          ...(extractPhotoIdFromUrl(prevBanner) ? [extractPhotoIdFromUrl(prevBanner)!] : []),
          ...prevGalleryIds,
        ];
        if (candidateCleanup.length > 0) {
          deletePhotoFilesIfUnused(candidateCleanup, state, loadFeed());
        }
        return { state };
      });
    },
    setCatalogOrder(orderIds: string[]) {
      return enqueue(() => {
        const state = loadState();
        const clean = Array.from(
          new Set(
            orderIds
              .filter((id) => typeof id === 'string' && VALID_ID_RE.test(id))
              .slice(0, 2000)
          )
        );
        state.customSortOrder = clean;
        state.updatedAtMs = Date.now();
        atomicWriteJson(statePath, state);
        return { state };
      });
    },
    resetHeroSettings() {
      return enqueue(() => {
        const state = loadState();
        const prevPhotoId = extractPhotoIdFromUrl(state.heroSettings.bannerImage);
        state.heroSettings = { ...DEFAULT_HERO };
        state.updatedAtMs = Date.now();
        atomicWriteJson(statePath, state);
        if (prevPhotoId) deletePhotoFilesIfUnused([prevPhotoId], state, loadFeed());
        return { state };
      });
    },
    updatePromoSettings(patch: Partial<LocalPromoSettings>) {
      return enqueue(() => {
        const state = loadState();
        state.promoSettings = { ...state.promoSettings, ...patch };
        state.updatedAtMs = Date.now();
        atomicWriteJson(statePath, state);
        return { state };
      });
    },
    resetPromoSettings() {
      return enqueue(() => {
        const state = loadState();
        state.promoSettings = { ...DEFAULT_PROMO };
        state.updatedAtMs = Date.now();
        atomicWriteJson(statePath, state);
        return { state };
      });
    },
    updateSaleSettings(patch: Partial<LocalSaleSettings>) {
      return enqueue(() => {
        const state = loadState();
        const merged: Partial<LocalSaleSettings> = {
          ...state.saleSettings,
          ...patch,
          items: patch.items !== undefined ? patch.items : state.saleSettings.items,
          priceTiers: patch.priceTiers !== undefined ? patch.priceTiers : state.saleSettings.priceTiers,
        };
        state.saleSettings = sanitizeSaleSettings(merged);
        state.updatedAtMs = Date.now();
        atomicWriteJson(statePath, state);
        return { state };
      });
    },
    resetSaleSettings() {
      return enqueue(() => {
        const state = loadState();
        state.saleSettings = { ...DEFAULT_SALE, priceTiers: [...DEFAULT_SALE.priceTiers], items: {} };
        state.updatedAtMs = Date.now();
        atomicWriteJson(statePath, state);
        return { state };
      });
    },
    importDrafts(drafts: Array<{ id: string; product: Omit<LocalProduct, 'id'> }>) {
      return enqueue(() => {
        const state = loadState();
        const nowMs = Date.now();
        let added = 0;
        for (const d of drafts) {
          if (!VALID_ID_RE.test(d.id)) continue;
          state.productOverrides[d.id] = {
            ...d.product,
            status: 'draft',
            createdAtMs: nowMs,
            updatedAtMs: nowMs,
          };
          added++;
        }
        if (added > 0) {
          state.updatedAtMs = nowMs;
          atomicWriteJson(statePath, state);
        }
        return { added, state };
      });
    },
    recordInterest(productId: string, type: 'fitting' | 'wishlist') {
      return enqueue(() => {
        if (!VALID_ID_RE.test(productId)) return loadInterest();
        const stats = loadInterest();
        const cur = stats[productId] || { fittings: 0, wishlist: 0 };
        stats[productId] = {
          fittings: cur.fittings + (type === 'fitting' ? 1 : 0),
          wishlist: cur.wishlist + (type === 'wishlist' ? 1 : 0),
        };
        atomicWriteJson(interestPath, stats);
        return stats;
      });
    },
    recordView(page: string, productId?: string, countSiteVisit = true, countSectionView = true) {
      return enqueue(() => {
        if (!['home', 'catalog', 'product', 'fittings', 'cart', 'find-us', 'about'].includes(page)) {
          return loadAnalytics();
        }
        const nowMs = Date.now();
        const dayKey = getMinskDateKey(nowMs);
        const analytics = loadAnalytics();
        const normalizedPage = page === 'fittings' ? 'cart' : page;
        if (countSiteVisit) {
          analytics.totalSiteViews += 1;
          analytics.dailySiteViews[dayKey] = (analytics.dailySiteViews[dayKey] || 0) + 1;
          analytics.dailySiteViews = pruneRecentDailyMap(analytics.dailySiteViews);
          analytics.pageViews[page] = (analytics.pageViews[page] || 0) + 1;
        }

        if (countSectionView) {
          analytics.sectionViews[normalizedPage] = (analytics.sectionViews[normalizedPage] || 0) + 1;
        }

        if (page === 'product' && typeof productId === 'string' && VALID_ID_RE.test(productId)) {
          analytics.totalProductViews += 1;
          analytics.dailyProductViews[dayKey] = (analytics.dailyProductViews[dayKey] || 0) + 1;
          analytics.dailyProductViews = pruneRecentDailyMap(analytics.dailyProductViews);
          analytics.productViews[productId] = (analytics.productViews[productId] || 0) + 1;
          const dayProducts =
            analytics.dailyProductViewMap[dayKey] && typeof analytics.dailyProductViewMap[dayKey] === 'object'
              ? { ...analytics.dailyProductViewMap[dayKey] }
              : {};
          dayProducts[productId] = (dayProducts[productId] || 0) + 1;
          analytics.dailyProductViewMap[dayKey] = dayProducts;
          analytics.dailyProductViewMap = pruneRecentDailyProductMap(analytics.dailyProductViewMap);
        }

        analytics.updatedAtMs = nowMs;
        atomicWriteJson(analyticsPath, analytics);
        return analytics;
      });
    },
    recordAnalyticsEvent(event: 'cart_add' | 'order_click', productIds?: string[]) {
      return enqueue(() => {
        if (event !== 'cart_add' && event !== 'order_click') {
          return loadAnalytics();
        }
        const nowMs = Date.now();
        const dayKey = getMinskDateKey(nowMs);
        const analytics = loadAnalytics();
        const cleanIds = Array.isArray(productIds)
          ? Array.from(
              new Set(
                productIds.filter((id): id is string => typeof id === 'string' && VALID_ID_RE.test(id))
              )
            ).slice(0, 50)
          : [];

        if (event === 'cart_add') {
          analytics.totalCartAdds += 1;
          analytics.dailyCartAdds[dayKey] = (analytics.dailyCartAdds[dayKey] || 0) + 1;
          analytics.dailyCartAdds = pruneRecentDailyMap(analytics.dailyCartAdds);
          for (const id of cleanIds) {
            analytics.productCartAdds[id] = (analytics.productCartAdds[id] || 0) + 1;
          }
        } else {
          analytics.totalOrderClicks += 1;
          analytics.dailyOrderClicks[dayKey] = (analytics.dailyOrderClicks[dayKey] || 0) + 1;
          analytics.dailyOrderClicks = pruneRecentDailyMap(analytics.dailyOrderClicks);
          for (const id of cleanIds) {
            analytics.productOrderClicks[id] = (analytics.productOrderClicks[id] || 0) + 1;
          }
        }

        analytics.updatedAtMs = nowMs;
        atomicWriteJson(analyticsPath, analytics);
        return analytics;
      });
    },
    getAnalytics() {
      return loadAnalytics();
    },
    createOrder(orderInput: Omit<LocalOrder, 'id' | 'status' | 'createdAtMs' | 'updatedAtMs'>) {
      return enqueue(() => {
        const orders = loadOrders();
        const nowMs = Date.now();
        const order: LocalOrder = {
          ...orderInput,
          id: `ord_${nowMs.toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
          status: 'new',
          createdAtMs: nowMs,
          updatedAtMs: nowMs,
        };
        orders.unshift(order);
        if (orders.length > 1000) orders.length = 1000;
        atomicWriteJson(ordersPath, orders);
        return order;
      });
    },
    getOrders() {
      return loadOrders();
    },
    updateOrderStatus(orderId: string, status: LocalOrder['status']) {
      return enqueue(() => {
        const orders = loadOrders();
        const idx = orders.findIndex((o) => o.id === orderId);
        if (idx === -1) return null;
        orders[idx] = { ...orders[idx], status, updatedAtMs: Date.now() };
        atomicWriteJson(ordersPath, orders);
        return orders[idx];
      });
    },
  };
}
