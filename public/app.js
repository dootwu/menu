'use strict';

/* ======================= Config ======================= */
const MAX_IMAGES = 5;
const MAX_CONCURRENCY = 2;
const MAX_EDGE = 1200;
const JPEG_QUALITY = 0.70;
const AI_CONTRAST = 1.15;
const TIP_PRESETS = [0, 5, 10, 12, 15];

const COUNTRIES = {
  EN: {
    code:'EN', name:'英文', lang:'en-US', currency:'EUR', symbol:'€', rate:35.5,
    orderTitle:'Order', totalLabel:'Total',
    phrases: [
      { k:'結帳',         p:'Check, please.' },
      { k:'刷卡結帳',     p:'Can I pay by card?' },
      { k:'很好吃！',     p:'It was delicious!' },
      { k:'謝謝',         p:'Thank you very much!' },
      { k:'請問洗手間',   p:'Excuse me, where is the restroom?' },
      { k:'請給我水',     p:'Water, please.' },
    ],
  },
  CZ: {
    code:'CZ', name:'捷克', lang:'cs-CZ', currency:'CZK', symbol:'Kč', rate:1.4,
    orderTitle:'Objednávka', totalLabel:'Celkem',
    phrases: [
      { k:'結帳',         p:'Účet, prosím.' },
      { k:'刷卡結帳',     p:'Mohu platit kartou?' },
      { k:'很好吃！',     p:'Bylo to moc dobré!' },
      { k:'謝謝',         p:'Děkuji moc!' },
      { k:'請問洗手間',   p:'Kde jsou prosím toalety?' },
      { k:'請給我水',     p:'Vodu, prosím.' },
    ],
  },
  AT: {
    code:'AT', name:'奧地利', lang:'de-AT', currency:'EUR', symbol:'€', rate:35.5,
    orderTitle:'Bestellung', totalLabel:'Gesamt',
    phrases: [
      { k:'結帳',         p:'Die Rechnung, bitte.' },
      { k:'刷卡結帳',     p:'Kann ich mit Karte zahlen?' },
      { k:'很好吃！',     p:'Es war sehr lecker!' },
      { k:'謝謝',         p:'Vielen Dank!' },
      { k:'請問洗手間',   p:'Wo sind bitte die Toiletten?' },
      { k:'請給我水',     p:'Leitungswasser, bitte.' },
    ],
  },
  DE: {
    code:'DE', name:'德國', lang:'de-DE', currency:'EUR', symbol:'€', rate:35.5,
    orderTitle:'Bestellung', totalLabel:'Gesamt',
    phrases: [
      { k:'結帳',         p:'Die Rechnung, bitte.' },
      { k:'刷卡結帳',     p:'Kann ich mit Karte zahlen?' },
      { k:'很好吃！',     p:'Es hat sehr gut geschmeckt!' },
      { k:'謝謝',         p:'Vielen Dank!' },
      { k:'請問洗手間',   p:'Wo sind bitte die Toiletten?' },
      { k:'請給我水',     p:'Wasser, bitte.' },
    ],
  },
  HU: {
    code:'HU', name:'匈牙利', lang:'hu-HU', currency:'HUF', symbol:'Ft', rate:0.088,
    orderTitle:'Rendelés', totalLabel:'Összesen',
    phrases: [
      { k:'結帳',         p:'A számlát, kérem.' },
      { k:'刷卡結帳',     p:'Fizethetek kártyával?' },
      { k:'很好吃！',     p:'Nagyon finom volt!' },
      { k:'謝謝',         p:'Köszönöm szépen!' },
      { k:'請問洗手間',   p:'Merre van a mosdó, kérem?' },
      { k:'請給我水',     p:'Vizet kérek szépen.' },
    ],
  },
  IT: {
    code:'IT', name:'義大利', lang:'it-IT', currency:'EUR', symbol:'€', rate:35.5,
    orderTitle:'Ordine', totalLabel:'Totale',
    phrases: [
      { k:'結帳',         p:'Il conto, per favore.' },
      { k:'刷卡結帳',     p:'Posso pagare con la carta?' },
      { k:'很好吃！',     p:'Era buonissimo!' },
      { k:'謝謝',         p:'Grazie mille!' },
      { k:'請問洗手間',   p:"Dov'è il bagno, per favore?" },
      { k:'請給我水',     p:'Acqua naturale, per favore.' },
    ],
  },
};

const FLAGS = {
  EN: '<svg viewBox="0 0 30 30" aria-hidden="true"><rect width="30" height="30" fill="#012169"/><path d="M0 0L30 30M30 0L0 30" stroke="#fff" stroke-width="5"/><path d="M0 0L30 30M30 0L0 30" stroke="#C8102E" stroke-width="2.5"/><path d="M15 0V30M0 15H30" stroke="#fff" stroke-width="8"/><path d="M15 0V30M0 15H30" stroke="#C8102E" stroke-width="4.5"/></svg>',
  CZ: '<svg viewBox="0 0 30 30" aria-hidden="true"><rect width="30" height="15" fill="#fff"/><rect y="15" width="30" height="15" fill="#D7141A"/><path d="M0 0L16 15L0 30z" fill="#11457E"/></svg>',
  AT: '<svg viewBox="0 0 30 30" aria-hidden="true"><rect width="30" height="30" fill="#C8102E"/><rect y="10" width="30" height="10" fill="#fff"/></svg>',
  DE: '<svg viewBox="0 0 30 30" aria-hidden="true"><rect width="30" height="10" fill="#000"/><rect y="10" width="30" height="10" fill="#DD0000"/><rect y="20" width="30" height="10" fill="#FFCE00"/></svg>',
  HU: '<svg viewBox="0 0 30 30" aria-hidden="true"><rect width="30" height="10" fill="#CD2A3E"/><rect y="10" width="30" height="10" fill="#fff"/><rect y="20" width="30" height="10" fill="#436F4D"/></svg>',
  IT: '<svg viewBox="0 0 30 30" aria-hidden="true"><rect width="10" height="30" fill="#009246"/><rect x="10" width="10" height="30" fill="#fff"/><rect x="20" width="10" height="30" fill="#CE2B37"/></svg>',
};

