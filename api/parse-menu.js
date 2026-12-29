// Vercel Serverless Function — POST /api/parse-menu
// 每次請求處理 1 張菜單照片（多頁由前端平行送出再合併）。
// 只用 Node.js 內建 fetch 與 crypto，沒有其他 npm 依賴。
// 環境變數：
//   GEMINI_API_KEY          必填
//   GOOGLE_CLIENT_ID        必填（Google OAuth Client ID）
//   GOOGLE_CLIENT_SECRET    必填（Google OAuth Client Secret）
//   ALLOWED_EMAILS          必填（白名單 Email，逗號分隔）
//   SESSION_SECRET          必填（Cookie 簽章密鑰）
//   SESSION_TTL_DAYS        選填，預設 30 天
//   GEMINI_MODELS           選填，逗號分隔，依優先順序
//   GEMINI_THINKING_LEVEL   選填，預設 "minimal"；填 "none" 則不送 thinkingConfig

import { verifySession } from './_auth.js';

export const DEFAULT_MODELS = [
  'gemini-helium',
  'gemini-3-flash-preview',
];
const MAX_IMAGE_B64_LENGTH = 3_000_000; // 約 2.2MB 原始大小（前端壓縮後通常 < 300KB）
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];

// 時間預算（Vercel maxDuration = 60s，留緩衝給驗證與回傳）
const DEADLINE_MS = 52_000;   // 整體最長等待
const HEDGE_MS = 10_000;      // 主模型超過這麼久沒回，就同時再送一個備援模型，誰先回用誰
const RETRY_DELAY_MS = 1_200; // 503/429 後隔多久換下一個
const MIN_START_MS = 4_000;   // 剩餘時間不到這個就不再發新請求

export const COUNTRY = {
  US: { zh: '美國', name: 'United States', language: 'English', currency: 'USD', symbol: '$' },
  CZ: { zh: '捷克', name: 'Czech Republic', language: 'Czech', currency: 'CZK', symbol: 'Kč' },
  AT: { zh: '奧地利', name: 'Austria', language: 'German (Austrian)', currency: 'EUR', symbol: '€' },
  DE: { zh: '德國', name: 'Germany', language: 'German', currency: 'EUR', symbol: '€' },
  HU: { zh: '匈牙利', name: 'Hungary', language: 'Hungarian', currency: 'HUF', symbol: 'Ft' },
  IT: { zh: '義大利', name: 'Italy', language: 'Italian', currency: 'EUR', symbol: '€' },
};

export const CATEGORIES = [
  '前菜',
  '沙拉',
  '湯品',
  '主菜',
  '麵飯',
  '披薩',
  '配菜',
  '甜點',
  '無酒精飲料',
  '咖啡茶',
  '啤酒',
  '酒類',
  '其他',
];

const ITEM_FIELDS = ['o', 't', 'd', 'p'];
const GROUP_FIELDS = ['c', 'it'];
const TOP_FIELDS = ['ro', 'cu', 'cs', 'sc', 'g'];

// 送給 Gemini 用極短 key 與分類分組省輸出 token 與時間，normalize() 再展平並轉回完整欄位名
const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    ro: { type: 'STRING', nullable: true },
    cu: { type: 'STRING' },
    cs: { type: 'STRING' },
    sc: { type: 'STRING', nullable: true },
    g: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          c: { type: 'STRING', enum: CATEGORIES },
          it: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                o: { type: 'STRING' },
                t: { type: 'STRING' },
                d: { type: 'STRING', nullable: true },
                p: { type: 'NUMBER', nullable: true },
              },
              required: ITEM_FIELDS,
              propertyOrdering: ITEM_FIELDS,
            },
          },
        },
        required: GROUP_FIELDS,
        propertyOrdering: GROUP_FIELDS,
      },
    },
  },
  required: TOP_FIELDS,
  propertyOrdering: TOP_FIELDS,
};

