#!/usr/bin/env node
// 用 test_data/ 裡的圖片測試 Gemini 能不能正常回覆（每張圖平行送出再合併，與前端一致）。
//
// 先準備金鑰（擇一）：
//   export GEMINI_API_KEY=xxxx
//   或在專案根目錄建立 .env.local，內容：GEMINI_API_KEY=xxxx   （已在 .gitignore）
//
// 用法：
//   node scripts/test-gemini.mjs --list                       列出這把金鑰可用的模型名稱
//   node scripts/test-gemini.mjs                              逐一直接呼叫每個模型（預設用第一張圖）
//   node scripts/test-gemini.mjs --models=gemini-3.1-flash-lite  只測指定模型（逗號分隔可多個）
//   node scripts/test-gemini.mjs --thinking=none              不送 thinkingConfig（也可 minimal / low）
//   node scripts/test-gemini.mjs --fallback                   平行測所有指定圖片（走多模型對沖備援）
//   node scripts/test-gemini.mjs --handler                    平行跑完整的 /api/parse-menu（Google 登入以假資料略過）
//   其他：--country=CZ|AT|DE|HU  --images=test_data/a.jpg,test_data/b.jpg  --timeout=60000
//
// 每次結果會存到 test_output/（已在 .gitignore）。

import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, ...v] = a.replace(/^--/, '').split('=');
  return [k, v.length ? v.join('=') : true];
}));