const ICON = {
  speaker: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M10 11v6M14 11v6"/></svg>',
  camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
  gallery: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  sparkle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>',
  pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  google: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.8-5.4 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12S6.7 21.6 12 21.6c6.9 0 9.2-4.9 9.2-7.4 0-.5-.1-.9-.1-1.3H12z"/><path fill="#34A853" d="M3.5 7.3l3.2 2.3C7.6 7.5 9.6 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 8.3 2.4 5.1 4.5 3.5 7.3z" opacity=".01"/><path fill="#4285F4" d="M21.1 12.9H12v-2.7h9c.1.5.2 1 .2 1.6 0 .4 0 .8-.1 1.1z"/></svg>',
  scrollArt: '<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><rect x="14" y="12" width="36" height="40" fill="currentColor" opacity=".12"/><path d="M20 22h24M20 29h24M20 36h16" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".7"/><rect x="8" y="7" width="48" height="7" rx="3.5" fill="currentColor"/><rect x="8" y="50" width="48" height="7" rx="3.5" fill="currentColor"/></svg>',
};

/* ======================= Storage & State ======================= */
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};
const defaultRates = () => Object.fromEntries(Object.values(COUNTRIES).map(c => [c.code, c.rate]));

const state = {
  country: COUNTRIES[LS.get('ms.country', 'EN')] ? LS.get('ms.country', 'EN') : 'EN',
  rates: Object.assign(defaultRates(), LS.get('ms.rates', {})),
  people: LS.get('ms.people', 5),
  images: LS.get('ms.images', []),     // [{ id, dataUrl }]
  menu: null, qty: {}, overrides: {}, tipPct: 10,
  tipCustomMode: false,
  onlySelected: false,
  staffChecked: {},
  user: LS.get('ms.user', null),
  authChecked: false,
  appendMode: false,
  lb: { idx: 0, zoom: 1 },
  screen: 'home',
};
(function restoreSession() {
  const s = LS.get('ms.session', null);
  if (s && s.menu && Array.isArray(s.menu.items)) {
    state.menu = s.menu; state.qty = s.qty || {}; state.overrides = s.overrides || {};
    state.tipPct = typeof s.tipPct === 'number' ? s.tipPct : 10;
  }
})();
const saveSession = () => state.menu
  ? LS.set('ms.session', { menu: state.menu, qty: state.qty, overrides: state.overrides, tipPct: state.tipPct })
  : LS.del('ms.session');
const saveImages = () => {
  let imgs = state.images;
  while (imgs.length && !LS.set('ms.images', imgs)) imgs = imgs.slice(1);
  if (!imgs.length) LS.del('ms.images');
};

/* ======================= Helpers ======================= */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const C = () => COUNTRIES[state.country];
const rate = () => { const r = Number(state.rates[state.country]); return r > 0 ? r : C().rate; };
const uid = () => Math.random().toString(36).slice(2, 10);

function fmtLocal(n) {
  const c = C(); const d = c.currency === 'EUR' ? 2 : 0;
  const s = new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
  return c.currency === 'EUR' ? `€${s}` : `${s} ${c.symbol}`;
}
const fmtTWD = n => 'NT$' + Math.round(n).toLocaleString('en-US');

const priceOf = it => Object.prototype.hasOwnProperty.call(state.overrides, it.id) ? state.overrides[it.id] : it.price;
const itemById = id => state.menu?.items.find(i => i.id === id);

function calc() {
  let count = 0, sub = 0, unpriced = 0;
  for (const it of state.menu?.items || []) {
    const q = state.qty[it.id] || 0; if (!q) continue;
    count += q;
    const p = priceOf(it);
    if (p == null) unpriced += q; else sub += p * q;
  }
  const tip = sub * (state.tipPct / 100);
  return { count, sub, tip, total: sub + tip, unpriced };
}

let toastTimer;
function toast(msg, ms = 2800) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

const isAuthed = () => !!(state.user && state.user.email);

/* ======================= Navigation ======================= */
const RENDER = { home: renderHome, menu: renderMenu, order: renderOrder, staff: renderStaff };
function show(name) {
  state.screen = name;
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === 'screen-' + name));
  RENDER[name]();
  window.scrollTo(0, 0);
}
function renderCurrent() { RENDER[state.screen](); }

/* ======================= Screen 1: Home ======================= */
function renderFlags() {
  document.querySelectorAll('[data-flag]').forEach(el => el.innerHTML = FLAGS[state.country]);
  document.querySelectorAll('[data-code]').forEach(el => el.textContent = state.country);
}

function renderHome() {
  renderFlags();
  const c = C();
  $('#countryHint').innerHTML = `<span class="mini-flag">${FLAGS[c.code]}</span>${esc(c.name)} · ${c.currency} · 1 ${esc(c.symbol)} ≈ NT$${rate()}`;

  // Google Login card
  const login = $('#homeLogin');
  if (isAuthed()) {
    login.innerHTML = '';
  } else {
    login.innerHTML = `<div class="card login-card">
      <p>請使用白名單 Google 帳號登入以解鎖翻譯功能</p>
      <button class="btn btn-google" data-act="googleLogin">${ICON.google}使用 Google 帳號登入</button>
      <small>登入一次即可長期維持登入狀態，不需重複輸入</small>
    </div>`;
  }

  // Upload area
  const n = state.images.length;
  const up = $('#homeUpload');
  if (!n) {
    up.innerHTML = `
      <div class="drop">${ICON.scrollArt}<p>最多 ${MAX_IMAGES} 張，可分頁拍攝，系統會自動合併</p></div>
      <div class="upload-actions">
        <button class="btn btn-primary" data-act="pickCamera">${ICON.camera}拍照新增菜單</button>
        <button class="btn btn-secondary" data-act="pickGallery">${ICON.gallery}從相簿上傳（可多選）</button>
      </div>`;
  } else {
    const thumbs = state.images.map((im, i) => `
      <div class="thumb"><button class="thumb-img" data-act="previewImg" data-idx="${i}" aria-label="放大檢視第 ${i + 1} 張"><img src="${im.dataUrl}" alt="菜單第 ${i + 1} 張"></button><span class="idx">${i + 1}</span>
        <button class="del" data-act="removeImg" data-id="${im.id}" aria-label="刪除第 ${i + 1} 張">×</button></div>`).join('');
    const addTile = n < MAX_IMAGES ? `<button class="thumb-add" data-act="pickCamera">${ICON.plus}補拍</button>` : '';
    up.innerHTML = `
      <div class="thumb-hint"><span>已選 ${n} / ${MAX_IMAGES} 張</span><span>點圖放大檢查 · 點 × 刪除</span></div>
      <div class="thumbs">${thumbs}${addTile}</div>
      <div class="upload-actions">
        <button class="btn btn-primary" data-act="startTranslate">${ICON.sparkle}開始翻譯（共 ${n} 張）</button>
        ${n < MAX_IMAGES ? `<button class="btn btn-secondary btn-sm" data-act="pickGallery">${ICON.gallery}從相簿再加入</button>` : ''}
      </div>`;
  }
}

