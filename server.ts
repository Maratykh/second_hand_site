import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  extractVkPhotosFromAlPhotosPayload,
  extractVkPublicAlbumPhotoUrls,
  isVkAlbumsListUrl,
  parseVkAlbumInput,
} from './src/utils/vkAlbumParser.ts';
import { createLocalStore, type LocalOrder, type LocalProduct } from './server/localStore.ts';
import {
  buildSitemapXml,
  injectSeoMetaIntoHtml,
  loadSeedProductsFromDisk,
  mergePublicInStockProducts,
} from './server/seo.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IS_PROD =
  process.env.NODE_ENV === 'production' ||
  !fs.existsSync(path.resolve(__dirname, 'vite.config.ts'));
const DEFAULT_VK_OWNER_ID = process.env.VK_OWNER_ID || '-139575762';
const ADMIN_COOKIE_NAME = 'lavka_admin_session';

interface AuthenticatedRequest extends Request {
  adminUser?: { username: string };
}

function parseCookies(header?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string') return proto.split(',')[0].trim() === 'https';
  return false;
}

function isTrustedOrigin(req: Request): boolean {
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (!origin) return true; // same-origin navigation or non-browser client
  try {
    const u = new URL(origin);
    if (host && u.host.toLowerCase() === host.toLowerCase()) return true;
    const hostname = u.hostname.toLowerCase();
    return (
      hostname === 'lavkazombie.by' ||
      hostname === 'www.lavkazombie.by' ||
      hostname === 'lavkazombie.store' ||
      hostname === 'www.lavkazombie.store' ||
      hostname === 'localhost' ||
      hostname === '127.0.0.1'
    );
  } catch {
    return false;
  }
}

