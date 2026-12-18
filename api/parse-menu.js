// Vercel Serverless Function — POST /api/parse-menu
// 只用 Node.js 內建 fetch，沒有其他 npm 依賴。
// 環境變數：GEMINI_API_KEY、GOOGLE_CLIENT_ID

const MODELS = [
  'gemini-3.8-flash',
  'gemini-4-hydrogen',
];
const MAX_IMAGES = 5;
const MAX_IMAGE_B64_LENGTH = 3_000_000; // 每張約 2.2MB 原始大小（前端壓縮後通常 < 500KB）
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_TAGS = ['local', 'vegetarian', 'vegan', 'spicy', 'gluten', 'dairy', 'nuts', 'egg', 'seafood', 'pork', 'alcohol'];

const COUNTRY = {
  CZ: { zh: '捷克', name: 'Czech Republic', language: 'Czech', currency: 'CZK', symbol: 'Kč' },
  AT: { zh: '奧地利', name: 'Austria', language: 'German (Austrian)', currency: 'EUR', symbol: '€' },
  DE: { zh: '德國', name: 'Germany', language: 'German', currency: 'EUR', symbol: '€' },
  HU: { zh: '匈牙利', name: 'Hungary', language: 'Hungarian', currency: 'HUF', symbol: 'Ft' },
};

const ITEM_FIELDS = ['category', 'originalName', 'translatedName', 'description', 'price', 'tags'];
const TOP_FIELDS = ['restaurantNameOriginal', 'restaurantNameZh', 'currency', 'currencySymbol', 'serviceChargeNote', 'items'];

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    restaurantNameOriginal: { type: 'STRING', nullable: true },
    restaurantNameZh: { type: 'STRING', nullable: true },
    currency: { type: 'STRING' },
    currencySymbol: { type: 'STRING' },
    serviceChargeNote: { type: 'STRING', nullable: true },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          category: { type: 'STRING' },
          originalName: { type: 'STRING' },
          translatedName: { type: 'STRING' },
          description: { type: 'STRING' },
          price: { type: 'NUMBER', nullable: true },
          tags: { type: 'ARRAY', items: { type: 'STRING', enum: ALLOWED_TAGS } },
        },
        required: ITEM_FIELDS,
        propertyOrdering: ITEM_FIELDS,
      },
    },
  },
  required: TOP_FIELDS,
  propertyOrdering: TOP_FIELDS,
};

function buildPrompt(c, count) {
  return `你是專業的歐洲餐廳菜單 OCR 與翻譯助理。
以下 ${count} 張照片是同一家位於${c.zh}（${c.name}）的餐廳菜單（可能是多頁，或同一頁不同角度），主要語言為 ${c.language}，幣別預期為 ${c.currency}（${c.symbol}）。

請依照以下規則輸出 JSON：
1. 辨識所有可點的餐點與飲料，跨照片「合併並去除重複」（同名同價視為同一品項），依菜單原本的分類與順序輸出。
2. originalName：逐字保留菜單上的原文拼法，包含變音符號（如 č、ř、ů、ä、ü、ß、ő、ű）、份量與容量（如 0,5 l、200 g），不可自行修正、翻譯或改寫。
3. translatedName：翻譯成台灣慣用的繁體中文菜名，簡潔易懂。
4. description：用繁體中文 30 字內說明這道菜是什麼（主要食材、作法、口味）；若菜單附有說明請參考。
5. category：用繁體中文寫分類名稱（例如：湯品、前菜、主菜、配菜、甜點、飲料、啤酒、葡萄酒），盡量沿用菜單原有分類。
6. price：只填數字（以 ${c.currency} 計，小數點用「.」，不含符號）。價格模糊、被遮住或沒拍到時填 null，絕對不要猜測。
7. tags：只能使用這些代碼 —— local（在地傳統特色菜）、vegetarian（素食）、vegan（全素）、spicy（辣）、gluten（含麩質）、dairy（含乳製品）、nuts（含堅果）、egg（含蛋）、seafood（魚類／海鮮）、pork（豬肉）、alcohol（含酒精）。過敏原依菜單標示或該菜色的常見食材合理判斷。
8. restaurantNameOriginal：照片上的餐廳原文名稱，看不到就填 null；restaurantNameZh 為其中文音譯或意譯，沒有就填 null。
9. serviceChargeNote：若菜單註明服務費／小費規定（如 Service charge、Bedienung inkl.、Obsluha、Szervizdíj），用繁體中文簡述（例如「菜單註明另收 12.5% 服務費」），否則填 null。
10. currency 填 ISO 4217 代碼，currencySymbol 填貨幣符號。`;
}

function sendJson(res, status, body) {
  res.status(status).json(body);
}

async function verifyGoogleIdToken(idToken, clientId) {
  const url = 'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken);
  const r = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!r.ok) return null; // 無效或過期的 token，Google 會回 400
  const info = await r.json();
  const emailVerified = info.email_verified === true || info.email_verified === 'true';
  const issOk = info.iss === 'accounts.google.com' || info.iss === 'https://accounts.google.com';
  const notExpired = Number(info.exp) * 1000 > Date.now();
  if (info.aud !== clientId || !emailVerified || !issOk || !notExpired) return null;
  return String(info.email || '').trim().toLowerCase();
}