function loadImg(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image load failed'));
    img.src = src;
  });
}
async function compress(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImg(url);
    const w = img.naturalWidth, h = img.naturalHeight;
    const s = Math.min(1, MAX_EDGE / Math.max(w, h));
    const cw = Math.round(w * s), ch = Math.round(h * s);
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, 0, 0, cw, ch);
    return cv.toDataURL('image/jpeg', JPEG_QUALITY);
  } finally { URL.revokeObjectURL(url); }
}
async function handleFiles(list) {
  const files = [...list].filter(f => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));
  if (!files.length) return;
  if (state.appendMode) {
    state.appendMode = false;
    closeSheet();
    const batch = [];
    let failed = 0;
    for (const f of files.slice(0, MAX_IMAGES)) {
      try { batch.push({ id: uid(), dataUrl: await compress(f) }); }
      catch { failed++; }
    }
    if (failed) toast(`有 ${failed} 張圖片無法讀取`);
    if (batch.length) await translateBatch(batch, { append: true });
    return;
  }
  const room = MAX_IMAGES - state.images.length;
  if (room <= 0) { toast(`最多 ${MAX_IMAGES} 張照片`); return; }
  if (files.length > room) toast(`最多 ${MAX_IMAGES} 張，已加入前 ${room} 張`);
  let failed = 0;
  for (const f of files.slice(0, room)) {
    try { state.images.push({ id: uid(), dataUrl: await compress(f) }); }
    catch { failed++; }
  }
  if (failed) toast(`有 ${failed} 張圖片無法讀取，請改用 JPEG 或重拍`);
  saveImages(); renderHome();
}

async function toAiBase64(dataUrl) {
  const img = await loadImg(dataUrl);
  const w = img.naturalWidth, h = img.naturalHeight;
  const s = Math.min(1, MAX_EDGE / Math.max(w, h));
  const cw = Math.round(w * s), ch = Math.round(h * s);
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch);
  ctx.drawImage(img, 0, 0, cw, ch);
  // 灰階 + 輕微對比增強（跨 iOS Safari 相容，減少檔案體積並讓暗光菜單字更清晰）
  const frame = ctx.getImageData(0, 0, cw, ch);
  const d = frame.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const v = Math.max(0, Math.min(255, Math.round((lum - 128) * AI_CONTRAST + 128)));
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(frame, 0, 0);
  return cv.toDataURL('image/jpeg', JPEG_QUALITY).split(',')[1];
}

async function parseSinglePage(base64) {
  const res = await fetch('/api/parse-menu', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      country: state.country,
      image: { mimeType: 'image/jpeg', data: base64 },
    }),
  });
  let data = null; try { data = await res.json(); } catch {}
  if (!res.ok) {
    const err = new Error(res.status === 413 ? '圖片太大，請重拍再試' : (data?.error || `翻譯失敗（${res.status}）`));
    err.status = res.status;
    throw err;
  }
  return data;
}

