import type { ProductCategory, ProductMeasurements, ProductSize } from '../types/store';
import { SCHEMA_LIMITS } from '../types/store';
import { sanitizeMeasurements } from './storeLogic';

export const AI_DROP_MASTER_PROMPT = `Ты — ассистент винтажного магазина «Лавка Зомби» (Минск).
Я прикреплю фото вещей (картинками или одним многостраничным PDF).
В PDF: 1 страница = 1 фото, в левом верхнем углу кадра напечатан его точный номер (#1, #2...). Используй именно его в "photos". Если фото отправлены картинками — нумеруй по порядку с 1.
Несколько фото одной вещи объединяй в один объект ("photos":[1,2]).

ВЕРНИ ТОЛЬКО компактный валидный JSON-массив строго внутри ОДНОГО цельного блока \`\`\`json ... \`\`\` от [ до ] без разрыва и без комментариев до или после (чтобы 40–80 вещей поместились в один ответ, пиши максимально кратко и без пустых полей).

Формат элемента:
{"title":"Тип + Бренд","category":"...","sizes":["L"],"price":90,"photos":[1]}

Правила:
1. Если на самом фото есть текстовая подпись (название, SIZE, цена BYN) — бери название, размер и цену в BYN точно с неё. Если указан промежуточный размер (XS-S, S-M, M-L, L-XL, XL-XXL) — пиши его точно через дефис в одну строку, например ["M-L"], НЕ округляй до L и НЕ разделяй на ["M","L"]. Для джинсов и брюк (pants) размер пиши в формате W без пробелов и без слова "пояс", например ["W28"], ["W30"], ["W32"], ["W34"], ["W36"], ["W38"] (если на фото указан только буквенный размер — пиши его).
2. title — СТРОГО 2–4 слова по формуле «Тип вещи + Бренд» (до 40 символов):
   - Верно: "Куртка The North Face", "Комбинезон Snow Kool", "Флис Kappa", "Шапка Nike", "Перчатки Vintage".
   - Неверно: "Snow Kool горнолыжный комбинезон бордово-оранжевый", "Nike полосатая вязаная шапка" (не ставь бренд раньше типа, НЕ пиши цвета, материал или цену в title). Если бренда нет — пиши "Vintage" или "NN".
3. category — строго одно из 10 значений: "jackets" (куртки, ветровки, пуховики, жилетки, бомберы, коучи), "shirts" (рубашки, гавайки), "tshirts" (майки, поло, футболки), "hoodies" (худи, зипки, свитшоты, свитеры, флиски, лонгсливы, олимпийки, мастерки), "pants" (джинсы, брюки, карго — размер W, напр. "W32"), "shorts" (шорты), "ski" (горнолыжные куртки, штаны, комбезы), "sport_pants" (спортштаны, джоггеры), "shoes" (кроссовки, обувь — размер числом EU, напр. "42"), "accessories" (сумки, кепки, шапки, перчатки, очки, ремни).
4. price — целое число в BYN кратное 5 (если нет на фото: аксессуар 25–55, майка/рубашка/свитшот/штаны 45–110, куртка/комбез/обувь 90–250).
5. Поля "description", "condition", "era" НЕ пиши и не придумывай. Поле "measurements":{"length":"","width":"","sleeve":""} добавляй ТОЛЬКО если замеры реально напечатаны на фото.`;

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
      const upper = s
        .toUpperCase()
        .replace(/\s*-\s*/g, '-')
        .replace(/\s+/g, ' ')
        .trim();
      if (upper === 'ONESIZE' || upper === 'OS' || upper === 'ЕДИНЫЙ') return 'ONE SIZE';
      if (category === 'shoes') {
        const num = upper.match(/\d{2}/);
        return num ? num[0] : upper;
      }
      if (category === 'pants') {
        const wMatch = upper.match(/^W\s*(\d{2})\b/);
        if (wMatch) return `W${wMatch[1]}`;
        const bareWaist = upper.match(/^(\d{2})(?:\s*(?:ПОЯС|WAIST|X\s*\d{2}))?$/);
        if (bareWaist) {
          const n = parseInt(bareWaist[1], 10);
          if (n >= 24 && n <= 50) return `W${n}`;
        }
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

function normalizeJsonNoise(text: string): string {
  return text.replace(/,\s*([}\]])/g, '$1');
}

function tryParseJsonFragment(raw: string): unknown | undefined {
  try {
    return JSON.parse(raw);
  } catch {
    try {
      return JSON.parse(normalizeJsonNoise(raw));
    } catch {
      return undefined;
    }
  }
}

function unwrapItemsList(parsed: unknown): unknown[] {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items;
    if (Array.isArray(obj.products)) return obj.products;
    return [obj];
  }
  return [];
}

