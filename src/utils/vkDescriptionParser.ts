import type { ProductCategory, ProductMeasurements, ProductSize } from '../types/store';

export interface ParsedVkItem {
  title: string;
  price: number;
  size: ProductSize;
  category: ProductCategory;
  description: string;
  image: string;
  measurements?: ProductMeasurements;
}

export function parseVkItemDescription(
  text: string,
  defaultCategory: ProductCategory = 'hoodies'
): {
  title: string;
  price: number;
  size: ProductSize;
  category: ProductCategory;
  measurements?: ProductMeasurements;
} {
  // Normalize HTML line breaks and entities
  const clean = (text || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/&#\d+;/g, '')
    .trim();

  const lines = clean.split('\n').map((l) => l.trim()).filter(Boolean);
  let title = '';
  let price = 0;
  let size: ProductSize = 'M';
  let category: ProductCategory = defaultCategory;
  const measurements: ProductMeasurements = {};

  for (const line of lines) {
    // Title is usually the first line with real text that is not price/size/links/promo
    if (
      !title &&
      !line.startsWith('👉') &&
      !line.startsWith('http') &&
      !line.startsWith('📌') &&
      !/^(цена|размер|price|size|замеры)/i.test(line)
    ) {
      title = line.replace(/^[•*\-\s]+/, '').slice(0, 100);
    }

    // Price
    const priceMatch = line.match(/(?:цена|price)[:\s]*(\d+)/i);
    if (priceMatch) {
      price = parseInt(priceMatch[1], 10);
    }

    // Size (prioritize intermediate ranges and longer tokens like XXS/XS/XXL before single S/M/L)
    const sizeMatch = line.match(/(?:[рp]азмер[ыа]?|size)(?:\s*\([^)]*\))?[:\s-]*([^\n]+)/i);
    if (sizeMatch) {
      const raw = sizeMatch[1].trim().toUpperCase().replace(/\s+/g, ' ');
      const compactRange = raw.replace(/\s*([-/])\s*/g, '$1');
      if (raw === 'OS' || raw === 'ONE-SIZE' || raw.includes('ONE SIZE') || /\bOS\b/.test(raw)) {
        size = 'ONE SIZE';
      } else if (/(?:^|\b)XS[-/]S\b/.test(compactRange)) {
        size = 'XS-S';
      } else if (/(?:^|\b)S[-/]M\b/.test(compactRange)) {
        size = 'S-M';
      } else if (/(?:^|\b)M[-/]L\b/.test(compactRange)) {
        size = 'M-L';
      } else if (/(?:^|\b)L[-/]XL\b/.test(compactRange)) {
        size = 'L-XL';
      } else if (/(?:^|\b)XL[-/]XXL\b/.test(compactRange)) {
        size = 'XL-XXL';
      } else if (/\bXXL\b/.test(raw) || raw.includes('XXL')) {
        size = 'XXL';
      } else if (/\bXXS\b/.test(raw) || /\bXS\b/.test(raw)) {
        size = 'XS';
      } else if (/\bXL\b/.test(raw)) {
        size = 'XL';
      } else if (/\bL\b/.test(raw)) {
        size = 'L';
      } else if (/\bM\b/.test(raw) || raw === 'М' || /^М\b/.test(raw)) {
        size = 'M';
      } else if (/\bS\b/.test(raw)) {
        size = 'S';
      }
    }

    // Measurements
    const chestMatch = line.match(/(?:полуобхват груди|грудь|ширина)[:\s\-]*(\d+)\s*см/i);
    if (chestMatch) measurements.width = `${chestMatch[1]} см`;

    const lengthMatch = line.match(/(?:длина)[:\s\-]*(\d+)\s*см/i);
    if (lengthMatch) measurements.length = `${lengthMatch[1]} см`;

    const sleeveMatch = line.match(/(?:рукав)[:\s\-]*(\d+)\s*см/i);
    if (sleeveMatch) measurements.sleeve = `${sleeveMatch[1]} см`;
  }

  if (!title) {
    title = 'Винтажная позиция';
  }

  const lowerText = (title + ' ' + clean).toLowerCase();
  if (/горнолыж|лыжн|сноуборд|snowboard|\bski\b/i.test(lowerText)) {
    category = 'ski';
  } else if (/кроссов|кеды|обувь|ботинк|тапки|сланцы|сникеры|sneakers|boots/i.test(lowerText)) {
    category = 'shoes';
  } else if (/рубашк|гавайск|шведка/i.test(lowerText) && !/куртка-рубашка/i.test(lowerText)) {
    category = 'shirts';
  } else if (/шопер|шоппер|рюкзак|сумк|очки|кольцо|кепи|кепк|шапк|ушанк|баф|бафф|buff|снуд|шарф|перчатк|варежк|носки|повязк|ремень|кошел|брелок|карабин|аксессуар|браслет|значок/i.test(lowerText)) {
    category = 'accessories';
  } else if (/лонгслив|long\s*sleeve|свитшот|худи|байк|толстовк|кардиган|кофт|флис|олимпийк|мастерк|джемпер|пуловер|водолазк/i.test(lowerText)) {
    category = 'hoodies';
  } else if (/куртк|косух|ветровк|бомбер|пуховик|пальто|плащ|жилет|анорак|коуч|coach/i.test(lowerText)) {
    category = 'jackets';
  } else if (/футболк|майк|поло|джерзи|jersey/i.test(lowerText)) {
    category = 'tshirts';
  } else if (/шорт|\bshorts?\b/i.test(lowerText)) {
    category = 'shorts';
  } else if (/спортивные\s*штан|спортивки|треник|sweatpant|jogger|track\s*pant/i.test(lowerText)) {
    category = 'sport_pants';
  } else if (/джинс|брюк|штаны|карго/i.test(lowerText)) {
    category = 'pants';
  }

  return {
    title,
    price,
    size,
    category,
    measurements: Object.keys(measurements).length > 0 ? measurements : undefined,
  };
}