function cleanStr(v) {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return s ? s : null;
}

function normalize(raw, c) {
  const items = Array.isArray(raw?.items) ? raw.items : [];
  return {
    restaurantNameOriginal: cleanStr(raw?.restaurantNameOriginal),
    restaurantNameZh: cleanStr(raw?.restaurantNameZh),
    currency: cleanStr(raw?.currency) || c.currency,
    currencySymbol: cleanStr(raw?.currencySymbol) || c.symbol,
    serviceChargeNote: cleanStr(raw?.serviceChargeNote),
    items: items
      .filter((it) => cleanStr(it?.originalName) || cleanStr(it?.translatedName))
      .map((it, i) => ({
        id: `item-${i + 1}`,
        category: cleanStr(it.category) || '其他',
        originalName: cleanStr(it.originalName) || '',
        translatedName: cleanStr(it.translatedName) || cleanStr(it.originalName) || '',
        description: cleanStr(it.description) || '',
        price: typeof it.price === 'number' && Number.isFinite(it.price) && it.price >= 0 ? it.price : null,
        tags: Array.isArray(it.tags) ? [...new Set(it.tags.filter((t) => ALLOWED_TAGS.includes(t)))] : [],
      })),
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method Not Allowed' });
  }

  const { GEMINI_API_KEY, GOOGLE_CLIENT_ID } = process.env;
  if (!GEMINI_API_KEY || !GOOGLE_CLIENT_ID) {
    return sendJson(res, 500, { error: '伺服器環境變數未設定完整（GEMINI_API_KEY / GOOGLE_CLIENT_ID）' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { return sendJson(res, 400, { error: '請求格式錯誤' }); }
  }
  const { idToken, country, images } = body || {};

  // 1) 驗證 Google 登入
  if (!idToken || typeof idToken !== 'string') {
    return sendJson(res, 401, { error: '請先以 Google 登入' });
  }
  let email;
  try {
    email = await verifyGoogleIdToken(idToken, GOOGLE_CLIENT_ID);
  } catch (err) {
    console.error('tokeninfo error', err);
    return sendJson(res, 502, { error: '無法驗證 Google 登入，請稍後再試' });
  }
  if (!email) return sendJson(res, 401, { error: '登入已失效，請重新登入' });

  // 2) 驗證輸入
  const c = COUNTRY[country];
  if (!c) return sendJson(res, 400, { error: '不支援的國家代碼' });
  if (!Array.isArray(images) || images.length === 0 || images.length > MAX_IMAGES) {
    return sendJson(res, 400, { error: `請上傳 1～${MAX_IMAGES} 張圖片` });
  }
  for (const img of images) {
    if (!img || !ALLOWED_MIME.includes(img.mimeType) || typeof img.data !== 'string' || !img.data) {
      return sendJson(res, 400, { error: '圖片格式錯誤' });
    }
    if (img.data.length > MAX_IMAGE_B64_LENGTH) {
      return sendJson(res, 413, { error: '單張圖片過大' });
    }
  }

  // 3) 呼叫 Gemini（Structured Output + 多模型自動備援 + 單模型 20 秒逾時）
  const payload = {
    contents: [{
      role: 'user',
      parts: [
        { text: buildPrompt(c, images.length) },
        ...images.map((img) => ({ inline_data: { mime_type: img.mimeType, data: img.data } })),
      ],
    }],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 16384,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
    },
  };

  let gemini;
  let lastStatus = 502;
  let hadTimeout = false;
  const startedAt = Date.now();

  for (const model of MODELS) {
    const remaining = 50_000 - (Date.now() - startedAt);
    if (remaining < 5_000) break;

    const perModelTimeout = Math.min(25_000, remaining);
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(perModelTimeout),
      });
      if (r.ok) {
        console.log(`Gemini ok (${model}) in ${Date.now() - startedAt}ms`);
        gemini = await r.json();
        break;
      }
      lastStatus = r.status;
      console.error(`Gemini error (${model})`, r.status, (await r.text()).slice(0, 1000));
      if (r.status === 503 || r.status === 429 || r.status === 404) {
        continue;
      }
      break;
    } catch (err) {
      const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      if (isTimeout) hadTimeout = true;
      console.error(`Gemini fetch failed (${model})`, err?.name || err);
      continue;
    }
  }

  if (!gemini) {
    if (hadTimeout && lastStatus === 502) {
      return sendJson(res, 504, { error: '翻譯逾時，請減少張數後重試' });
    }
    const msg = (lastStatus === 429 || lastStatus === 503)
      ? '翻譯服務目前忙碌中，請稍等幾秒再試'
      : '翻譯服務暫時無法使用';
    return sendJson(res, 502, { error: msg });
  }

  const text = (gemini?.candidates?.[0]?.content?.parts || [])
    .map((p) => (p.thought ? '' : p.text || ''))
    .join('');
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    console.error('Gemini returned non-JSON', gemini?.candidates?.[0]?.finishReason, text.slice(0, 500));
    return sendJson(res, 502, { error: '菜單辨識結果無法解析，請重拍清楚一點再試' });
  }

  return sendJson(res, 200, normalize(parsed, c));
}