function cleanLlmUiNoise(text: string): string {
  return text
    .replace(/```(?:json)?/gi, '')
    .replace(
      /^[ \t]*(?:Используйте код с осторожностью\.?|Use code with caution\.?|Копировать код|Copy code)[ \t]*$/gim,
      ''
    )
    .trim();
}

function isLikelyAiDropItem(obj: Record<string, unknown>): boolean {
  return (
    'title' in obj ||
    'name' in obj ||
    'category' in obj ||
    'price' in obj ||
    'photos' in obj ||
    'photo' in obj
  );
}

/**
 * Recovers complete JSON objects even when an LLM reply is truncated mid-stream,
 * splits one JSON object across a closed markdown fence ("Используйте код с осторожностью."),
 * has multiple ```json blocks ("Continue"), or starts mid-object in a pasted second half.
 */
function extractJsonItemsRecoverably(rawText: string): { items: unknown[]; wasTruncated: boolean } {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Вставьте ответ от нейросети (JSON-код).');
  }

  // 1. Collect all complete ```json ... ``` blocks if present and valid (with no un-fenced continuation after them)
  const fenceMatches = Array.from(trimmed.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi));
  if (fenceMatches.length > 0) {
    const combinedFromFences: unknown[] = [];
    let allFencesValid = true;
    for (const m of fenceMatches) {
      const parsed = tryParseJsonFragment((m[1] || '').trim());
      if (parsed === undefined) {
        allFencesValid = false;
        break;
      }
      combinedFromFences.push(...unwrapItemsList(parsed));
    }
    const lastFence = fenceMatches[fenceMatches.length - 1];
    const trailingAfterLastFence = cleanLlmUiNoise(
      trimmed.slice((lastFence.index ?? 0) + lastFence[0].length)
    );
    if (
      allFencesValid &&
      combinedFromFences.length > 0 &&
      !/[{[\]"}]/.test(trailingAfterLastFence)
    ) {
      return { items: combinedFromFences, wasTruncated: false };
    }
  }

  // 2. Direct parse after stripping markdown fences & Gemini/ChatGPT UI labels ("Используйте код с осторожностью.")
  const cleaned = cleanLlmUiNoise(trimmed);
  const direct = tryParseJsonFragment(cleaned);
  if (direct !== undefined) {
    return { items: unwrapItemsList(direct), wasTruncated: false };
  }

  // 3. Balanced top-level object scanner (survives truncated head/tail and multi-part "Continue" pastes)
  const unwrapped = cleaned.replace(/^\s*\{\s*"(?:items|products)"\s*:\s*/i, '');
  const recovered: unknown[] = [];
  let firstAcceptedObjStart = -1;
  let lastAcceptedObjEnd = -1;
  let inString = false;
  let escaped = false;
  let objDepth = 0;
  let objStart = -1;

  for (let i = 0; i < unwrapped.length; i++) {
    const ch = unwrapped[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      continue;
    }

    if (ch === '{') {
      if (objDepth === 0) objStart = i;
      objDepth++;
    } else if (ch === '}') {
      if (objDepth > 0) {
        objDepth--;
        if (objDepth === 0 && objStart !== -1) {
          const slice = unwrapped.slice(objStart, i + 1);
          const parsedObj = tryParseJsonFragment(slice);
          if (
            parsedObj &&
            typeof parsedObj === 'object' &&
            !Array.isArray(parsedObj) &&
            isLikelyAiDropItem(parsedObj as Record<string, unknown>)
          ) {
            if (firstAcceptedObjStart === -1) firstAcceptedObjStart = objStart;
            lastAcceptedObjEnd = i + 1;
            recovered.push(parsedObj);
          }
          objStart = -1;
        }
      }
    }
  }

  if (recovered.length === 0) {
    throw new Error('JSON повреждён или обрезан в самом начале. Попросите нейросеть повторить вывод.');
  }

  const headBeforeFirstObj = unwrapped.slice(0, firstAcceptedObjStart).trim();
  const tailAfterLastObj = unwrapped.slice(lastAcceptedObjEnd).trim();
  const headWasCut = headBeforeFirstObj.length > 0 && !/^[\[\s,]*$/.test(headBeforeFirstObj);
  const tailWasCut = objDepth > 0 || inString || (tailAfterLastObj.length > 0 && !/^[\]\s,]*$/.test(tailAfterLastObj));
  return { items: recovered, wasTruncated: headWasCut || tailWasCut };
}

export interface ParsedAiDropResult {
  drafts: ParsedAiDropDraft[];
  wasTruncated: boolean;
}

export function parseAiDropJsonDetailed(
  rawText: string,
  attachedPhotoCount = 0
): ParsedAiDropResult {
  const { items: rawList, wasTruncated } = extractJsonItemsRecoverably(rawText);

  if (rawList.length === 0) {
    throw new Error('Список товаров в JSON пуст.');
  }

  const drafts = rawList.map((entry, idx) => {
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
    const condition = '';
    const description = '';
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
      condition,
      description,
      ...(measurements ? { measurements } : {}),
      photoIndices: photoIndices.slice(0, SCHEMA_LIMITS.productImagesMax),
      featured: Boolean(item.featured),
    };
  });

  return { drafts, wasTruncated };
}

export function parseAiDropJson(
  rawText: string,
  attachedPhotoCount = 0
): ParsedAiDropDraft[] {
  return parseAiDropJsonDetailed(rawText, attachedPhotoCount).drafts;
}