function setSessionCookie(req: Request, res: Response, token: string, maxAgeMs: number): void {
  const parts = [
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${Math.floor(maxAgeMs / 1000)}`,
  ];
  if (IS_PROD && isHttpsRequest(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const parts = [
    `${ADMIN_COOKIE_NAME}=`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    'Max-Age=0',
  ];
  if (IS_PROD && isHttpsRequest(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function isPrivateOrLocalHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  const ipType = net.isIP(lower);
  if (ipType === 4) {
    const parts = lower.split('.').map(Number);
    if (
      parts[0] === 10 ||
      parts[0] === 127 ||
      (parts[0] === 169 && parts[1] === 254) ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
      (parts[0] === 192 && parts[1] === 168)
    ) {
      return true;
    }
  }
  if (ipType === 6) {
    if (lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
  }
  return false;
}

const VK_BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

async function fetchPublicVkAlbumHtml(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': VK_BROWSER_UA,
        'Accept-Language': 'ru-RU,ru;q=0.9,en;q=0.5',
      },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const buffer = await response.arrayBuffer();
    const ct = response.headers.get('content-type') || '';
    const charset = /windows-1251/i.test(ct) ? 'windows-1251' : 'utf-8';
    return new TextDecoder(charset).decode(buffer);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchVkAlPhotosPage(
  host: 'vk.com' | 'vk.ru',
  ownerId: string,
  albumId: string,
  offset: number
): Promise<{ total: number; images: string[] } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(`https://${host}/al_photos.php?act=show`, {
      method: 'POST',
      headers: {
        'User-Agent': VK_BROWSER_UA,
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-Requested-With': 'XMLHttpRequest',
        Referer: `https://${host}/album${ownerId}_${albumId}`,
        Origin: `https://${host}`,
      },
      body: `al=1&list=${encodeURIComponent(`album${ownerId}_${albumId}`)}&offset=${offset}`,
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const buffer = await response.arrayBuffer();
    const ct = response.headers.get('content-type') || '';
    const charset = /windows-1251/i.test(ct) ? 'windows-1251' : 'utf-8';
    const text = new TextDecoder(charset).decode(buffer);
    return extractVkPhotosFromAlPhotosPayload(text, 60);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchPublicVkAlbumImages(
  ownerId: string,
  albumId: string,
  maxPhotos = 50
): Promise<{ images: string[]; total: number }> {
  const seen = new Set<string>();
  const images: string[] = [];
  let totalCount = 0;

  for (const host of ['vk.com', 'vk.ru'] as const) {
    const firstPage = await fetchVkAlPhotosPage(host, ownerId, albumId, 0);
    if (firstPage && firstPage.images.length > 0) {
      totalCount = firstPage.total || firstPage.images.length;
      for (const url of firstPage.images) {
        const key = url.split('?')[0];
        if (!seen.has(key)) {
          seen.add(key);
          images.push(url);
        }
      }

      const offsets: number[] = [];
      for (let off = 10; off < Math.min(totalCount, maxPhotos); off += 10) {
        offsets.push(off);
      }

      if (offsets.length > 0) {
        const extraPages = await Promise.all(
          offsets.map((off) => fetchVkAlPhotosPage(host, ownerId, albumId, off))
        );
        for (const page of extraPages) {
          if (!page) continue;
          for (const url of page.images) {
            if (images.length >= maxPhotos) break;
            const key = url.split('?')[0];
            if (!seen.has(key)) {
              seen.add(key);
              images.push(url);
            }
          }
        }
      }

      if (images.length > 0) {
        return { images, total: totalCount };
      }
    }
  }

  const [vkComHtml, vkRuHtml] = await Promise.all([
    fetchPublicVkAlbumHtml(`https://vk.com/album${ownerId}_${albumId}`),
    fetchPublicVkAlbumHtml(`https://vk.ru/album${ownerId}_${albumId}`),
  ]);

  const htmlImages = extractVkPublicAlbumPhotoUrls(`${vkComHtml || ''}\n${vkRuHtml || ''}`, maxPhotos);
  return { images: htmlImages, total: htmlImages.length };
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string, key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const bucketKey = `${key}:${ip}`;
  const current = rateBuckets.get(bucketKey);
  if (!current || current.resetAt <= now) {
    rateBuckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= maxRequests) {
    return false;
  }
  current.count += 1;
  return true;
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  const storageDir = process.env.STORAGE_DIR
    ? path.resolve(process.env.STORAGE_DIR)
    : path.resolve(__dirname, 'storage');
  const store = createLocalStore(storageDir);
  if (store.initialGeneratedPassword) {
    console.log(
      '[lavka-zombie] Initialized storage/admin_auth.json. Set ADMIN_INIT_PASSWORD or change password in Admin Panel.'
    );
  }

  const cspHeader =
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https://*.userapi.com https://*.vkuserphoto.ru https://*.vk-cdn.net https://*.vk.com https://*.vk.ru; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy', cspHeader);
    if (IS_PROD && isHttpsRequest(req)) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  app.use('/api/', (req, res, next) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const isHeavy =
      req.path.startsWith('/vk/') ||
      req.path.startsWith('/download-image') ||
      req.path.startsWith('/admin/login');
    const limit = isHeavy ? 30 : 300;
    if (!checkRateLimit(ip, isHeavy ? 'api_heavy' : 'api_std', limit, 60_000)) {
      res.status(429).json({ error: 'Слишком много запросов. Попробуйте через минуту.' });
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
      if (!isTrustedOrigin(req)) {
        res.status(403).json({ error: 'Запрос отклонён проверкой Origin.' });
        return;
      }
    }
    next();
  });

  const jsonLarge = express.json({ limit: '4mb' });
  app.use((req, res, next) => {
    if (
      req.path === '/api/upload-image' ||
      req.path === '/api/admin/product' ||
      req.path === '/api/admin/hero'
    ) {
      return jsonLarge(req, res, next);
    }
    return express.json({ limit: '256kb' })(req, res, next);
  });

  const requireAdmin = (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const cookies = parseCookies(req.headers.cookie);
    const verified = store.verifySessionToken(cookies[ADMIN_COOKIE_NAME]);
    if (!verified.valid || !verified.username) {
      res.status(401).json({ error: 'Требуется авторизация администратора.' });
      return;
    }
    req.adminUser = { username: verified.username };
    next();
  };

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'lavka-zombie-api', mode: 'standalone' });
  });

  const seoSeedProducts = loadSeedProductsFromDisk([
    path.resolve(__dirname, 'dist', 'data', 'seedProducts.json'),
    path.resolve(__dirname, 'public', 'data', 'seedProducts.json'),
  ]);
  const getSeoInStockMap = () => {
    const snap = store.getSnapshot();
    return mergePublicInStockProducts(seoSeedProducts, snap.state, snap.feedItems);
  };
  const getSeoHeroBanner = () => store.getSnapshot().state.heroSettings?.bannerImage;

  app.get('/robots.txt', (_req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        'Disallow: /admin',
        '',
        'Sitemap: https://lavkazombie.by/sitemap.xml',
        '',
      ].join('\n')
    );
  });

  app.get('/sitemap.xml', (_req, res) => {
    const today = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    res.send(buildSitemapXml(getSeoInStockMap(), 'https://lavkazombie.by', today));
  });

  const prodDistPath = path.resolve(__dirname, 'dist');
  const prodIndexPath = path.join(prodDistPath, 'index.html');
  let activeClientScript: string | undefined;
  if (IS_PROD && fs.existsSync(prodIndexPath)) {
    try {
      const indexHtml = fs.readFileSync(prodIndexPath, 'utf8');
      activeClientScript = indexHtml.match(/src="(\/assets\/index-[^"]+\.js)"/)?.[1];
    } catch {}
  }

  // --- Public Store API ---
  app.get('/api/catalog-state', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cookies = parseCookies(req.headers.cookie);
    const isAdminSession = store.verifySessionToken(cookies[ADMIN_COOKIE_NAME]).valid;
    const snapshot = store.getSnapshot();
    if (isAdminSession) {
      res.json({ ...snapshot, ...(activeClientScript ? { clientScript: activeClientScript } : {}) });
      return;
    }
    const { soldTimestamps: _omitSoldTs, ...publicState } = snapshot.state;
    res.json({
      ...snapshot,
      state: publicState,
      ...(activeClientScript ? { clientScript: activeClientScript } : {}),
    });
  });

  app.post('/api/analytics/view', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const verified = store.verifySessionToken(cookies[ADMIN_COOKIE_NAME]);
    if (verified.valid) {
      res.json({ ok: true, ignored: true });
      return;
    }
    const { page, productId, countSiteVisit, countSectionView } = (req.body || {}) as {
      page?: string;
      productId?: string;
      countSiteVisit?: boolean;
      countSectionView?: boolean;
    };
    if (
      typeof page !== 'string' ||
      !['home', 'catalog', 'product', 'fittings', 'cart', 'find-us', 'about'].includes(page)
    ) {
      res.status(400).json({ error: 'Invalid page' });
      return;
    }
    store
      .recordView(
        page,
        typeof productId === 'string' ? productId : undefined,
        countSiteVisit !== false,
        countSectionView !== false
      )
      .then(() => res.json({ ok: true }))
      .catch(() => res.status(500).json({ error: 'Failed to record view' }));
  });

  app.post('/api/analytics/event', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const verified = store.verifySessionToken(cookies[ADMIN_COOKIE_NAME]);
    if (verified.valid) {
      res.json({ ok: true, ignored: true });
      return;
    }
    const { event, productIds } = (req.body || {}) as {
      event?: string;
      productIds?: unknown;
    };
    if (event !== 'cart_add' && event !== 'order_click') {
      res.status(400).json({ error: 'Invalid event' });
      return;
    }
    const ids = Array.isArray(productIds)
      ? productIds.filter((x): x is string => typeof x === 'string')
      : undefined;
    store
      .recordAnalyticsEvent(event, ids)
      .then(() => res.json({ ok: true }))
      .catch(() => res.status(500).json({ error: 'Failed to record event' }));
  });

  app.get('/api/admin/analytics', requireAdmin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ analytics: store.getAnalytics() });
  });

  app.get('/api/photo', (req, res) => {
    const rawId = typeof req.query.id === 'string' ? req.query.id : '';
    const photo = store.readUploadedPhoto(rawId);
    if (!photo) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(404).end('Not Found');
      return;
    }
    res.setHeader('Content-Type', photo.mimeType);
    res.setHeader('Content-Length', String(photo.buffer.length));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(photo.buffer);
  });

  app.post('/api/interest', (req, res) => {
    const { productId, type } = (req.body || {}) as {
      productId?: string;
      type?: 'fitting' | 'wishlist';
    };
    if (!productId || (type !== 'fitting' && type !== 'wishlist')) {
      res.status(400).json({ error: 'Invalid interest payload' });
      return;
    }
    store
      .recordInterest(productId, type)
      .then((interestStats) => res.json({ interestStats }))
      .catch(() => res.status(500).json({ error: 'Failed to save interest' }));
  });

  app.post('/api/orders', (req, res) => {
    const body = (req.body || {}) as Omit<LocalOrder, 'id' | 'status' | 'createdAtMs' | 'updatedAtMs'>;
    if (!body?.customerName || !body?.customerPhone || !Array.isArray(body?.items) || body.items.length === 0) {
      res.status(400).json({ error: 'Некорректные данные заказа.' });
      return;
    }
    store
      .createOrder(body)
      .then((order) => res.json({ order }))
      .catch(() => res.status(500).json({ error: 'Не удалось сохранить заказ.' }));
  });

  // --- Admin Auth API (HttpOnly Cookie + Scrypt + Server Lockout) ---
  app.get('/api/admin/me', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cookies = parseCookies(req.headers.cookie);
    const verified = store.verifySessionToken(cookies[ADMIN_COOKIE_NAME]);
    res.json({
      authenticated: verified.valid,
      username: verified.valid ? verified.username : undefined,
    });
  });

  app.post('/api/admin/login', (req, res) => {
    const { username, password, rememberMe } = (req.body || {}) as {
      username?: string;
      password?: string;
      rememberMe?: boolean;
    };
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const result = store.verifyAdminLogin(ip, username || '', password || '', Boolean(rememberMe));
    if (!result.ok) {
      const status = result.locked ? 429 : 401;
      res.status(status).json({
        success: false,
        error: result.error,
        locked: result.locked,
        remainingAttempts: result.remainingAttempts,
        remainingSeconds: result.remainingSeconds,
      });
      return;
    }
    setSessionCookie(req, res, result.token, result.ttlMs);
    res.json({
      success: true,
      username: result.username,
      remainingAttempts: 5,
      remainingSeconds: 0,
    });
  });

  app.post('/api/admin/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post('/api/admin/change-password', requireAdmin, (req: AuthenticatedRequest, res) => {
    const { newPassword } = (req.body || {}) as { newPassword?: string };
    store
      .changePassword(req.adminUser!.username, newPassword || '')
      .then(({ token, ttlMs }) => {
        setSessionCookie(req, res, token, ttlMs);
        res.json({ success: true });
      })
      .catch((err) => {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Ошибка смены пароля' });
      });
  });

  // --- Admin Catalog Mutations ---
  app.post('/api/upload-image', requireAdmin, (req, res) => {
    const { dataUrl } = (req.body || {}) as { dataUrl?: string };
    try {
      const saved = store.saveUploadedDataUrl(dataUrl || '');
      res.json({ uploaded: true, id: saved.id, url: saved.url });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed' });
    }
  });

  app.post('/api/admin/product', requireAdmin, (req, res) => {
    const body = (req.body || {}) as { productId?: string; product?: Omit<LocalProduct, 'id'> };
    if (!body?.productId || !body?.product) {
      res.status(400).json({ error: 'Некорректные данные товара.' });
      return;
    }
    store
      .saveProduct({ productId: body.productId, product: body.product })
      .then((result) => res.json(result))
      .catch((err) => res.status(400).json({ error: err instanceof Error ? err.message : 'Save failed' }));
  });

  app.post('/api/admin/product-status', requireAdmin, (req, res) => {
    const { productId, status } = (req.body || {}) as {
      productId?: string;
      status?: 'draft' | 'published';
    };
    if (!productId || (status !== 'draft' && status !== 'published')) {
      res.status(400).json({ error: 'Invalid status payload' });
      return;
    }
    store
      .setProductStatus(productId, status)
      .then((result) => res.json(result))
      .catch((err) => res.status(400).json({ error: err instanceof Error ? err.message : 'Update failed' }));
  });

  app.post('/api/admin/product-stock', requireAdmin, (req, res) => {
    const { productId, inStock } = (req.body || {}) as { productId?: string; inStock?: boolean };
    if (!productId || typeof inStock !== 'boolean') {
      res.status(400).json({ error: 'Invalid stock payload' });
      return;
    }
    store
      .setProductInStock(productId, inStock)
      .then((result) => res.json(result))
      .catch((err) => res.status(400).json({ error: err instanceof Error ? err.message : 'Update failed' }));
  });

  app.post('/api/admin/reset-stock', requireAdmin, (_req, res) => {
    store
      .resetAllStockOverrides()
      .then((result) => res.json(result))
      .catch(() => res.status(500).json({ error: 'Reset failed' }));
  });

  app.post('/api/admin/purge-products', requireAdmin, (req, res) => {
    const { productIds } = (req.body || {}) as { productIds?: string[] };
    if (!Array.isArray(productIds) || productIds.length === 0) {
      res.status(400).json({ error: 'Empty productIds' });
      return;
    }
    store
      .purgeProducts(productIds)
      .then((result) => res.json(result))
      .catch(() => res.status(500).json({ error: 'Purge failed' }));
  });

  app.post('/api/admin/hero', requireAdmin, (req, res) => {
    const { patch } = (req.body || {}) as { patch?: Record<string, unknown> };
    if (!patch || typeof patch !== 'object') {
      res.status(400).json({ error: 'Invalid hero payload' });
      return;
    }
    store
      .updateHeroSettings(patch)
      .then((result) => res.json(result))
      .catch((err) => res.status(400).json({ error: err instanceof Error ? err.message : 'Save failed' }));
  });

  app.post('/api/admin/hero-reset', requireAdmin, (_req, res) => {
    store
      .resetHeroSettings()
      .then((result) => res.json(result))
      .catch(() => res.status(500).json({ error: 'Reset failed' }));
  });

  app.post('/api/admin/catalog-order', requireAdmin, (req, res) => {
    const { orderIds } = (req.body || {}) as { orderIds?: string[] };
    if (!Array.isArray(orderIds)) {
      res.status(400).json({ error: 'Invalid catalog order payload' });
      return;
    }
    store
      .setCatalogOrder(orderIds)
      .then((result) => res.json(result))
      .catch((err) => res.status(400).json({ error: err instanceof Error ? err.message : 'Save failed' }));
  });

  app.post('/api/admin/promo', requireAdmin, (req, res) => {
    const { patch } = (req.body || {}) as { patch?: Record<string, unknown> };
    if (!patch || typeof patch !== 'object') {
      res.status(400).json({ error: 'Invalid promo payload' });
      return;
    }
    store
      .updatePromoSettings(patch)
      .then((result) => res.json(result))
      .catch(() => res.status(500).json({ error: 'Save failed' }));
  });

  app.post('/api/admin/promo-reset', requireAdmin, (_req, res) => {
    store
      .resetPromoSettings()
      .then((result) => res.json(result))
      .catch(() => res.status(500).json({ error: 'Reset failed' }));
  });

  app.post('/api/admin/sale', requireAdmin, (req, res) => {
    const { patch } = (req.body || {}) as { patch?: Record<string, unknown> };
    if (!patch || typeof patch !== 'object') {
      res.status(400).json({ error: 'Invalid sale payload' });
      return;
    }
    store
      .updateSaleSettings(patch)
      .then((result) => res.json(result))
      .catch(() => res.status(500).json({ error: 'Save failed' }));
  });

  app.post('/api/admin/sale-reset', requireAdmin, (_req, res) => {
    store
      .resetSaleSettings()
      .then((result) => res.json(result))
      .catch(() => res.status(500).json({ error: 'Reset failed' }));
  });

  app.post('/api/admin/import-drafts', requireAdmin, (req, res) => {
    const { drafts } = (req.body || {}) as {
      drafts?: Array<{ id: string; product: Omit<LocalProduct, 'id'> }>;
    };
    if (!Array.isArray(drafts)) {
      res.status(400).json({ error: 'Invalid drafts' });
      return;
    }
    store
      .importDrafts(drafts)
      .then((result) => res.json(result))
      .catch(() => res.status(500).json({ error: 'Import failed' }));
  });

  app.get('/api/admin/orders', requireAdmin, (_req, res) => {
    res.json({ orders: store.getOrders() });
  });

  app.post('/api/admin/order-status', requireAdmin, (req, res) => {
    const { orderId, status } = (req.body || {}) as { orderId?: string; status?: LocalOrder['status'] };
    if (!orderId || !status) {
      res.status(400).json({ error: 'Invalid payload' });
      return;
    }
    store
      .updateOrderStatus(orderId, status)
      .then((order) => (order ? res.json({ order }) : res.status(404).json({ error: 'Not found' })))
      .catch(() => res.status(500).json({ error: 'Failed to update order' }));
  });

  app.post('/api/vk/import', requireAdmin, async (req, res) => {
    const body = (req.body || {}) as { albumId?: string };
    const rawInput = typeof body.albumId === 'string' ? body.albumId : '';

    if (isVkAlbumsListUrl(rawInput)) {
      res.status(400).json({
        error:
          'Вы вставили ссылку на общий список альбомов (albums-...). Откройте конкретный альбом в ВК (например, vk.ru/album-139575762_241285866) и вставьте его ссылку или ID (241285866).',
      });
      return;
    }

    const parsed = parseVkAlbumInput(rawInput, DEFAULT_VK_OWNER_ID);
    if (!parsed) {
      res.status(400).json({
        error:
          'Укажите ID альбома ВК (например, 241285866 или ссылку vk.ru/album-139575762_241285866).',
      });
      return;
    }

    const { images, total } = await fetchPublicVkAlbumImages(parsed.ownerId, parsed.albumId, 50);

    if (images.length === 0) {
      res.status(404).json({
        error:
          'В открытом доступе фотографии этого альбома не найдены. Убедитесь, что альбом публичный и ID указан верно.',
      });
      return;
    }

    res.json({ images, total });
  });

  app.get('/api/download-image', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const rawName = typeof req.query.name === 'string' ? req.query.name.trim() : 'lavka-zombie-photo.jpg';
    const safeFilename =
      rawName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'lavka-zombie-photo.jpg';

    if (!rawUrl || rawUrl.length > 1000) {
      res.status(400).json({ error: 'Некорректная ссылка на фото.' });
      return;
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      res.status(400).json({ error: 'Некорректный URL изображения.' });
      return;
    }

    if (parsedUrl.protocol !== 'https:' || isPrivateOrLocalHost(parsedUrl.hostname)) {
      res.status(400).json({ error: 'Доступ к указанному адресу запрещён.' });
      return;
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(parsedUrl.toString(), { signal: controller.signal });
      clearTimeout(timer);

      if (!upstream.ok) {
        res.status(502).json({ error: 'Не удалось скачать изображение.' });
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      if (!contentType.startsWith('image/')) {
        res.status(400).json({ error: 'Ссылка не ведёт на изображение.' });
        return;
      }

      const buffer = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
      res.send(buffer);
    } catch {
      res.status(504).json({ error: 'Превышено время ожидания при загрузке фото.' });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const indexPath = path.join(distPath, 'index.html');
    let cachedIndexTemplate: string | null = null;

    app.use(
      express.static(distPath, {
        index: false,
        maxAge: '7d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html') || filePath.endsWith('.json')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      if (!cachedIndexTemplate && fs.existsSync(indexPath)) {
        cachedIndexTemplate = fs.readFileSync(indexPath, 'utf8');
      }
      if (!cachedIndexTemplate) {
        res.status(404).end('Not Found');
        return;
      }
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(
        injectSeoMetaIntoHtml(
          cachedIndexTemplate,
          req.originalUrl || req.url,
          getSeoInStockMap(),
          'https://lavkazombie.by',
          getSeoHeroBanner()
        )
      );
    });
  }

  // ISPmanager supports either Unix socket (`process.env.SOCKET`) or TCP port (`process.env.PORT`)
  const socketPath =
    process.env.SOCKET?.trim() ||
    (typeof process.env.PORT === 'string' &&
    (process.env.PORT.startsWith('/') || process.env.PORT.endsWith('.sock'))
      ? process.env.PORT.trim()
      : '');

  if (socketPath) {
    if (fs.existsSync(socketPath)) {
      try {
        fs.unlinkSync(socketPath);
      } catch {}
    }
    app.listen(socketPath, () => {
      try {
        fs.chmodSync(socketPath, 0o660);
      } catch {}
      console.log(`Lavka Zombie server listening on Unix socket: ${socketPath}`);
    });
  } else {
    const port = Number(process.env.PORT) || 3000;
    const host = process.env.INSTANCE_HOST || '0.0.0.0';
    app.listen(port, host, () => {
      console.log(`Lavka Zombie server listening on http://${host}:${port}`);
    });
  }
}

createServer().catch((err) => {
  console.error('Failed to start Lavka Zombie server:', err);
  process.exit(1);
});
