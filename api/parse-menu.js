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
  return `你是歐洲餐廳菜單翻譯助理。以下 ${count} 張照片是位於${c.zh}（${c.name}）的菜單，語言為 ${c.language}，幣別 ${c.currency}（${c.symbol}）。

請只輸出精簡 JSON，規則如下：
1. 辨識所有餐點與飲料，跨照片合併去重。
2. originalName：保留原文菜名與份量。
3. translatedName：簡短的繁體中文菜名。
4. category：繁體中文分類（如：前菜、主菜、湯品、甜點、飲料、啤酒）。
5. price：純數字（看不清楚填 null）。
6. description：一律填空字串 ""，以加快速度。
7. tags：一律填空陣列 []。
8. restaurantNameOriginal / restaurantNameZh / serviceChargeNote：有看到就簡寫，沒有填 null。
9. currency 填 ${c.currency}，currencySymbol 填 ${c.symbol}。`;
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

  // 3) 呼叫 Gemini（精簡快速版 + 多模型備援 + 單模型 45 秒逾時）
  const payload = {
    contents: [{
      role: 'user',
      parts: [
        { text: buildPrompt(c, images.length) },
        ...images.map((img) => ({ inline_data: { mime_type: img.mimeType, data: img.data } })),
      ],
    }],
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens: 8192,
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

    const perModelTimeout = Math.min(45_000, remaining);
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