// ---------- 讀取 .env.local / .env ----------
for (const f of ['.env.local', '.env']) {
  const p = path.join(ROOT, f);
  if (!existsSync(p)) continue;
  for (const line of (await readFile(p, 'utf8')).split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
if (typeof args.thinking === 'string') process.env.GEMINI_THINKING_LEVEL = args.thinking;
if (typeof args.models === 'string') process.env.GEMINI_MODELS = args.models;

const API_KEY = process.env.GEMINI_API_KEY;
if (!API_KEY) {
  console.error('❌ 找不到 GEMINI_API_KEY。請 export GEMINI_API_KEY=... 或寫進 .env.local');
  process.exit(1);
}

const api = await import(path.join(ROOT, 'api/parse-menu.js'));
const { COUNTRY, buildPayload, callGeminiOnce, generateWithFallback, getModels, getThinkingLevel, normalize } = api;

const country = String(args.country || 'CZ').toUpperCase();
const c = COUNTRY[country];
if (!c) { console.error('❌ 不支援的 country：' + country); process.exit(1); }

const OUT = path.join(ROOT, 'test_output');
await mkdir(OUT, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const save = async (name, data) => {
  const p = path.join(OUT, `${stamp}_${name}.json`);
  await writeFile(p, JSON.stringify(data, null, 2));
  return path.relative(ROOT, p);
};

// ---------- --list：列出可用模型 ----------
if (args.list) {
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', {
    headers: { 'x-goog-api-key': API_KEY },
  });
  if (!r.ok) { console.error('❌', r.status, await r.text()); process.exit(1); }
  const { models = [] } = await r.json();
  const usable = models.filter((m) => m.supportedGenerationMethods?.includes('generateContent'));
  console.log(`可用於 generateContent 的模型（${usable.length}）：`);
  for (const m of usable) console.log(`  ${m.name.replace('models/', '').padEnd(40)} ${m.thinking ? '[thinking] ' : ''}${m.displayName || ''}`);
  process.exit(0);
}

// ---------- 讀圖 ----------
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
let files;
if (typeof args.images === 'string') {
  files = args.images.split(',').map((f) => path.resolve(ROOT, f.trim()));
} else {
  const dir = path.join(ROOT, 'test_data');
  files = (await readdir(dir)).filter((f) => MIME[path.extname(f).toLowerCase()]).sort().map((f) => path.join(dir, f));
}
if (!files.length) { console.error('❌ test_data/ 裡沒有 jpg/png/webp 圖片'); process.exit(1); }

const images = [];
for (const f of files) {
  const buf = await readFile(f);
  images.push({ name: path.relative(ROOT, f), mimeType: MIME[path.extname(f).toLowerCase()] || 'image/jpeg', data: buf.toString('base64') });
  console.log(`🖼  ${path.relative(ROOT, f)}  ${(buf.length / 1024).toFixed(0)} KB`);
}
console.log(`   共 ${images.length} 張（平行逐張送出）｜國家 ${country}｜thinkingLevel=${getThinkingLevel() ?? '(不送)'}｜模型 ${getModels().join(', ')}\n`);

function mergePages(pages) {
  const merged = { restaurantNameOriginal: null, currency: c.currency, currencySymbol: c.symbol, serviceChargeNote: null, items: [] };
  const seen = new Map();
  const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  for (const p of pages) {
    merged.restaurantNameOriginal ||= p.restaurantNameOriginal || null;
    merged.currency = p.currency || merged.currency;
    merged.currencySymbol = p.currencySymbol || merged.currencySymbol;
    merged.serviceChargeNote ||= p.serviceChargeNote || null;
    for (const it of p.items || []) {
      const k = norm(it.originalName || it.translatedName);
      if (k && seen.has(k)) {
        const i = seen.get(k);
        if (merged.items[i].price == null && it.price != null) merged.items[i].price = it.price;
        if (!merged.items[i].description && it.description) merged.items[i].description = it.description;
        continue;
      }
      if (k) seen.set(k, merged.items.length);
      merged.items.push({ ...it, id: `item-${merged.items.length + 1}` });
    }
  }
  return merged;
}

function summarize(n) {
  console.log(`   餐廳：${n.restaurantNameOriginal ?? '—'}｜幣別 ${n.currency}｜服務費 ${n.serviceChargeNote ?? '—'}`);
  console.log(`   品項 ${n.items.length} 個${n.items.length ? '，前 8 個：' : ''}`);
  for (const it of n.items.slice(0, 8)) {
    console.log(`     · [${it.category}] ${it.originalName} → ${it.translatedName}  ${it.price ?? '價格未顯示'}`);
  }
  return n;
}
function usageLine(u) {
  if (!u) return '';
  const p = u.promptTokens ?? u.promptTokenCount ?? '?';
  const th = u.thoughtTokens ?? u.thoughtsTokenCount ?? 0;
  const o = u.outputTokens ?? u.candidatesTokenCount ?? '?';
  return `tokens: 輸入 ${p} / 思考 ${th} / 輸出 ${o}`;
}

let exitCode = 0;

// ---------- --handler：完整 API（平行送出 + 測試 Session Cookie） ----------
if (args.handler) {
  const { SESSION_COOKIE, createSessionToken } = await import(path.join(ROOT, 'api/_auth.js'));
  process.env.SESSION_SECRET ||= 'local-test-session-secret-0123456789';
  process.env.ALLOWED_EMAILS ||= 'test@example.com';
  const testEmail = process.env.ALLOWED_EMAILS.split(/[\s,;]+/).find(Boolean) || 'test@example.com';
  const cookieHeader = `${SESSION_COOKIE}=${encodeURIComponent(createSessionToken({ email: testEmail, name: 'Test' }))}`;
  const t0 = Date.now();
  const results = await Promise.all(images.map(async (img) => {
    const res = { code: 0, body: null, setHeader() {}, getHeader() {}, status(s) { this.code = s; return this; }, json(b) { this.body = b; return this; } };
    const p0 = Date.now();
    await api.default({ method: 'POST', headers: { cookie: cookieHeader }, body: { country, image: { mimeType: img.mimeType, data: img.data } } }, res);
    return { name: img.name, status: res.code, ms: Date.now() - p0, body: res.body };
  }));
  const wallMs = Date.now() - t0;
  const okPages = results.filter((r) => r.status === 200).map((r) => r.body);
  console.log(`\n=== handler 平行結果：${okPages.length}/${results.length} 成功（總耗時 ${wallMs}ms）===`);
  for (const r of results) {
    if (r.status === 200) {
      console.log(`   ✅ ${r.name}｜${r.ms}ms｜${r.body._meta?.model}｜${r.body.items.length} 道｜${usageLine(r.body._meta?.usage)}`);
    } else {
      console.log(`   ❌ ${r.name}｜HTTP ${r.status}｜${r.ms}ms｜${JSON.stringify(r.body)}`);
      exitCode = 1;
    }
  }
  const merged = okPages.length ? mergePages(okPages) : null;
  if (merged) summarize(merged);
  console.log('   已存檔', await save('handler', { wallMs, merged, pages: results }));
  process.exit(okPages.length ? 0 : exitCode);
}

// ---------- --fallback：平行跑多模型對沖備援 ----------
if (args.fallback) {
  const t0 = Date.now();
  const results = await Promise.all(images.map(async (img) => ({
    name: img.name,
    ...(await generateWithFallback({ apiKey: API_KEY, payload: buildPayload(c, img) })),
  })));
  const wallMs = Date.now() - t0;
  const okPages = results.filter((r) => r.ok).map((r) => normalize(r.data, c));
  console.log(`\n=== 備援平行結果：${okPages.length}/${results.length} 成功（總耗時 ${wallMs}ms）===`);
  for (const r of results) {
    if (r.ok) console.log(`   ✅ ${r.name}｜${r.ms}ms｜${r.model}｜${usageLine(r.usage)}`);
    else { console.log(`   ❌ ${r.name}｜${r.status}｜${String(r.body).slice(0, 300)}`); exitCode = 1; }
  }
  const merged = okPages.length ? mergePages(okPages) : null;
  if (merged) summarize(merged);
  console.log('   已存檔', await save('fallback', { wallMs, merged, pages: results }));
  process.exit(okPages.length ? 0 : exitCode);
}

// ---------- 預設：逐一直接測試每個模型（用第 1 張圖） ----------
const target = images[0];
const timeout = Number(args.timeout) || 60_000;
const rows = [];
for (const model of getModels()) {
  console.log(`=== ${model}（${target.name}，逾時 ${timeout / 1000}s）===`);
  const r = await callGeminiOnce({ apiKey: API_KEY, model, payload: buildPayload(c, target), signal: AbortSignal.timeout(timeout) });
  if (r.ok) {
    console.log(`   ✅ ${r.ms}ms｜finishReason ${r.finishReason}｜${usageLine(r.usage)}`);
    const n = summarize(normalize(r.data, c));
    rows.push({ model, result: 'OK', ms: r.ms, items: n.items.length, thoughts: r.usage?.thoughtsTokenCount ?? 0 });
  } else {
    const hint = r.aborted ? '逾時' : r.status === 404 ? '模型名稱不存在（用 --list 查）' : r.status === 503 ? '模型忙碌' : r.status === 429 ? '額度/頻率限制' : r.status === 400 ? '請求參數錯誤' : '';
    console.log(`   ❌ HTTP ${r.status} ${hint}｜${r.ms}ms\n   ${String(r.body).slice(0, 600)}`);
    rows.push({ model, result: `FAIL ${r.status} ${hint}`, ms: r.ms, items: 0, thoughts: '' });
    exitCode = 1;
  }
  console.log('   已存檔', await save(model, r), '\n');
}
console.table(rows);
process.exit(rows.some((r) => r.result === 'OK') ? 0 : exitCode);
