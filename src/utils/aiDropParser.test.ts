import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AI_DROP_MASTER_PROMPT,
  normalizeAiCategory,
  normalizeAiPrice,
  normalizeAiSizes,
  parseAiDropJson,
  parseAiDropJsonDetailed,
} from './aiDropParser.ts';

test('parseAiDropJson extracts markdown fenced JSON array and maps photos by 1-based index', () => {
  const aiReply = `Конечно, вот ваш JSON:\n\`\`\`json
  [
    {
      "title": "Carhartt Detroit Jacket Brown",
      "category": "куртки",
      "sizes": ["L"],
      "price": "195 BYN",
      "era": "90-е",
      "condition": "9/10",
      "description": "Плотный канвас, вельветовый воротник.",
      "measurements": { "length": "68 см", "width": "61 см" },
      "photos": [1, 2],
      "featured": false,
    },
    {
      "title": "Nike Vintage Cap",
      "category": "accessories",
      "size": "ONE SIZE",
      "price": 45,
      "photos": [3]
    }
  ]
  \`\`\``;

  const parsed = parseAiDropJson(aiReply, 3);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].category, 'jackets');
  assert.equal(parsed[0].price, 195);
  assert.deepEqual(parsed[0].sizes, ['L']);
  assert.deepEqual(parsed[0].photoIndices, [1, 2]);
  assert.equal(parsed[0].measurements?.length, '68 см');
  assert.equal(parsed[0].description, '');
  assert.equal(parsed[0].condition, '');
  assert.equal(parsed[1].category, 'accessories');
  assert.deepEqual(parsed[1].sizes, ['ONE SIZE']);
  assert.deepEqual(parsed[1].photoIndices, [3]);
});

test('parseAiDropJson handles single JSON object and fallback photo pairing', () => {
  const single = JSON.stringify({
    title: 'Asics Gel-Kayano 14',
    category: 'Кроссовки',
    sizes: ['42 EU'],
    price: 220,
  });
  const parsed = parseAiDropJson(single, 2);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].category, 'shoes');
  assert.deepEqual(parsed[0].sizes, ['42']);
  assert.deepEqual(parsed[0].photoIndices, [1]);
});

test('normalize helpers and master prompt cover all valid category keys', () => {
  assert.equal(normalizeAiCategory('hoodies'), 'hoodies');
  assert.equal(normalizeAiCategory('Джинсы и брюки'), 'pants');
  assert.equal(normalizeAiPrice('140 BYN'), 140);
  assert.deepEqual(normalizeAiSizes('M / L', 'shirts'), ['M', 'L']);
  assert.deepEqual(normalizeAiSizes('M - L', 'jackets'), ['M-L']);
  assert.deepEqual(normalizeAiSizes(['S-M'], 'hoodies'), ['S-M']);
  assert.deepEqual(normalizeAiSizes(['XS - S', 'L - XL', 'XL - XXL'], 'jackets'), [
    'XS-S',
    'L-XL',
    'XL-XXL',
  ]);
  assert.deepEqual(normalizeAiSizes('W 34 (пояс)', 'pants'), ['W34']);
  assert.deepEqual(normalizeAiSizes(['32', 'w28'], 'pants'), ['W32', 'W28']);
  assert.deepEqual(normalizeAiSizes(['M'], 'pants'), ['M']);
  assert.ok(AI_DROP_MASTER_PROMPT.includes('W32'));
  for (const key of ['jackets', 'shirts', 'tshirts', 'hoodies', 'pants', 'shoes', 'accessories']) {
    assert.ok(AI_DROP_MASTER_PROMPT.includes(key));
  }
});

test('parseAiDropJsonDetailed recovers completed cards from truncated JSON and multiple Continue blocks', () => {
  const truncatedReply = `\`\`\`json
  [
    {"title":"Шапка Nike","category":"accessories","sizes":["ONE SIZE"],"price":30,"photos":[1]},
    {"title":"Худи Adidas","category":"hoodies","sizes":["L"],"price":75,"photos":[2]},
    {"title":"Куртка Columbia","category":"jackets","sizes":["XL"],"price":14`;

  const recoveredTruncated = parseAiDropJsonDetailed(truncatedReply, 3);
  assert.equal(recoveredTruncated.wasTruncated, true);
  assert.equal(recoveredTruncated.drafts.length, 2);
  assert.equal(recoveredTruncated.drafts[0].title, 'Шапка Nike');
  assert.equal(recoveredTruncated.drafts[1].title, 'Худи Adidas');

  const twoBlocksReply = `\`\`\`json
  [{"title":"Шапка Nike","category":"accessories","sizes":["ONE SIZE"],"price":30,"photos":[1]}]
  \`\`\`
  Продолжаю:
  \`\`\`json
  [{"title":"Флис Kappa","category":"hoodies","sizes":["L"],"price":60,"photos":[2]}]
  \`\`\``;
  const combined = parseAiDropJsonDetailed(twoBlocksReply, 2);
  assert.equal(combined.wasTruncated, false);
  assert.equal(combined.drafts.length, 2);
  assert.equal(combined.drafts[1].title, 'Флис Kappa');
});

test('parseAiDropJsonDetailed heals Gemini mid-object code-block splits and ignores orphan measurements', () => {
  const geminiSplitFullReply = `\`\`\`json
[
  {
    "title": "Комбинезон Retro",
    "category": "ski",
    "sizes": ["M"],
    "price": 155,
    "era": "90-e",
\`\`\`
Используйте код с осторожностью.
    "condition": "Отличное",
    "description": "Яркий винтажный комбез.",
    "measurements": {"length": "", "width": "", "sleeve": ""},
    "photos": [1],
    "featured": false
  },
  {
    "title": "Комбинезон SPL",
    "category": "ski",
    "sizes": ["L"],
    "price": 165,
    "photos": [2]
  }
]`;

  const healed = parseAiDropJsonDetailed(geminiSplitFullReply, 2);
  assert.equal(healed.wasTruncated, false);
  assert.equal(healed.drafts.length, 2);
  assert.equal(healed.drafts[0].title, 'Комбинезон Retro');
  assert.equal(healed.drafts[1].title, 'Комбинезон SPL');

  const geminiSecondHalfOnly = `
    "condition": "Отличное",
    "description": "Яркий винтажный комбез.",
    "measurements": {"length": "", "width": "", "sleeve": ""},
    "photos": [1],
    "featured": false
  },
  {
    "title": "Комбинезон SPL",
    "category": "ski",
    "sizes": ["L"],
    "price": 165,
    "photos": [2]
  }
]`;

  const recoveredSecondHalf = parseAiDropJsonDetailed(geminiSecondHalfOnly, 2);
  assert.equal(recoveredSecondHalf.wasTruncated, true);
  assert.equal(recoveredSecondHalf.drafts.length, 1);
  assert.equal(recoveredSecondHalf.drafts[0].title, 'Комбинезон SPL');
});