const SYSTEM_INSTRUCTION = `你是餐廳菜單翻譯助理。請以菜單照片的實際內容為準，自動辨識菜單的真實語言、菜名與幣別（僅在菜單完全無法判斷幣別時，才使用使用者訊息提供的預設幣別）。

重要幣別、數字與歐洲菜單規則：
- 優先採用菜單上實際標示的貨幣符號或代碼（如 € / EUR、$ / USD、Kč / CZK、Ft / HUF、£ / GBP 等）。
- 若菜單沒印幣別符號，請依菜名語言與價格量級推斷：例如匈牙利文且價格多為數百至數千 → HUF（Ft）；捷克文且價格多為數十至數百 → CZK（Kč）；德文／義文且價格多為個位至十位數 → EUR（€）；完全無法判斷時才使用預設幣別。
- 千分位與小數點規則：歐洲菜單（特別是匈牙利 HUF、捷克 CZK）常使用點號「.」或空格當作千分位分隔符，例如 3.900、6.500、10.900、2 890 代表的是整數 3900、6500、10900、2890，絕對不是小數 3.9 或 10.9！只有歐元／美金／英鎊等幣別的小數點後兩位（如 12,50、12.50）才是小數。
- 多份量／多價格拆項：若同一道菜或飲料有多種尺寸、容量或份量價格（如啤酒 0.3L / 0.5L、10/18、小／大份、單點／套餐），請拆成獨立項目，並將份量寫入 o 與 t（例：o 填 "Pilsner Urquell 0.3L"、t 填 "皮爾森啤酒 0.3L"）。
- 共用價格拆項：若同一區塊有多道品項共用單一價格（如以「/」並列的配菜），請拆成各自獨立項目並套用該價格。
- 套餐子菜色：套餐（如品嚐菜單）底下的細項若無獨立價格，請濃縮寫進該套餐的 d，不要拆成無價單點。
- 忽略歐盟過敏原代碼：菜名旁標示的過敏原編號或字母（如 (1,3,7)、1, 3, 7, 9、A, C, G）請忽略，切勿混入 o、t，更不可誤判為價格或份量。
- 計重計價標註：若價格為依重量計價（如 per 100g、10 dkg、je 100g），請在 t 或 d 註明「每100g計價」。
- 保留品項編號：若菜單原文菜名前印有編號（如 12.、B3.），請保留在 o 開頭，方便核對與點餐。

請由上到下逐行完整辨識並列出照片中每一道可點的餐點與飲料，絕對不可省略、跳過或摘要。
只輸出精簡 JSON，欄位對照如下：
- ro：餐廳原文名稱（看不到填 null，不要翻譯；不要把 Menu、Jídelní lístek、Speisekarte、Drinks Menu、À la carte 等通用標題當作餐廳名稱）
- cu：實際幣別代碼（如 EUR / HUF / CZK / USD / GBP）
- cs：實際幣別符號（如 € / Ft / Kč / $ / £）
- sc：服務費／桌布費／小費規定繁中簡述（沒有填 null）
- g：依分類分組的餐點陣列（完整保留每一道），每組包含：
  - c：固定繁體中文分類（僅限：${CATEGORIES.join('、')}）
  - it：該分類下的餐點陣列，每項包含：
    - o：原文菜名與份量（完整保留主要當地原文、變音符號與品項編號，不要翻譯；若菜單印有多國語言，只保留主要當地原文，不含英文或其他語言譯名、不含過敏原代碼與價格）
    - t：簡短繁體中文菜名（含份量／尺寸）
    - d：僅在菜名無法直接看出主要食材、作法或口味時，用 15 字內繁體中文簡述（不重複菜名）；若菜名本身已明確（如可樂、氣泡水、拿鐵、薯條等），填 null
    - p：純數字價格（標示時價如 MP / Market Price / s.q.、未標價或看不清楚一律填 null，不可填 0）`;

function buildUserPrompt(c) {
  return `請辨識並翻譯這張菜單照片。參考國家：${c.zh}（${c.name}）；僅在菜單完全無法判斷幣別時，才使用預設幣別 ${c.currency}（${c.symbol}）。`;
}

export function getModels() {
  const fromEnv = (process.env.GEMINI_MODELS || '').split(',').map((s) => s.trim()).filter(Boolean);
  return fromEnv.length ? fromEnv : DEFAULT_MODELS;
}

export function getThinkingLevel() {
  const v = (process.env.GEMINI_THINKING_LEVEL ?? 'minimal').trim().toLowerCase();
  return v === '' || v === 'none' || v === 'off' ? null : v;
}

/** 組出送給 Gemini 的單張圖 request body（測試腳本也共用） */
export function buildPayload(c, image, { thinkingLevel = getThinkingLevel() } = {}) {
  const generationConfig = {
    temperature: 0.1,
    maxOutputTokens: 16384,
    responseMimeType: 'application/json',
    responseSchema: RESPONSE_SCHEMA,
  };
  if (thinkingLevel) generationConfig.thinkingConfig = { thinkingLevel };
  return {
    systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
    contents: [{
      role: 'user',
      parts: [
        { text: buildUserPrompt(c) },
        { inline_data: { mime_type: image.mimeType, data: image.data } },
      ],
    }],
    generationConfig,
  };
}

function withoutThinking(payload) {
  const { thinkingConfig, ...rest } = payload.generationConfig;
  return { ...payload, generationConfig: rest };
}

function extractText(gemini) {
  return (gemini?.candidates?.[0]?.content?.parts || [])
    .map((p) => (p.thought ? '' : p.text || ''))
    .join('');
}

