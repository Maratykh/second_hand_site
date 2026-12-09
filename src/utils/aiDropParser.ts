import type { ProductCategory, ProductMeasurements, ProductSize } from '../types/store';
import { SCHEMA_LIMITS } from '../types/store';
import { sanitizeMeasurements } from './storeLogic';

export const AI_DROP_MASTER_PROMPT = `Ты — ассистент магазина винтажной и архивной одежды «Лавка Зомби» (Минск).
Я прикреплю фотографии вещей (напрямую или внутри многостраничного PDF-файла).
Если фото прикреплены в PDF: каждая страница = 1 фото, и в левом верхнем углу каждого кадра напечатан его точный номер (#1, #2, #3...). Всегда используй именно этот номер в поле "photos". Если фото отправлены картинками — нумеруй строго по порядку отправки начиная с 1.
Если несколько фото относятся к ОДНОЙ и той же вещи (например, спереди, сзади, бирка) — объедини их номера в один объект ("photos": [1, 2]). Если на фото разные вещи — сделай отдельный объект на каждую вещь.

ТВОЯ ЗАДАЧА: вернуть ТОЛЬКО валидный JSON-массив внутри одного блока \`\`\`json ... \`\`\` без единого слова до или после него.

Строгая схема каждого объекта:
{
  "title": "Тип вещи + Бренд (коротко, 2-4 слова)",
  "category": "jackets | shirts | tshirts | hoodies | pants | shoes | accessories | shorts | ski | sport_pants",
  "sizes": ["S" или "M" или "L" или "XL" или "ONE SIZE" — для обуви EU строкой, например "42"],
  "price": 110,
  "era": "Винтаж / Y2K",
  "condition": "Отличное",
  "description": "1-2 коротких предложения по делу: цвет, фасон, материал или бирка, заметные нюансы если есть. Без воды и выдумок.",
  "measurements": {
    "length": "",
    "width": "",
    "sleeve": ""
  },
  "photos": [1],
  "featured": false
}

Правила заполнения:
1. title пиши СТРОГО в коротком стиле каталога: «Тип вещи + Бренд» (2–4 слова, до 45 символов):
   - Верно: "Куртка The North Face", "Комбинезон Snow Kool", "Флис Jack Wolfskin", "Свитшот Nike", "Джинсы Levi's", "Жилетка Puma", "Перчатки Vintage".
   - Неверно: "Snow Kool горнолыжный комбинезон бордово-оранжевый" (бренд не ставь перед типом вещи, не пиши цвета, материалы, пол, состояние и цену в название — цвета и детали указывай только в description).
   - Если бренд не читается или отсутствует, напиши "NN" или "Vintage" (например "Куртка NN", "Перчатки Vintage").
2. category выбирай СТРОГО из 10 значений:
   - "jackets" (куртки, ветровки, пуховики, жилетки, бомберы, плащи, коуч-куртки)
   - "shirts" (рубашки, гавайки, овершоты)
   - "tshirts" (майки, поло, футболки)
   - "hoodies" (верхняя одежда: худи, зипки, свитшоты, свитеры, флиски, лонгсливы, олимпийки, мастерки)
   - "pants" (джинсы, брюки, чиносы, карго)
   - "shorts" (шорты)
   - "ski" (горнолыжные куртки, штаны, комбинезоны, сноубордическая одежда)
   - "sport_pants" (спортивные штаны, треники, джоггеры)
   - "shoes" (кроссовки, кеды, ботинки)
   - "accessories" (сумки, рюкзаки, шапки, кепки, перчатки, очки, ремни, украшения)
3. price — целое число в BYN, кратное 5 (если цену не назвал я, ориентируйся: аксессуар/майка 25–55, свитшот/рубашка/штаны/флис 50–110, куртка/комбинезон/обувь 90–250).
4. era — ставь "Винтаж / Y2K" (уточняй "80-е", "90-е", "Y2K", только если это явно видно). condition — коротко "Отличное" или "Хорошее" (если виден дефект, напиши "Есть нюанс" и поясни в description).
5. measurements — заполняй (например "72 см"), ТОЛЬКО если замеры видны на фото или указаны в моей подписи, иначе оставляй пустыми "".
6. Отвечай ТОЛЬКО блоком \`\`\`json [ ... ] \`\`\`. Никаких комментариев.`;

export interface ParsedAiDropDraft {
  tempId: string;
  title: string;
  category: ProductCategory;
  subCategory?: string;
  sizes: ProductSize[];
  price: number;
  era: string;
  condition: string;
  description: string;
  measurements?: ProductMeasurements;
  photoIndices: number[]; // 1-based indices into attached files
  featured: boolean;
}

const VALID_CATEGORIES = new Set<ProductCategory>([
  'jackets',
  'shirts',
  'tshirts',
  'hoodies',
  'pants',
  'shoes',
  'accessories',
  'shorts',
  'ski',
  'sport_pants',
]);