async function runPool(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      try { results[i] = { status: 'fulfilled', value: await fn(items[i], i) }; }
      catch (reason) { results[i] = { status: 'rejected', reason }; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function mergeMenus(pages) {
  const merged = {
    restaurantNameOriginal: null,
    currency: null,
    currencySymbol: null,
    serviceChargeNote: null,
    items: [],
  };
  const seen = new Map(); // normKey -> index in merged.items
  const normKey = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();

  for (const p of pages) {
    merged.restaurantNameOriginal ||= p.restaurantNameOriginal || null;
    merged.currency ||= p.currency || null;
    merged.currencySymbol ||= p.currencySymbol || null;
    merged.serviceChargeNote ||= p.serviceChargeNote || null;
    for (const it of p.items || []) {
      const k = normKey(it.originalName || it.translatedName);
      if (k && seen.has(k)) {
        const idx = seen.get(k);
        // 若重複品項原本沒價格、這頁有價格，就補上價格
        if (merged.items[idx].price == null && it.price != null) merged.items[idx].price = it.price;
        if (!merged.items[idx].description && it.description) merged.items[idx].description = it.description;
        continue;
      }
      if (k) seen.set(k, merged.items.length);
      merged.items.push({ ...it, id: `item-${merged.items.length + 1}` });
    }
  }
  return merged;
}

async function translateBatch(imgList, { append = false } = {}) {
  if (!imgList.length) return;
  if (!isAuthed()) { toast('請先使用 Google 帳號登入'); show('home'); return; }
  const total = imgList.length;
  const loadingText = $('#loadingText');
  const bg = $('#bgProgress');
  loadingText.textContent = total > 1 ? `正在預處理並翻譯 ${total} 張菜單…` : '辨識與翻譯菜單中，約需 4–12 秒';
  showLoading(true);
  let openedEarly = false;
  let okCount = 0;
  let errCount = 0;
  let firstErr = null;
  const okPages = [];

  try {
    const payloads = await Promise.all(imgList.map(im => toAiBase64(im.dataUrl)));
    let remaining = total;

    const updateBg = () => {
      if (!openedEarly) return;
      if (remaining > 0) {
        bg.textContent = `其餘 ${remaining} / ${total} 頁翻譯中，完成會自動接在下方…`;
        bg.classList.remove('hidden');
      } else {
        bg.classList.add('hidden');
      }
    };

    await runPool(payloads, MAX_CONCURRENCY, async (b64) => {
      try {
        const page = await parseSinglePage(b64);
        okCount++;
        remaining--;
        if (!append && total > 1) {
          if (!openedEarly) {
            openedEarly = true;
            showLoading(false);
            acceptMenu(page);
            updateBg();
          } else if (state.menu) {
            const y = window.scrollY;
            appendToMenu([page]);
            saveSession();
            if (state.screen === 'menu') {
              renderMenu({ animate: false });
              window.scrollTo(0, y);
            }
            updateBg();
          }
        } else {
          okPages.push(page);
          if (total > 1) loadingText.textContent = `辨識與翻譯菜單中（已完成 ${okCount + errCount} / ${total} 張）…`;
        }
      } catch (err) {
        errCount++;
        remaining--;
        if (!firstErr) firstErr = err;
        updateBg();
      }
    });

    bg.classList.add('hidden');
    if (!okCount) {
      if (firstErr?.status === 401) { clearLocalUser(); throw new Error(firstErr.message || '請先使用 Google 帳號登入'); }
      throw firstErr || new Error('翻譯失敗，請稍後再試');
    }

    if (append && state.menu) {
      const added = appendToMenu(okPages);
      state.images = state.images.concat(imgList);
      saveImages(); saveSession(); renderMenu({ animate: false });
      toast(added ? `已追加 ${added} 道新菜色` : '沒有偵測到新的菜色（重複品項已略過）', 3200);
    } else if (!openedEarly) {
      const merged = okPages.length === 1 ? okPages[0] : mergeMenus(okPages);
      acceptMenu(merged);
    } else if (!errCount) {
      toast(`全部 ${total} 頁翻譯完成！`, 2600);
    }

    if (errCount) {
      toast(`已完成 ${okCount} / ${total} 張（有 ${errCount} 張辨識失敗）`, 4500);
    }
  } catch (err) {
    toast(err.message && !/Failed to fetch|NetworkError|Load failed/i.test(err.message) ? err.message : '網路連線失敗，請稍後再試', 4000);
  } finally {
    bg.classList.add('hidden');
    showLoading(false);
  }
}

function appendToMenu(pages) {
  const m = state.menu;
  const normKey = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const seen = new Map();
  m.items.forEach((it, idx) => { const k = normKey(it.originalName || it.translatedName); if (k) seen.set(k, idx); });
  let nextNum = m.items.reduce((mx, it) => Math.max(mx, parseInt(String(it.id).replace(/\D/g, ''), 10) || 0), m.items.length);
  let added = 0;

  for (const p of pages) {
    m.restaurantNameOriginal ||= p.restaurantNameOriginal || null;
    m.serviceChargeNote ||= p.serviceChargeNote || null;
    for (const raw of p.items || []) {
      const orig = raw.originalName || '';
      const trans = raw.translatedName || orig;
      const k = normKey(orig || trans);
      const price = typeof raw.price === 'number' && isFinite(raw.price) ? raw.price : null;
      if (k && seen.has(k)) {
        const idx = seen.get(k);
        if (m.items[idx].price == null && price != null) m.items[idx].price = price;
        if (!m.items[idx].description && raw.description) m.items[idx].description = raw.description;
        continue;
      }
      nextNum++;
      const item = { id: `item-${nextNum}`, category: raw.category || '其他', originalName: orig, translatedName: trans, description: raw.description || '', price };
      if (k) seen.set(k, m.items.length);
      m.items.push(item);
      added++;
    }
  }
  return added;
}

const startTranslate = () => translateBatch(state.images, { append: false });

function acceptMenu(data) {
  const items = (Array.isArray(data?.items) ? data.items : []).map((it, i) => ({
    id: String(it.id || `item-${i + 1}`),
    category: it.category || '其他',
    originalName: it.originalName || '',
    translatedName: it.translatedName || it.originalName || '',
    description: it.description || '',
    price: typeof it.price === 'number' && isFinite(it.price) ? it.price : null,
  }));
  if (!items.length) { toast('沒有辨識到菜色，請靠近一點、光線充足後重拍', 4000); return; }
  state.menu = {
    restaurantNameOriginal: data.restaurantNameOriginal || null,
    currency: data.currency || C().currency,
    currencySymbol: data.currencySymbol || C().symbol,
    serviceChargeNote: data.serviceChargeNote || null,
    items,
  };
  state.qty = {}; state.overrides = {}; state.onlySelected = false;
  state.tipPct = state.menu.serviceChargeNote ? 0 : 10;
  saveSession();
  show('menu');
  if (state.menu.currency && state.menu.currency !== C().currency) {
    toast(`注意：菜單幣別為 ${state.menu.currency}，與所選國家（${C().currency}）不同，可在右上角切換國家`, 5000);
  }
}

function showLoading(on) { $('#loading').classList.toggle('hidden', !on); }

/* ======================= Screen 2: Scroll Menu ======================= */
function priceHtml(it) {
  const p = priceOf(it);
  const edited = Object.prototype.hasOwnProperty.call(state.overrides, it.id) ? '<span class="edited">已修改</span>' : '';
  if (p == null) return `<button class="price" data-act="editPrice" data-id="${esc(it.id)}"><span class="none">價格未顯示</span>${ICON.pen}</button>`;
  return `<button class="price" data-act="editPrice" data-id="${esc(it.id)}"><span class="amt">${fmtLocal(p)}</span><span class="twd">≈ ${fmtTWD(p * rate())}</span>${edited}${ICON.pen}</button>`;
}
function qtyHtml(id, dark = false) {
  const q = state.qty[id] || 0;
  if (!q && !dark) return `<button class="add-btn" data-act="inc" data-id="${esc(id)}" aria-label="加入">+</button>`;
  return `<div class="stepper${dark ? ' dark' : ''}"><button data-act="dec" data-id="${esc(id)}" aria-label="減少">−</button><span class="n">${q}</span><button data-act="inc" data-id="${esc(id)}" aria-label="增加">+</button></div>`;
}
function itemHtml(it) {
  const q = state.qty[it.id] || 0;
  return `<div class="item${q ? ' selected' : ''}" data-item="${esc(it.id)}">
    <div>
      <div class="zh">${esc(it.translatedName)}</div>
      ${it.originalName ? `<div class="orig">${esc(it.originalName)}</div>` : ''}
      ${it.description ? `<div class="desc">${esc(it.description)}</div>` : ''}
      ${priceHtml(it)}
    </div>
    <div class="qty-col">${qtyHtml(it.id)}</div>
  </div>`;
}

let catObserver = null;
function setActiveCatTab(targetId) {
  const tabsEl = $('#catTabs'); if (!tabsEl) return;
  let active = null;
  tabsEl.querySelectorAll('.cat-tab[data-target]').forEach(b => {
    const on = b.dataset.target === targetId;
    b.classList.toggle('on', on);
    if (on) active = b;
  });
  active?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
}

function renderCatTabs(entries) {
  const tabsEl = $('#catTabs');
  const selCount = calc().count;
  if (!selCount && state.onlySelected) state.onlySelected = false;
  if (entries.length < 2 && !selCount) {
    tabsEl.classList.add('hidden');
    tabsEl.innerHTML = '';
    return;
  }
  tabsEl.classList.remove('hidden');
  const selBtn = selCount ? `<button class="cat-tab sel-filter${state.onlySelected ? ' on' : ''}" data-act="toggleOnlySelected">已選 (${selCount})</button>` : '';
  const catBtns = entries.length >= 2
    ? entries.map(([cat], i) => `<button class="cat-tab${!state.onlySelected && i === 0 ? ' on' : ''}" data-act="jumpCat" data-target="cat-${i}">${esc(cat)}</button>`).join('')
    : '';
  tabsEl.innerHTML = selBtn + catBtns;
}

function renderMenu({ animate = true } = {}) {
  const m = state.menu;
  if (!m) { show('home'); return; }
  $('#menuTitle').textContent = m.restaurantNameOriginal || '翻譯菜單';
  $('#menuSub').textContent = `${C().name} · ${m.items.length} 道`;

  if (state.onlySelected && !calc().count) state.onlySelected = false;
  const allGroups = new Map();
  for (const it of m.items) { if (!allGroups.has(it.category)) allGroups.set(it.category, []); allGroups.get(it.category).push(it); }
  const allEntries = [...allGroups];
  renderCatTabs(allEntries);

  const visibleItems = state.onlySelected ? m.items.filter(it => state.qty[it.id] > 0) : m.items;
  const groups = new Map();
  for (const it of visibleItems) { if (!groups.has(it.category)) groups.set(it.category, []); groups.get(it.category).push(it); }
  const entries = [...groups];
  const body = entries.map(([cat, items], i) => `<div class="cat" id="cat-${i}">${esc(cat)}</div>${items.map(itemHtml).join('')}`).join('');

  $('#menuBody').innerHTML = `
    <div class="scroll${animate ? '' : ' no-anim'}">
      <div class="rod top"></div>
      <div class="paper">
        <div class="stamp"><b>翻譯完成</b><span>OK</span></div>
        <div class="rest-head">
          <h2>${esc(m.restaurantNameOriginal || '本日菜單')}</h2>
        </div>
        <div class="ornament"><span>❦</span></div>
        ${m.serviceChargeNote ? `<p class="svc-note">⚜ ${esc(m.serviceChargeNote)}</p>` : ''}
        ${body || '<div class="menu-empty">沒有品項</div>'}
      </div>
      <div class="rod bottom"></div>
    </div>
    <div style="margin:18px 8px 4px">
      <button class="btn btn-secondary btn-sm" data-act="openAddPages">${ICON.plus}加拍更多頁（酒單／下一頁）</button>
    </div>`;
  renderMenuSum();

  // Scroll Spy：滑動菜單時自動高亮當前分類
  catObserver?.disconnect();
  catObserver = null;
  if (!state.onlySelected && entries.length >= 2 && 'IntersectionObserver' in window) {
    catObserver = new IntersectionObserver(obs => {
      for (const e of obs) {
        if (e.isIntersecting) { setActiveCatTab(e.target.id); break; }
      }
    }, { rootMargin: '-115px 0px -70% 0px', threshold: 0 });
    entries.forEach((_, i) => { const el = document.getElementById(`cat-${i}`); if (el) catObserver.observe(el); });
  }
}
function renderMenuSum() {
  const t = calc();
  $('#menuSum').innerHTML = `<div class="l1">已選 <b>${t.count}</b> 道${t.unpriced ? `（${t.unpriced} 項未計價）` : ''}</div>
    <div class="l2">${fmtLocal(t.sub)} <small>≈ ${fmtTWD(t.sub * rate())}</small></div>`;
  $('#toOrderBtn').disabled = t.count === 0;
  const selBtn = $('#catTabs .sel-filter');
  if (selBtn) selBtn.textContent = `已選 (${t.count})`;
}
function refreshItem(id) {
  const hadSelBtn = !!$('#catTabs .sel-filter');
  const count = calc().count;
  if (state.onlySelected || (count > 0) !== hadSelBtn) {
    const y = window.scrollY;
    renderMenu({ animate: false });
    window.scrollTo(0, y);
    return;
  }
  const el = document.querySelector(`[data-item="${CSS.escape(id)}"]`);
  const it = itemById(id);
  if (el && it) el.outerHTML = itemHtml(it);
  renderMenuSum();
}

function changeQty(id, d) {
  const q = Math.max(0, Math.min(99, (state.qty[id] || 0) + d));
  if (q) state.qty[id] = q; else delete state.qty[id];
  saveSession();
  if (state.screen === 'menu') refreshItem(id); else renderOrder();
}

/* ======================= Screen 3: Order ======================= */
function selectedItems() { return (state.menu?.items || []).filter(it => state.qty[it.id] > 0); }

function renderOrder() {
  const items = selectedItems();
  const t = calc();
  const body = $('#orderBody');
  $('#toStaffBtn').disabled = !items.length;
  if (!items.length) {
    body.innerHTML = `<div class="empty-state"><p>還沒有點任何餐點</p><button class="btn btn-secondary btn-sm" style="width:auto;margin:12px auto 0" data-act="backToMenu">回到菜單</button></div>`;
    return;
  }
  const list = items.map(it => {
    const q = state.qty[it.id]; const p = priceOf(it);
    return `<div class="o-item">
      <div><div class="zh">${esc(it.translatedName)}</div><div class="orig">${esc(it.originalName)}</div></div>
      <div class="sub">${p == null ? '—' : fmtLocal(p * q)}${p == null ? '<small>價格未顯示</small>' : `<small>≈ ${fmtTWD(p * q * rate())}</small>`}</div>
      <div class="ctrls"><span class="unit">${p == null ? '單價未知' : '單價 ' + fmtLocal(p)}</span>
        <div class="ctrls-r">${qtyHtml(it.id, true)}<button class="trash" data-act="removeItem" data-id="${esc(it.id)}" aria-label="移除">${ICON.trash}</button></div></div>
    </div>`;
  }).join('');

  const isCustom = state.tipCustomMode || !TIP_PRESETS.includes(state.tipPct);
  const tipOpts = TIP_PRESETS.map(p => `<option value="${p}"${!isCustom && state.tipPct === p ? ' selected' : ''}>${p}%</option>`).join('')
    + `<option value="custom"${isCustom ? ' selected' : ''}>自訂 %</option>`;
  const note = state.menu.serviceChargeNote ? `<p class="hint-brass">⚜ <span>${esc(state.menu.serviceChargeNote)}</span></p>` : '';

  const people = Math.max(1, state.people);
  const per = t.total / people;

  body.innerHTML = `
    <div class="section-head">
      <div class="section-title">已選餐點（${t.count} 份）</div>
      <button class="clear-link" data-act="clearOrder">清空訂單</button>
    </div>
    <div class="card">${list}</div>

    <div class="section-title">總計與小費</div>
    <div class="card rows">
      <div class="row sub"><span>餐點小計</span><span>${fmtLocal(t.sub)}</span></div>
      <div class="row tip-row">
        <div class="tip-ctl">
          <label for="tipSelect">服務費 / 小費</label>
          <select id="tipSelect" class="tip-select" aria-label="選擇小費比例">${tipOpts}</select>
        </div>
        <span id="tipAmtVal">${fmtLocal(t.tip)}</span>
      </div>
      ${isCustom ? `<div class="tip-custom">
        <label for="tipCustomInput">自訂比例</label>
        <div class="tip-input-wrap">
          <input class="field" id="tipCustomInput" type="number" inputmode="decimal" step="any" min="0" max="100" value="${state.tipPct}" placeholder="例如 8">
          <span>%</span>
        </div>
      </div>` : ''}
      ${note}
      <div class="row total"><span>含小費總額</span><span id="totalAmtVal">${fmtLocal(t.total)}</span></div>
      <div class="twd-line" id="totalTwdVal">≈ ${fmtTWD(t.total * rate())}</div>
      ${t.unpriced ? `<div class="warn">※ 有 ${t.unpriced} 份餐點價格未顯示，未計入總額（可回菜單點價格手動輸入）</div>` : ''}
    </div>

    <div class="section-title">平分試算</div>
    <div class="card">
      <div class="split"><span>平分人數</span>
        <div class="stepper dark"><button data-act="peopleDec" aria-label="減少人數">−</button><span class="n">${people}</span><button data-act="peopleInc" aria-label="增加人數">+</button></div>
      </div>
      <div class="split per"><span>每人約</span><div class="per-amt" id="perAmtVal">${fmtLocal(per)}<small>≈ ${fmtTWD(per * rate())}</small></div></div>
    </div>`;

  $('#tipSelect')?.addEventListener('change', e => {
    const v = e.target.value;
    if (v === 'custom') {
      state.tipCustomMode = true;
      renderOrder();
      setTimeout(() => { const inp = $('#tipCustomInput'); inp?.focus(); inp?.select(); }, 50);
    } else {
      state.tipCustomMode = false;
      state.tipPct = Number(v);
      saveSession();
      renderOrder();
    }
  });
  $('#tipCustomInput')?.addEventListener('input', e => {
    const raw = e.target.value.trim().replace(',', '.');
    const v = raw === '' ? 0 : parseFloat(raw);
    if (!(v >= 0 && v <= 100)) return;
    state.tipPct = Math.round(v * 10) / 10;
    saveSession();
    const nt = calc();
    const nper = nt.total / Math.max(1, state.people);
    $('#tipAmtVal').textContent = fmtLocal(nt.tip);
    $('#totalAmtVal').textContent = fmtLocal(nt.total);
    $('#totalTwdVal').textContent = `≈ ${fmtTWD(nt.total * rate())}`;
    $('#perAmtVal').innerHTML = `${fmtLocal(nper)}<small>≈ ${fmtTWD(nper * rate())}</small>`;
  });
}

/* ======================= Screen 4: Staff ======================= */
function renderStaff() {
  const c = C(); const items = selectedItems(); const t = calc();
  const lines = items.map(it => {
    const q = state.qty[it.id]; const name = it.originalName || it.translatedName;
    const chk = !!state.staffChecked[it.id];
    return `<div class="s-line${chk ? ' checked' : ''}">
      <button class="s-pick" data-act="toggleStaffCheck" data-id="${esc(it.id)}" aria-pressed="${chk}">
        <span class="s-chk" aria-hidden="true">✓</span>
        <span class="q">${q} ×</span>
        <div class="nm">${esc(name)}<div class="zhs">${esc(it.translatedName)}</div></div>
      </button>
      <button class="speaker" data-act="say" data-say="${esc(q + ' ' + name)}" aria-label="朗讀">${ICON.speaker}</button></div>`;
  }).join('');
  const allText = items.map(it => `${state.qty[it.id]} ${it.originalName || it.translatedName}`).join('. ');
  const rest = state.menu?.restaurantNameOriginal;

  $('#staffBody').innerHTML = `
    <div class="staff-head">
      <div><h2>${esc(c.orderTitle)}</h2>${rest ? `<div class="rest">${esc(rest)}</div>` : ''}</div>
      ${items.length ? `<button class="say-all" data-act="say" data-say="${esc(allText)}">${ICON.speaker}全部朗讀</button>` : ''}
    </div>
    ${lines || '<p style="color:var(--ink-2);padding:20px 0">尚未點餐</p>'}
    <div class="s-total"><span class="lbl">${esc(c.totalLabel)}</span>
      <span class="val">${fmtLocal(t.sub)}<small>≈ ${fmtTWD(t.sub * rate())}</small></span></div>
    ${t.tip > 0 ? `<div class="s-tip">含 ${state.tipPct}% 小費：${fmtLocal(t.total)}（≈ ${fmtTWD(t.total * rate())}）</div>` : ''}
    <div class="phrases">
      ${c.phrases.map(ph => `<button class="phrase" data-act="say" data-say="${esc(ph.p)}"><div class="phrase-top"><span class="k">${esc(ph.k)}</span><span class="speaker">${ICON.speaker}</span></div><div class="p">${esc(ph.p)}</div></button>`).join('')}
    </div>`;
}

/* ======================= Speech ======================= */
let voices = [];
function loadVoices() { try { voices = speechSynthesis.getVoices(); } catch {} }
if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
function speak(text) {
  if (!('speechSynthesis' in window)) { toast('此瀏覽器不支援語音朗讀'); return; }
  const lang = C().lang;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang; u.rate = 0.9;
  const norm = l => l.replace('_', '-').toLowerCase();
  const v = voices.find(v => norm(v.lang) === lang.toLowerCase()) || voices.find(v => norm(v.lang).startsWith(lang.slice(0, 2)));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}

/* ======================= Sheets ======================= */
function openSheet(html, onMount) {
  $('#sheetBody').innerHTML = html;
  const bd = $('#sheet'); bd.classList.add('open'); bd.setAttribute('aria-hidden', 'false');
  onMount?.($('#sheetBody'));
}
function closeSheet() { const bd = $('#sheet'); bd.classList.remove('open'); bd.setAttribute('aria-hidden', 'true'); }

function openCountry() {
  const rows = Object.values(COUNTRIES).map(c => `
    <button class="c-row${c.code === state.country ? ' on' : ''}" data-act="pickCountry" data-code="${c.code}">
      <span class="flag-circle">${FLAGS[c.code]}</span>
      <span><div class="nm">${c.name} <span class="muted">${c.code}</span></div><div class="meta">${c.currency}（${c.symbol}）· 1 ${c.symbol} ≈ NT$${state.rates[c.code]}</div></span>
      ${c.code === state.country ? '<span class="chk">✓</span>' : ''}
    </button>`).join('');
  openSheet(`<h3>選擇用餐國家</h3>${rows}<p class="muted" style="margin-top:14px">切換國家會改變幣別、匯率、語音朗讀與常用語。</p>`);
}

function openAddPages() {
  openSheet(`<h3>加拍更多頁</h3>
    <p class="muted" style="margin-top:0">新翻譯的菜色會直接接在這份菜單後面，已選餐點與修改過的價格都會保留。</p>
    <div class="upload-actions">
      <button class="btn btn-primary" data-act="appendCamera">${ICON.camera}拍照新增一頁</button>
      <button class="btn btn-secondary" data-act="appendGallery">${ICON.gallery}從相簿選擇（可多選）</button>
    </div>`);
}

function openSettings() {
  const authBlock = isAuthed()
    ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
        <span class="ok" style="color:#8FC2A5;font-size:13.5px;word-break:break-all">● 已登入（${esc(state.user.email)}）</span>
        <button class="btn btn-ghost btn-sm" style="width:auto" data-act="googleLogout">登出</button>
      </div>`
    : `<button class="btn btn-google btn-sm" data-act="googleLogin">${ICON.google}使用 Google 帳號登入</button>`;
  const rates = Object.values(COUNTRIES).map(c => `
    <div class="rate-row"><span class="mini-flag">${FLAGS[c.code]}</span>
      <label for="rate-${c.code}">${c.name}：1 ${c.symbol} = NT$</label>
      <input class="field" id="rate-${c.code}" data-rate="${c.code}" type="number" inputmode="decimal" step="any" min="0" value="${state.rates[c.code]}"></div>`).join('');
  openSheet(`<h3>設定</h3>
    <h4>Google 帳號</h4>${authBlock}
    <h4>匯率（台幣參考價）</h4>${rates}
    <div class="sheet-actions"><button class="btn btn-ghost btn-sm" data-act="resetRates">恢復預設匯率</button><button class="btn btn-secondary btn-sm" data-act="closeSheet">完成</button></div>`,
    root => {
      root.querySelectorAll('[data-rate]').forEach(inp => inp.addEventListener('change', () => {
        const v = parseFloat(inp.value);
        if (v > 0) { state.rates[inp.dataset.rate] = v; LS.set('ms.rates', state.rates); renderCurrent(); }
        else { inp.value = state.rates[inp.dataset.rate]; toast('請輸入大於 0 的數字'); }
      }));
    });
}

function openPriceEditor(id) {
  const it = itemById(id); if (!it) return;
  const cur = priceOf(it);
  const hasOverride = Object.prototype.hasOwnProperty.call(state.overrides, id);
  openSheet(`<h3>修改價格</h3>
    <p style="margin:0;color:var(--paper);font-weight:700">${esc(it.translatedName)}</p>
    <p class="muted serif" style="margin:2px 0 14px;font-style:italic">${esc(it.originalName)}</p>
    <label class="muted" for="priceInput">單價（${C().currency}）${it.price != null ? `・辨識值 ${fmtLocal(it.price)}` : '・菜單上未辨識到價格'}</label>
    <input class="field wide" id="priceInput" type="number" inputmode="decimal" step="any" min="0" value="${cur ?? ''}" placeholder="輸入價格" style="margin-top:8px">
    <div class="sheet-actions">
      ${hasOverride ? `<button class="btn btn-ghost btn-sm" data-act="resetPrice" data-id="${esc(id)}">恢復辨識值</button>` : ''}
      <button class="btn btn-primary btn-sm" data-act="savePrice" data-id="${esc(id)}">儲存</button>
    </div>`, root => setTimeout(() => root.querySelector('#priceInput').focus(), 250));
}

/* ======================= Lightbox ======================= */
function openLightbox(startIdx = 0) { state.lb = { idx: startIdx, zoom: 1 }; $('#lightbox').classList.remove('hidden'); renderLightbox(); }
function renderLightbox() {
  const n = state.images.length; const stage = $('#lbStage');
  $('#lbBottom').classList.toggle('hidden', !n);
  if (!n) { $('#lbCount').textContent = ''; stage.innerHTML = '<div class="lb-empty">此裝置上沒有保存原圖（可能因儲存空間不足而未保存）。</div>'; return; }
  state.lb.idx = (state.lb.idx + n) % n;
  $('#lbCount').textContent = `第 ${state.lb.idx + 1} / ${n} 張 · ${Math.round(state.lb.zoom * 100)}%`;
  stage.innerHTML = `<img src="${state.images[state.lb.idx].dataUrl}" alt="菜單原圖" style="width:${state.lb.zoom * 100}%">`;
  stage.querySelector('img').addEventListener('dblclick', () => { state.lb.zoom = state.lb.zoom > 1 ? 1 : 2.5; renderLightbox(); });
}
function zoomLb(f) { state.lb.zoom = Math.max(1, Math.min(4, +(state.lb.zoom * f).toFixed(2))); renderLightbox(); }

/* ======================= Auth (Google Whitelist) ======================= */
function clearLocalUser() {
  state.user = null;
  LS.del('ms.user');
  renderCurrent();
}
function googleLogin() {
  window.location.href = '/api/auth/login';
}
async function googleLogout() {
  try { await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }); } catch {}
  clearLocalUser();
  closeSheet();
  toast('已登出');
}
async function checkAuth() {
  const params = new URLSearchParams(window.location.search);
  const authErr = params.get('auth_error');
  if (authErr) {
    const msgs = {
      not_allowed: '此 Google 帳號不在白名單中，請聯繫管理員',
      cancelled: '已取消 Google 登入',
      state: '登入驗證逾時，請再試一次',
      config: '伺服器尚未設定 Google 登入環境變數',
      failed: 'Google 登入失敗，請稍後再試',
    };
    toast(msgs[authErr] || 'Google 登入失敗', 4500);
    params.delete('auth_error');
    const clean = window.location.pathname + (params.toString() ? '?' + params.toString() : '') + window.location.hash;
    window.history.replaceState({}, '', clean);
  }
  try {
    const res = await fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      state.user = data.authenticated ? data.user : null;
      if (state.user) LS.set('ms.user', state.user); else LS.del('ms.user');
    }
  } catch {
    // 離線時沿用本地快取狀態以利瀏覽已翻譯菜單
  } finally {
    state.authChecked = true;
    renderCurrent();
  }
}

/* ======================= Actions ======================= */
const actions = {
  openCountry, openSettings, openAddPages, closeSheet, startTranslate,
  openLightbox: () => openLightbox(0),
  previewImg: el => openLightbox(Number(el.dataset.idx) || 0),
  pickCamera: () => { state.appendMode = false; if (state.images.length >= MAX_IMAGES) return toast(`最多 ${MAX_IMAGES} 張照片`); $('#camInput').click(); },
  pickGallery: () => { state.appendMode = false; if (state.images.length >= MAX_IMAGES) return toast(`最多 ${MAX_IMAGES} 張照片`); $('#galInput').click(); },
  appendCamera: () => { state.appendMode = true; $('#camInput').click(); },
  appendGallery: () => { state.appendMode = true; $('#galInput').click(); },
  googleLogin, googleLogout,
  removeImg: el => { state.images = state.images.filter(i => i.id !== el.dataset.id); saveImages(); renderHome(); },
  pickCountry: el => {
    state.country = el.dataset.code; LS.set('ms.country', state.country);
    closeSheet(); renderFlags(); renderCurrent();
    toast(`已切換為 ${C().name}（${C().currency}）`);
  },
  resetRates: () => { state.rates = defaultRates(); LS.set('ms.rates', state.rates); openSettings(); renderCurrent(); toast('已恢復預設匯率'); },
  newMenu: () => {
    if (calc().count && !confirm('目前的點餐內容會被清除，確定要拍新菜單嗎？')) return;
    state.menu = null; state.qty = {}; state.overrides = {}; state.images = []; state.staffChecked = {};
    saveSession(); saveImages(); show('home');
  },
  inc: el => changeQty(el.dataset.id, 1),
  dec: el => changeQty(el.dataset.id, -1),
  jumpCat: el => {
    const target = el.dataset.target;
    if (state.onlySelected) {
      state.onlySelected = false;
      renderMenu({ animate: false });
    }
    setActiveCatTab(target);
    document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },
  toggleOnlySelected: () => {
    state.onlySelected = !state.onlySelected;
    renderMenu({ animate: false });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },
  removeItem: el => { delete state.qty[el.dataset.id]; saveSession(); renderOrder(); },
  editPrice: el => openPriceEditor(el.dataset.id),
  savePrice: el => {
    const raw = $('#priceInput').value.trim().replace(',', '.');
    const v = parseFloat(raw);
    if (raw === '') state.overrides[el.dataset.id] = null;
    else if (v >= 0) state.overrides[el.dataset.id] = v;
    else return toast('請輸入有效的價格');
    saveSession(); closeSheet(); renderCurrent();
  },
  resetPrice: el => { delete state.overrides[el.dataset.id]; saveSession(); closeSheet(); renderCurrent(); },
  toOrder: () => { if (calc().count) show('order'); },
  backToMenu: () => show('menu'),
  toStaff: () => { if (calc().count) show('staff'); },
  backToOrder: () => { try { speechSynthesis.cancel(); } catch {} show('order'); },
  clearOrder: () => { if (!confirm('確定要清空所有已選餐點嗎？')) return; state.qty = {}; state.staffChecked = {}; saveSession(); show('menu'); },
  toggleStaffCheck: el => {
    const id = el.dataset.id;
    state.staffChecked[id] = !state.staffChecked[id];
    renderStaff();
  },
  peopleInc: () => { state.people = Math.min(50, state.people + 1); LS.set('ms.people', state.people); renderOrder(); },
  peopleDec: () => { state.people = Math.max(1, state.people - 1); LS.set('ms.people', state.people); renderOrder(); },
  say: el => speak(el.dataset.say),
  lbClose: () => $('#lightbox').classList.add('hidden'),
  lbPrev: () => { state.lb.idx--; state.lb.zoom = 1; renderLightbox(); },
  lbNext: () => { state.lb.idx++; state.lb.zoom = 1; renderLightbox(); },
  lbZoomIn: () => zoomLb(1.5),
  lbZoomOut: () => zoomLb(1 / 1.5),
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el, e); }
});
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeSheet(); $('#lightbox').classList.add('hidden'); }
  if (e.key === 'Enter') {
    if ($('#sheet').classList.contains('open')) {
      if (e.target.id === 'priceInput') $('[data-act="savePrice"]')?.click();
    }
  }
});
['camInput', 'galInput'].forEach(id => $('#' + id).addEventListener('change', async e => {
  const files = e.target.files; if (files?.length) await handleFiles(files);
  e.target.value = '';
}));

/* ======================= Boot ======================= */
show(state.menu ? 'menu' : 'home');
checkAuth();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