/** 單次呼叫一個模型。不丟例外，一律回傳結果物件。 */
export async function callGeminiOnce({ apiKey, model, payload, signal }) {
  const t0 = Date.now();
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(payload),
      signal,
    });
    if (!r.ok) {
      const body = (await r.text()).slice(0, 1500);
      return { ok: false, model, status: r.status, body, ms: Date.now() - t0 };
    }
    const gemini = await r.json();
    const text = extractText(gemini);
    const finishReason = gemini?.candidates?.[0]?.finishReason;
    const usage = gemini?.usageMetadata;
    try {
      return { ok: true, model, data: JSON.parse(text), finishReason, usage, ms: Date.now() - t0 };
    } catch {
      return { ok: false, model, status: 502, body: `non-JSON (finishReason=${finishReason}): ${text.slice(0, 300)}`, finishReason, usage, ms: Date.now() - t0 };
    }
  } catch (err) {
    const aborted = err?.name === 'AbortError' || err?.name === 'TimeoutError';
    return { ok: false, model, status: aborted ? 499 : 0, aborted, body: String(err?.message || err), ms: Date.now() - t0 };
  }
}

/**
 * 多模型「對沖」呼叫：
 *  - 先送第 1 個模型；若 HEDGE_MS 內沒回應，同時送下一個模型（不取消前一個），誰先成功用誰。
 *  - 遇到 503/429/5xx/網路錯誤/JSON 壞掉 → 稍等 RETRY_DELAY_MS 換下一個模型。
 *  - 模型不存在（404）→ 立刻換下一個。
 *  - 400 且訊息提到 thinking → 同一模型拿掉 thinkingConfig 重送。
 *  - 金鑰錯誤（401/403）等致命錯誤 → 直接結束。
 *  - 模型清單會跑兩輪，整體不超過 deadlineMs。
 */
export function generateWithFallback({ apiKey, payload, models = getModels(), deadlineMs = DEADLINE_MS, hedgeMs = HEDGE_MS, log = console }) {
  const start = Date.now();
  const elapsed = () => Date.now() - start;
  const queue = [...models, ...models].map((model) => ({ model, payload }));
  const attempts = [];
  const controllers = new Set();

  return new Promise((resolve) => {
    let done = false;
    let inflight = 0;
    let lastFail = null;
    let hedgeTimer = null;

    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(hedgeTimer);
      clearTimeout(deadlineTimer);
      controllers.forEach((c) => c.abort());
      resolve({ ...result, attempts, ms: elapsed() });
    };
    const giveUpIfIdle = () => {
      if (!done && inflight === 0) finish({ ok: false, ...(lastFail || { status: 502, body: 'no attempts' }) });
    };

    const launch = () => {
      if (done) return;
      clearTimeout(hedgeTimer);
      const remaining = deadlineMs - elapsed();
      const job = queue.shift();
      if (!job || remaining < MIN_START_MS) return giveUpIfIdle();

      inflight++;
      const ctrl = new AbortController();
      controllers.add(ctrl);
      const startedAt = elapsed();
      log.log?.(`[gemini] → ${job.model} @${startedAt}ms${job.payload.generationConfig.thinkingConfig ? '' : ' (no thinking)'}`);

      callGeminiOnce({ apiKey, model: job.model, payload: job.payload, signal: ctrl.signal }).then((r) => {
        inflight--;
        controllers.delete(ctrl);
        if (done) return;
        attempts.push({ model: r.model, status: r.ok ? 200 : r.status, startedAt, ms: r.ms });

        if (r.ok) {
          log.log?.(`[gemini] ✓ ${r.model} in ${r.ms}ms (total ${elapsed()}ms)`);
          return finish(r);
        }
        log.error?.(`[gemini] ✗ ${r.model} ${r.status} in ${r.ms}ms: ${String(r.body).slice(0, 300)}`);
        lastFail = r;

        if (r.status === 400 && /thinking/i.test(r.body) && job.payload.generationConfig.thinkingConfig) {
          queue.unshift({ model: job.model, payload: withoutThinking(job.payload) });
          return launch();
        }
        if (r.status === 401 || r.status === 403 || (r.status === 400 && !/thinking/i.test(r.body))) {
          return inflight === 0 ? finish({ ok: false, fatal: true, ...r }) : undefined;
        }
        if (r.status === 404) return launch();
        clearTimeout(hedgeTimer);
        setTimeout(launch, RETRY_DELAY_MS);
      });

      hedgeTimer = setTimeout(launch, hedgeMs);
    };

    const deadlineTimer = setTimeout(
      () => finish({ ok: false, timeout: true, status: 504, body: `deadline ${deadlineMs}ms`, ...(lastFail ? { lastFail } : {}) }),
      deadlineMs,
    );
    launch();
  });
}