const CATEGORY_ALIASES: Record<string, ProductCategory> = {
  jackets: 'jackets',
  jacket: 'jackets',
  outerwear: 'jackets',
  куртки: 'jackets',
  куртка: 'jackets',
  ветровка: 'jackets',
  бомбер: 'jackets',
  жилетка: 'jackets',
  коуч: 'jackets',
  shirts: 'shirts',
  shirt: 'shirts',
  рубашки: 'shirts',
  рубашка: 'shirts',
  tshirts: 'tshirts',
  tshirt: 'tshirts',
  tees: 'tshirts',
  tee: 'tshirts',
  футболки: 'tshirts',
  футболка: 'tshirts',
  майка: 'tshirts',
  майки: 'tshirts',
  поло: 'tshirts',
  hoodies: 'hoodies',
  hoodie: 'hoodies',
  sweatshirt: 'hoodies',
  longsleeve: 'hoodies',
  'верхняя одежда': 'hoodies',
  олимпийка: 'hoodies',
  олимпийки: 'hoodies',
  мастерка: 'hoodies',
  лонгслив: 'hoodies',
  лонгсливы: 'hoodies',
  худи: 'hoodies',
  свитшот: 'hoodies',
  свитшоты: 'hoodies',
  толстовка: 'hoodies',
  свитер: 'hoodies',
  pants: 'pants',
  jeans: 'pants',
  trousers: 'pants',
  джинсы: 'pants',
  брюки: 'pants',
  штаны: 'pants',
  shorts: 'shorts',
  шорты: 'shorts',
  sport_pants: 'sport_pants',
  sweatpants: 'sport_pants',
  joggers: 'sport_pants',
  'спортивные штаны': 'sport_pants',
  спортивки: 'sport_pants',
  треники: 'sport_pants',
  ski: 'ski',
  snowboard: 'ski',
  горнолыжные: 'ski',
  горнолыжная: 'ski',
  горнолыжный: 'ski',
  лыжные: 'ski',
  сноуборд: 'ski',
  shoes: 'shoes',
  shoe: 'shoes',
  sneakers: 'shoes',
  кроссовки: 'shoes',
  кеды: 'shoes',
  обувь: 'shoes',
  accessories: 'accessories',
  accessory: 'accessories',
  аксессуары: 'accessories',
  аксессуар: 'accessories',
  сумка: 'accessories',
  кепка: 'accessories',
  шапка: 'accessories',
  очки: 'accessories',
};

export function normalizeAiCategory(rawCategory: unknown, titleHint = ''): ProductCategory {
  const norm = String(rawCategory || '')
    .trim()
    .toLowerCase();
  if (VALID_CATEGORIES.has(norm as ProductCategory)) {
    return norm as ProductCategory;
  }
  if (CATEGORY_ALIASES[norm]) {
    return CATEGORY_ALIASES[norm];
  }
  for (const [alias, cat] of Object.entries(CATEGORY_ALIASES)) {
    if (norm.includes(alias)) return cat;
  }
  const titleLow = titleHint.toLowerCase();
  for (const [alias, cat] of Object.entries(CATEGORY_ALIASES)) {
    if (alias.length >= 4 && titleLow.includes(alias)) return cat;
  }
  return 'jackets';
}

export function normalizeAiSizes(rawSizes: unknown, category: ProductCategory): ProductSize[] {
  const tokens: string[] = [];
  if (Array.isArray(rawSizes)) {
    for (const entry of rawSizes) {
      for (const part of String(entry || '').split(/[,/|;]+/)) {
        const cleaned = part.trim();
        if (cleaned) tokens.push(cleaned);
      }
    }
  } else if (typeof rawSizes === 'string' && rawSizes.trim()) {
    for (const part of rawSizes.split(/[,/|;]+/)) {
      const cleaned = part.trim();
      if (cleaned) tokens.push(cleaned);
    }
  }

  const normalized = tokens
    .map((s) => {
      const upper = s.toUpperCase().replace(/\s+/g, ' ').trim();
      if (upper === 'ONESIZE' || upper === 'OS' || upper === 'ЕДИНЫЙ') return 'ONE SIZE';
      if (category === 'shoes') {
        const num = upper.match(/\d{2}/);
        return num ? num[0] : upper;
      }
      return upper;
    })
    .filter(Boolean)
    .slice(0, SCHEMA_LIMITS.productSizesMax);

  return normalized.length > 0 ? Array.from(new Set(normalized)) : ['ONE SIZE'];
}