function sendJson(res, status, body) {
  res.status(status).json(body);
}

function cleanStr(v) {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return s ? s : null;
}

export function normalize(raw, c) {
  const items = Array.isArray(raw?.g)
    ? raw.g.flatMap((grp) => {
        const cat = cleanStr(grp?.c) || '其他';
        return (Array.isArray(grp?.it) ? grp.it : [])
          .filter((it) => it && typeof it === 'object')
          .map((it) => ({ ...it, c: cleanStr(it.c) || cat }));
      })
    : (Array.isArray(raw?.it) ? raw.it : []);
  const currency = (cleanStr(raw?.cu) || c.currency).toUpperCase();
  const currencySymbol = cleanStr(raw?.cs) || c.symbol;
  return {
    restaurantNameOriginal: cleanStr(raw?.ro),
    currency,
    currencySymbol,
    serviceChargeNote: cleanStr(raw?.sc),
    items: items
      .filter((it) => cleanStr(it?.o) || cleanStr(it?.t))
      .map((it, i) => {
        const orig = cleanStr(it.o) || '';
        const trans = cleanStr(it.t) || orig;
        let price = typeof it.p === 'number' && Number.isFinite(it.p) && it.p >= 0 ? it.p : null;
        // 防呆：HUF 菜單常寫成 3.900 / 10.900，若模型誤判成小數 3.9 / 10.9（< 100 且非 0），還原為千位整數
        if (currency === 'HUF' && price !== null && price > 0 && price < 100) {
          price = Math.round(price * 1000);
        }
        return {
          id: `item-${i + 1}`,
          category: cleanStr(it.c) || '其他',
          originalName: orig,
          translatedName: trans,
          description: cleanStr(it.d) || '',
          price,
        };
      }),
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method Not Allowed' });
  }

  const { GEMINI_API_KEY } = process.env;
  if (!GEMINI_API_KEY) {
    return sendJson(res, 500, { error: '伺服器環境變數未設定完整（GEMINI_API_KEY）' });
  }

  // 1) 驗證 Google 登入 Session 與白名單
  const auth = verifySession(req, res);
  if (auth.misconfigured) {
    return sendJson(res, 500, { error: '伺服器環境變數未設定完整（SESSION_SECRET / ALLOWED_EMAILS）' });
  }
  if (!auth.ok) {
    const msg = auth.reason === 'not_allowed'
      ? '此 Google 帳號已不在白名單中'
      : '請先使用 Google 帳號登入';
    return sendJson(res, 401, { error: msg, code: 'UNAUTHORIZED' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { return sendJson(res, 400, { error: '請求格式錯誤' }); }
  }
  const { country, image } = body || {};

  // 2) 驗證輸入（單張圖片）
  const c = COUNTRY[country];
  if (!c) return sendJson(res, 400, { error: '不支援的國家代碼' });
  if (!image || !ALLOWED_MIME.includes(image.mimeType) || typeof image.data !== 'string' || !image.data) {
    return sendJson(res, 400, { error: '圖片格式錯誤' });
  }
  if (image.data.length > MAX_IMAGE_B64_LENGTH) {
    return sendJson(res, 413, { error: '圖片過大' });
  }

  // 3) 呼叫 Gemini（多模型對沖 + 備援）
  const result = await generateWithFallback({ apiKey: GEMINI_API_KEY, payload: buildPayload(c, image) });
  console.log('[gemini] attempts', JSON.stringify(result.attempts), 'total', result.ms, 'ms');

  if (!result.ok) {
    if (result.fatal) {
      console.error('[gemini] fatal', result.status, result.body);
      return sendJson(res, 502, { error: '翻譯服務設定錯誤（請檢查 API 金鑰與模型名稱）' });
    }
    if (result.timeout) return sendJson(res, 504, { error: '翻譯逾時，請稍後再試' });
    if (result.status === 429 || result.status === 503) {
      return sendJson(res, 503, { error: '翻譯服務目前忙碌中，請稍等幾秒再試' });
    }
    return sendJson(res, 502, { error: '翻譯服務暫時無法使用，請稍後再試' });
  }

  return sendJson(res, 200, {
    ...normalize(result.data, c),
    _meta: {
      model: result.model,
      ms: result.ms,
      attempts: result.attempts.length,
      usage: result.usage ? {
        promptTokens: result.usage.promptTokenCount ?? null,
        thoughtTokens: result.usage.thoughtsTokenCount ?? 0,
        outputTokens: result.usage.candidatesTokenCount ?? null,
      } : null,
    },
  });
}