export function normalizeAiPrice(rawPrice: unknown): number {
  if (typeof rawPrice === 'number' && Number.isFinite(rawPrice)) {
    return Math.max(0, Math.min(SCHEMA_LIMITS.productPriceMax, Math.round(rawPrice)));
  }
  const match = String(rawPrice || '').replace(/\s+/g, '').match(/\d+/);
  if (!match) return 0;
  return Math.max(0, Math.min(SCHEMA_LIMITS.productPriceMax, parseInt(match[0], 10) || 0));
}

function extractJsonCandidate(rawText: string): unknown {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Вставьте ответ от нейросети (JSON-код).');
  }

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenceMatch ? fenceMatch[1] : trimmed).trim();

  const tryParse = (text: string): unknown => {
    return JSON.parse(text);
  };

  try {
    return tryParse(candidate);
  } catch {
    // Strip noise before first '[' or '{' and after matching last ']' or '}'
    const firstBracket = candidate.indexOf('[');
    const firstBrace = candidate.indexOf('{');
    let start = -1;
    let end = -1;
    if (firstBracket !== -1 && (firstBrace === -1 || firstBracket < firstBrace)) {
      start = firstBracket;
      end = candidate.lastIndexOf(']');
    } else if (firstBrace !== -1) {
      start = firstBrace;
      end = candidate.lastIndexOf('}');
    }
    if (start === -1 || end <= start) {
      throw new Error('Не найден JSON-массив или объект в тексте ответа.');
    }
    const sliced = candidate.slice(start, end + 1);
    try {
      return tryParse(sliced);
    } catch {
      // Fix common LLM trailing commas before ] or }
      const cleaned = sliced.replace(/,\s*([}\]])/g, '$1');
      try {
        return tryParse(cleaned);
      } catch {
        throw new Error('JSON повреждён или обрезан. Попросите нейросеть повторить вывод строго целиком.');
      }
    }
  }
}

export function parseAiDropJson(
  rawText: string,
  attachedPhotoCount = 0
): ParsedAiDropDraft[] {
  const parsed = extractJsonCandidate(rawText);

  let rawList: unknown[];
  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.items)) rawList = obj.items;
    else if (Array.isArray(obj.products)) rawList = obj.products;
    else rawList = [obj];
  } else {
    throw new Error('Ожидался JSON-объект или массив товаров.');
  }

  if (rawList.length === 0) {
    throw new Error('Список товаров в JSON пуст.');
  }

  return rawList.map((entry, idx) => {
    const item = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const title = String(item.title || item.name || '')
      .trim()
      .slice(0, SCHEMA_LIMITS.productTitleMax);
    const category = normalizeAiCategory(item.category, title);
    const sizes = normalizeAiSizes(item.sizes ?? item.size, category);
    const price = normalizeAiPrice(item.price);
    const era = String(item.era || 'Винтаж / Y2K')
      .trim()
      .slice(0, SCHEMA_LIMITS.productEraMax);
    const condition = String(item.condition || '9/10 — Отличное винтажное')
      .trim()
      .slice(0, SCHEMA_LIMITS.productConditionMax);
    const description = String(item.description || '')
      .trim()
      .slice(0, SCHEMA_LIMITS.productDescMax);
    const measurements = sanitizeMeasurements(
      item.measurements && typeof item.measurements === 'object'
        ? (item.measurements as ProductMeasurements)
        : undefined
    );

    const rawPhotos = item.photos ?? item.photoIndices ?? item.photo ?? item.photoIndex ?? item.images;
    const rawIndices: number[] = [];
    if (Array.isArray(rawPhotos)) {
      for (const v of rawPhotos) {
        const n = typeof v === 'number' ? Math.trunc(v) : parseInt(String(v), 10);
        if (Number.isFinite(n) && n >= 1) rawIndices.push(n);
      }
    } else if (typeof rawPhotos === 'number' || typeof rawPhotos === 'string') {
      const n = parseInt(String(rawPhotos), 10);
      if (Number.isFinite(n) && n >= 1) rawIndices.push(n);
    }

    let photoIndices = Array.from(new Set(rawIndices));
    if (attachedPhotoCount > 0) {
      photoIndices = photoIndices.filter((n) => n >= 1 && n <= attachedPhotoCount);
      if (photoIndices.length === 0 && idx + 1 <= attachedPhotoCount) {
        photoIndices = [idx + 1];
      }
    } else if (photoIndices.length === 0) {
      photoIndices = [idx + 1];
    }

    return {
      tempId: `ai_${idx}_${Math.random().toString(36).slice(2, 7)}`,
      title: title || `Новая позиция #${idx + 1}`,
      category,
      sizes,
      price,
      era: era || 'Винтаж / Y2K',
      condition: condition || 'Отличное селективное',
      description,
      ...(measurements ? { measurements } : {}),
      photoIndices: photoIndices.slice(0, SCHEMA_LIMITS.productImagesMax),
      featured: Boolean(item.featured),
    };
  });
}
