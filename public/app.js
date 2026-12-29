import {
  MAX_IMAGES,
  MAX_CONCURRENCY,
  TIP_PRESETS,
  CURRENCIES,
  EXTRA_CURRENCIES,
  COUNTRIES,
  FLAGS,
  ICON,
} from './js/config.js';
import {
  LS,
  defaultRates,
  loadSavedSession,
  saveSession as persistSession,
  saveImages as persistImages,
  loadLastMenu,
  saveLastMenu,
  clearLastMenu,
  loadHistory,
  upsertHistoryRecord,
  deleteHistoryRecord,
} from './js/storage.js';
import { exportReceiptPng } from './js/receipt.js';
import {
  compress,
  toAiImage,
  parseSinglePage,
  runPool,
  mergeMenus,
  fetchMe,
  postLogout,
} from './js/api.js';

/* ======================= State ======================= */
const initCountry = COUNTRIES[LS.get('ms.country', 'US')] ? LS.get('ms.country', 'US') : 'US';
const state = {
  country: initCountry,
  rates: Object.assign(defaultRates(), LS.get('ms.currencyRates', {})),
  people: LS.get('ms.people', 5),
  roundSplit: !!LS.get('ms.roundSplit', false),
  images: LS.get('ms.images', []), // [{ id, dataUrl }]
  menu: null,
  sessionId: null,
  qty: {},
  overrides: {},
  tipPct: COUNTRIES[initCountry].defaultTip ?? 10,
  tipCustomMode: false,
  onlySelected: false,
  staffChecked: {},
  failedPages: [], // [{ id, dataUrl }] — 翻譯失敗可一鍵重試
  user: LS.get('ms.user', null),
  authChecked: false,
  appendMode: false,
  lb: { idx: 0, zoom: 1 },
  screen: 'home',
  prevScreen: 'home',
  speakingKey: null,
};

const saved = loadSavedSession();
if (saved) Object.assign(state, saved);

const saveSession = () => persistSession(state);
const saveImages = () => persistImages(state.images);

/* ======================= Helpers ======================= */
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const C = () => COUNTRIES[state.country];
const curInfo = (code) => CURRENCIES[code] || EXTRA_CURRENCIES[code] || null;
const activeCurrency = () => (state.screen !== 'home' && state.menu?.currency) ? state.menu.currency.toUpperCase() : C().currency;
const activeSymbol = () => (state.screen !== 'home' && state.menu?.currencySymbol) || curInfo(activeCurrency())?.symbol || activeCurrency();
const rateOf = (code) => {
  const r = Number(state.rates[code]);
  if (r > 0) return r;
  return curInfo(code)?.rate || C().rate;
};
const rate = () => rateOf(activeCurrency());
const uid = () => Math.random().toString(36).slice(2, 10);

function fmtLocalBy(n, code, symbol) {
  const cur = String(code || 'USD').toUpperCase();
  const info = curInfo(cur);
  const sym = symbol || info?.symbol || cur;
  const d = info ? info.decimals : (['USD', 'EUR', 'GBP', 'CHF'].includes(cur) ? 2 : 0);
  const s = new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
  return info?.prefix || ['$', '€', '£', '¥'].includes(sym) ? `${sym}${s}` : `${s} ${sym}`;
}
function fmtLocal(n) { return fmtLocalBy(n, activeCurrency(), activeSymbol()); }
const fmtTWD = (n) => 'NT$' + Math.round(n).toLocaleString('en-US');
function fmtShortDate(ts) {
  const d = new Date(ts || Date.now());
  const pad = (x) => String(x).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const priceOf = (it) => (Object.prototype.hasOwnProperty.call(state.overrides, it.id) ? state.overrides[it.id] : it.price);
const itemById = (id) => state.menu?.items.find((i) => i.id === id);

function calc() {
  let count = 0; let sub = 0; let unpriced = 0;
  for (const it of state.menu?.items || []) {
    const q = state.qty[it.id] || 0;
    if (!q) continue;
    count += q;
    const p = priceOf(it);
    if (p == null) unpriced += q; else sub += p * q;
  }
  const tip = sub * (state.tipPct / 100);
  return { count, sub, tip, total: sub + tip, unpriced };
}

function calcSplit(total, people) {
  const raw = total / Math.max(1, people);
  const info = curInfo(activeCurrency());
  const decimals = info ? info.decimals : (['USD', 'EUR', 'GBP', 'CHF'].includes(activeCurrency()) ? 2 : 0);
  const rounded = decimals === 0
    ? (raw >= 100 ? Math.ceil(raw / 10) * 10 : Math.ceil(raw))
    : Math.ceil(raw);
  return { raw, rounded, per: state.roundSplit ? rounded : raw };
}

let toastTimer;
function toast(msg, ms = 2800) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

const isAuthed = () => !!(state.user && state.user.email);

/* ======================= Navigation ======================= */
const RENDER = { home: renderHome, menu: renderMenu, order: renderOrder, staff: renderStaff, phrases: renderPhrases };
function show(name) {
  if (state.screen !== name) stopSpeech();
  state.screen = name;
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === 'screen-' + name));
  RENDER[name]();
  window.scrollTo(0, 0);
}
function renderCurrent() { RENDER[state.screen](); }

/* ======================= Screen 1: Home ======================= */
function renderFlags() {
  document.querySelectorAll('[data-flag]').forEach((el) => { el.innerHTML = FLAGS[state.country]; });
  document.querySelectorAll('[data-code]').forEach((el) => { el.textContent = state.country; });
}

function renderHome() {
  renderFlags();
  const c = C();
  $('#countryHint').innerHTML = `<button class="country-pill" data-act="openCountry" aria-label="變更國家與匯率設定">
    <span class="mini-flag">${FLAGS[c.code]}</span>
    <span>${esc(c.name)} · 預設 ${c.currency} · 1 ${esc(c.symbol)} ≈ NT$${rateOf(c.currency)}</span>
    ${ICON.chevronRight}
  </button>`;

  const login = $('#homeLogin');
  const up = $('#homeUpload');
  const lastBox = $('#homeLastOrder');

  if (!isAuthed()) {
    login.innerHTML = `<div class="card login-card">
      <p>請使用白名單 Google 帳號登入以解鎖翻譯功能</p>
      <button class="btn btn-google" data-act="googleLogin">${ICON.google}使用 Google 帳號登入</button>
      <small>登入一次即可長期維持登入狀態，不需重複輸入</small>
    </div>`;
    up.innerHTML = '';
    if (lastBox) lastBox.innerHTML = '';
    return;
  }

  login.innerHTML = '';
  const n = state.images.length;
  if (!n) {
    up.innerHTML = `
      <button class="drop" data-act="pickCamera" aria-label="點此拍攝或選擇菜單照片">
        ${ICON.scrollArt}
        <div class="drop-tap-title">${ICON.plus}點此拍攝或選擇菜單照片</div>
        <p>最多 ${MAX_IMAGES} 張，可分頁拍攝，系統會自動合併</p>
      </button>
      <div class="upload-actions">
        <button class="btn btn-primary" data-act="pickCamera">${ICON.camera}拍照新增菜單</button>
        <button class="btn btn-secondary" data-act="pickGallery">${ICON.gallery}從相簿上傳（可多選）</button>
      </div>`;
  } else {
    const { ready, busy } = prefetchSummary();
    const thumbs = state.images.map((im, i) => `
      <div class="thumb" data-img-id="${esc(im.id)}"><button class="thumb-img" data-act="previewImg" data-idx="${i}" aria-label="放大檢視第 ${i + 1} 張"><img src="${im.dataUrl}" alt="菜單第 ${i + 1} 張"></button><span class="idx">${i + 1}</span>${thumbBadgeHtml(im.id)}
        <button class="del" data-act="removeImg" data-id="${im.id}" aria-label="刪除第 ${i + 1} 張">×</button></div>`).join('');
    const addTile = n < MAX_IMAGES ? `<button class="thumb-add" data-act="pickCamera">${ICON.plus}補拍</button>` : '';
    up.innerHTML = `
      <div class="thumb-hint"><span id="homeHintLeft">${homeHintText(n, ready, busy)}</span><span>點圖放大檢查 · 點 × 刪除</span></div>
      <div class="thumbs">${thumbs}${addTile}</div>
      <div class="upload-actions">
        <button class="btn btn-primary" id="startTranslateBtn" data-act="startTranslate">${startBtnHtml(n, ready)}</button>
        ${n < MAX_IMAGES ? `<button class="btn btn-secondary btn-sm" data-act="pickGallery">${ICON.gallery}從相簿再加入</button>` : ''}
      </div>`;
  }

  if (lastBox) {
    const last = !n ? loadLastMenu() : null;
    if (last) {
      let lCount = 0; let lSub = 0;
      for (const it of last.menu.items || []) {
        const q = last.qty?.[it.id] || 0;
        if (!q) continue;
        lCount += q;
        const p = Object.prototype.hasOwnProperty.call(last.overrides || {}, it.id) ? last.overrides[it.id] : it.price;
        if (p != null) lSub += p * q;
      }
      const lCur = (last.menu.currency || COUNTRIES[last.country]?.currency || C().currency).toUpperCase();
      const lSym = last.menu.currencySymbol || curInfo(lCur)?.symbol || lCur;
      const meta = lCount
        ? `上次已點 ${lCount} 份 · ${fmtLocalBy(lSub, lCur, lSym)}`
        : `共 ${last.menu.items.length} 道已翻譯菜色`;
      lastBox.innerHTML = `<div class="resume-wrap">
        <div class="resume-card">
          <button class="resume-main" data-act="resumeLastMenu">
            <div class="resume-eyebrow">上次菜單 · ${fmtShortDate(last.savedAt)}</div>
            <div class="resume-title">${esc(last.menu.restaurantNameOriginal || '本日菜單')}</div>
            <div class="resume-meta">${meta}</div>
          </button>
          <div class="resume-actions">
            <button class="resume-cta" data-act="resumeLastMenu">繼續加點${ICON.chevronRight}</button>
            <button class="resume-close" data-act="dismissLastMenu" aria-label="移除上次菜單快捷卡片">×</button>
          </div>
        </div>
      </div>`;
    } else {
      lastBox.innerHTML = '';
    }
  }
}

/* ======================= Background Prefetch ======================= */
// 拍完／選圖後立刻在背景翻譯，按「開始翻譯」時直接沿用已完成或進行中的結果
const prefetchJobs = new Map(); // id -> { id, im, country, status, ctrl, promise, data, error, adopted }
const prefetchQueue = [];
let prefetchActive = 0;

function prefetchSummary(images = state.images) {
  let ready = 0;
  let busy = 0;
  for (const im of images) {
    const j = prefetchJobs.get(im.id);
    if (!j || j.country !== state.country) continue;
    if (j.status === 'done') ready++;
    else if (j.status === 'running' || j.status === 'queued') busy++;
  }
  return { ready, busy, total: images.length };
}

function thumbBadgeHtml(id) {
  const j = prefetchJobs.get(id);
  if (!j || j.country !== state.country) return '';
  if (j.status === 'done') return '<span class="st ready" aria-label="已完成翻譯">✓</span>';
  if (j.status === 'running' || j.status === 'queued') return '<span class="st busy" aria-label="背景預翻中"></span>';
  return '';
}

function homeHintText(n, ready, busy) {
  if (ready === n && n > 0) return `已選 ${n} / ${MAX_IMAGES} 張 · 全部就緒`;
  if (busy > 0 || ready > 0) return `已選 ${n} / ${MAX_IMAGES} 張 · 背景預翻中`;
  return `已選 ${n} / ${MAX_IMAGES} 張`;
}

function startBtnHtml(n, ready) {
  if (ready === n && n > 0) return `${ICON.sparkle}查看翻譯菜單（${n} 張已就緒）`;
  if (ready > 0) return `${ICON.sparkle}查看翻譯菜單（${ready} / ${n} 張已就緒）`;
  return `${ICON.sparkle}開始翻譯（共 ${n} 張）`;
}

function syncHomePrefetchUi() {
  if (state.screen !== 'home' || !state.images.length) return;
  const { ready, busy, total } = prefetchSummary();
  const hint = $('#homeHintLeft');
  if (hint) hint.textContent = homeHintText(total, ready, busy);
  const btn = $('#startTranslateBtn');
  if (btn) btn.innerHTML = startBtnHtml(total, ready);
  for (const im of state.images) {
    const tile = document.querySelector(`.thumb[data-img-id="${CSS.escape(im.id)}"]`);
    if (!tile) continue;
    const old = tile.querySelector('.st');
    const html = thumbBadgeHtml(im.id);
    if (!html) {
      old?.remove();
    } else if (old) {
      old.outerHTML = html;
    } else {
      tile.insertAdjacentHTML('beforeend', html);
    }
  }
}

function cancelPrefetch(id) {
  const job = prefetchJobs.get(id);
  if (!job) return;
  prefetchJobs.delete(id);
  const qi = prefetchQueue.indexOf(job);
  if (qi !== -1) prefetchQueue.splice(qi, 1);
  if (job.status === 'running') job.ctrl?.abort();
}

function clearAllPrefetch() {
  prefetchQueue.length = 0;
  for (const job of prefetchJobs.values()) {
    if (job.status === 'running') job.ctrl?.abort();
  }
  prefetchJobs.clear();
}

function pumpPrefetch() {
  while (prefetchActive < MAX_CONCURRENCY && prefetchQueue.length) {
    const job = prefetchQueue.shift();
    if (prefetchJobs.get(job.id) !== job) continue;
    job.status = 'running';
    job.ctrl = new AbortController();
    prefetchActive++;
    const p = (async () => {
      const imgPayload = await toAiImage(job.im.dataUrl);
      if (job.ctrl.signal.aborted) {
        const e = new Error('aborted');
        e.name = 'AbortError';
        throw e;
      }
      return parseSinglePage(imgPayload, job.country, job.ctrl.signal);
    })();
    job.promise = p;
    p.then(
      (data) => {
        prefetchActive = Math.max(0, prefetchActive - 1);
        if (prefetchJobs.get(job.id) === job && !job.ctrl.signal.aborted) {
          job.status = 'done';
          job.data = data;
          if (!job.adopted) syncHomePrefetchUi();
        }
        pumpPrefetch();
      },
      (err) => {
        prefetchActive = Math.max(0, prefetchActive - 1);
        const aborted = err?.name === 'AbortError' || job.ctrl.signal.aborted;
        if (prefetchJobs.get(job.id) === job) {
          if (aborted) {
            prefetchJobs.delete(job.id);
          } else if (err?.status === 401 && !job.adopted) {
            clearAllPrefetch();
            clearLocalUser();
            toast(err.message || '請先使用 Google 帳號登入');
            return;
          } else {
            job.status = 'error';
            job.error = err;
          }
          if (!job.adopted) syncHomePrefetchUi();
        }
        pumpPrefetch();
      },
    );
  }
}

function enqueuePrefetch(im) {
  if (!isAuthed() || state.menu) return;
  const existing = prefetchJobs.get(im.id);
  if (existing && existing.country === state.country && (existing.status === 'queued' || existing.status === 'running' || existing.status === 'done')) {
    return;
  }
  cancelPrefetch(im.id);
  const job = {
    id: im.id,
    im,
    country: state.country,
    status: 'queued',
    ctrl: null,
    promise: null,
    data: null,
    error: null,
    adopted: false,
  };
  prefetchJobs.set(im.id, job);
  prefetchQueue.push(job);
  syncHomePrefetchUi();
  pumpPrefetch();
}

async function handleFiles(list) {
  const files = [...list].filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));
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
    try {
      const im = { id: uid(), dataUrl: await compress(f) };
      state.images.push(im);
      saveImages();
      renderHome();
      enqueuePrefetch(im);
    } catch {
      failed++;
    }
  }
  if (failed) toast(`有 ${failed} 張圖片無法讀取，請改用 JPEG 或重拍`);
}

let activeTranslateCtrl = null;
let loadingTimerId = null;

function startLoadingTimer() {
  stopLoadingTimer();
  const started = Date.now();
  const timerEl = $('#loadingTimer');
  const textEl = $('#loadingText');
  let hedgedHint = false;
  if (timerEl) timerEl.textContent = '已處理 0 秒';
  loadingTimerId = setInterval(() => {
    const sec = Math.floor((Date.now() - started) / 1000);
    if (timerEl) timerEl.textContent = `已處理 ${sec} 秒`;
    if (sec >= 10 && !hedgedHint && textEl) {
      hedgedHint = true;
      textEl.textContent = '菜單內容較多，已啟動備援模型加速中…';
    }
  }, 1000);
}

function stopLoadingTimer() {
  if (loadingTimerId) {
    clearInterval(loadingTimerId);
    loadingTimerId = null;
  }
}

async function translateBatch(imgList, { append = false, isRetry = false } = {}) {
  if (!imgList.length) return;
  if (!isAuthed()) { toast('請先使用 Google 帳號登入'); show('home'); return; }

  const total = imgList.length;
  const loadingText = $('#loadingText');
  const bg = $('#bgProgress');
  const ctrl = new AbortController();
  activeTranslateCtrl = ctrl;

  if (!isRetry && !append) state.failedPages = [];

  // 接手背景預翻結果：已完成直接採用、進行中直接等待、排隊中的移出背景佇列改由本次翻譯執行
  const ready = [];
  const running = [];
  const fresh = [];
  for (const im of imgList) {
    const job = (!append && !isRetry) ? prefetchJobs.get(im.id) : null;
    if (job && job.country === state.country && job.status === 'done' && job.data) {
      ready.push({ im, data: job.data });
      prefetchJobs.delete(im.id);
    } else if (job && job.country === state.country && job.status === 'running' && job.promise) {
      job.adopted = true;
      running.push({ im, job });
    } else {
      if (job) {
        const qi = prefetchQueue.indexOf(job);
        if (qi !== -1) prefetchQueue.splice(qi, 1);
        if (job.status !== 'running') prefetchJobs.delete(im.id);
        else cancelPrefetch(im.id);
      }
      fresh.push({ im, job: null });
    }
  }
  const pending = [...running, ...fresh];

  let openedEarly = false;
  let okCount = 0;
  let errCount = 0;
  let firstErr = null;
  const okPages = [];
  const okImgs = [];
  const failedImgs = [];
  let remaining = pending.length;

  const updateBg = () => {
    if (!openedEarly) return;
    if (remaining > 0) {
      bg.textContent = `其餘 ${remaining} / ${total} 頁翻譯中，完成會自動接在下方…`;
      bg.classList.remove('hidden');
    } else {
      bg.classList.add('hidden');
    }
  };

  try {
    if (ready.length) {
      const readyPages = ready.map((r) => r.data);
      const initialMerged = readyPages.length === 1 ? readyPages[0] : mergeMenus(readyPages);
      okCount += ready.length;
      ready.forEach((r) => okImgs.push(r.im));
      if (!append && initialMerged.items.length > 0) {
        openedEarly = true;
        acceptMenu(initialMerged);
        if (!pending.length) return;
        updateBg();
      } else {
        okPages.push(...readyPages);
      }
    }

    if (!openedEarly) {
      loadingText.textContent = total > 1
        ? `AI 辨識翻譯中（${okCount} / ${total} 張）…`
        : 'AI 辨識菜名與價格中，約需 4–12 秒';
      showLoading(true);
      startLoadingTimer();
    }

    await runPool(pending, MAX_CONCURRENCY, async ({ im, job }) => {
      if (ctrl.signal.aborted) return;
      try {
        let page;
        if (job) {
          const onAbort = () => job.ctrl?.abort();
          ctrl.signal.addEventListener('abort', onAbort, { once: true });
          try {
            page = await job.promise;
          } finally {
            ctrl.signal.removeEventListener('abort', onAbort);
            prefetchJobs.delete(im.id);
          }
        } else {
          const imgPayload = await toAiImage(im.dataUrl);
          if (ctrl.signal.aborted) return;
          page = await parseSinglePage(imgPayload, state.country, ctrl.signal);
        }
        if (ctrl.signal.aborted) return;
        okCount++;
        okImgs.push(im);
        remaining--;
        if (!append && total > 1) {
          if (!openedEarly) {
            const seed = okPages.length ? mergeMenus([...okPages, page]) : page;
            if (seed.items.length > 0) {
              openedEarly = true;
              okPages.length = 0;
              stopLoadingTimer();
              showLoading(false);
              acceptMenu(seed);
              updateBg();
            } else {
              okPages.push(page);
            }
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
          if (total > 1) loadingText.textContent = `AI 辨識翻譯中（已完成 ${okCount + errCount} / ${total} 張）…`;
        }
      } catch (err) {
        if (err?.name === 'AbortError' || ctrl.signal.aborted) return;
        errCount++;
        failedImgs.push(im);
        remaining--;
        if (!firstErr) firstErr = err;
        updateBg();
      }
    });

    bg.classList.add('hidden');
    if (ctrl.signal.aborted) return;

    if (!okCount) {
      if (firstErr?.status === 401) {
        clearLocalUser();
        throw new Error(firstErr.message || '請先使用 Google 帳號登入');
      }
      if (isRetry) state.failedPages = failedImgs;
      throw firstErr || new Error('翻譯失敗，請稍後再試');
    }

    state.failedPages = failedImgs;

    if (append && state.menu) {
      const added = appendToMenu(okPages);
      if (!isRetry) {
        state.images = state.images.concat(okImgs);
        saveImages();
      }
      saveSession();
      renderMenu({ animate: false });
      toast(added ? `已追加 ${added} 道新菜色` : '沒有偵測到新的菜色（重複品項已略過）', 3200);
    } else if (!openedEarly) {
      const merged = okPages.length === 1 ? okPages[0] : mergeMenus(okPages);
      acceptMenu(merged);
    } else {
      if (state.screen === 'menu') renderMenu({ animate: false });
      if (!errCount) toast(`全部 ${total} 頁翻譯完成！`, 2600);
    }

    if (errCount) {
      toast(`已完成 ${okCount} / ${total} 張（有 ${errCount} 張辨識失敗，可點上方按鈕重試）`, 4500);
    }
  } catch (err) {
    if (err?.name === 'AbortError' || ctrl.signal.aborted) return;
    toast(err.message && !/Failed to fetch|NetworkError|Load failed/i.test(err.message) ? err.message : '網路連線失敗，請稍後再試', 4000);
    if (state.screen === 'menu') renderMenu({ animate: false });
  } finally {
    if (activeTranslateCtrl === ctrl) activeTranslateCtrl = null;
    stopLoadingTimer();
    bg.classList.add('hidden');
    showLoading(false);
    if (state.screen === 'home') syncHomePrefetchUi();
  }
}

function appendToMenu(pages) {
  const m = state.menu;
  const normKey = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const seen = new Map();
  m.items.forEach((it, idx) => { const k = normKey(it.originalName || it.translatedName); if (k) seen.set(k, idx); });
  let nextNum = m.items.reduce((mx, it) => Math.max(mx, parseInt(String(it.id).replace(/\D/g, ''), 10) || 0), m.items.length);
  let added = 0;

  for (const p of pages) {
    m.restaurantNameOriginal ||= p.restaurantNameOriginal || null;
    m.serviceChargeNote ||= p.serviceChargeNote || null;
    if (p.currency && m.currency?.toUpperCase() === C().currency && p.currency.toUpperCase() !== C().currency) {
      m.currency = p.currency;
      m.currencySymbol = p.currencySymbol || m.currencySymbol;
    }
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
const retryFailed = () => {
  if (!state.failedPages.length) return;
  const batch = [...state.failedPages];
  translateBatch(batch, { append: !!state.menu, isRetry: true });
};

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
  state.sessionId = `ord-${Date.now()}-${uid()}`;
  state.qty = {};
  state.overrides = {};
  state.onlySelected = false;
  state.tipCustomMode = false;
  state.tipPct = state.menu.serviceChargeNote ? 0 : (C().defaultTip ?? 10);
  saveSession();
  show('menu');
  if (state.menu.currency && state.menu.currency.toUpperCase() !== C().currency) {
    toast(`已依菜單自動採用幣別：${state.menu.currency.toUpperCase()}（${state.menu.currencySymbol || state.menu.currency}）`, 3600);
  }
}

function showLoading(on) { $('#loading').classList.toggle('hidden', !on); }

/* ======================= Screen 2: Scroll Menu ======================= */
function priceHtml(it) {
  const p = priceOf(it);
  const edited = Object.prototype.hasOwnProperty.call(state.overrides, it.id) ? '<span class="edited">已修改</span>' : '';
  if (p == null) {
    return `<button class="price-pill" data-act="editPrice" data-id="${esc(it.id)}" aria-label="補填價格"><span class="none">價格未顯示 · 點擊補填</span>${ICON.pen}</button>`;
  }
  return `<button class="price-pill" data-act="editPrice" data-id="${esc(it.id)}" aria-label="編輯價格 ${esc(fmtLocal(p))}"><span class="amt">${fmtLocal(p)}</span><span class="twd">≈ ${fmtTWD(p * rate())}</span>${edited}${ICON.pen}</button>`;
}
function qtyHtml(id, dark = false) {
  const q = state.qty[id] || 0;
  if (!q && !dark) return `<button class="add-btn" data-act="inc" data-id="${esc(id)}" aria-label="加入">+</button>`;
  return `<div class="stepper${dark ? ' dark' : ''}"><button data-act="dec" data-id="${esc(id)}" aria-label="減少">−</button><span class="n">${q}</span><button data-act="inc" data-id="${esc(id)}" aria-label="增加">+</button></div>`;
}
function itemHtml(it) {
  const q = state.qty[it.id] || 0;
  const desc = (it.description || '').trim();
  const showDesc = desc && desc !== (it.translatedName || '').trim();
  return `<div class="item${q ? ' selected' : ''}" data-item="${esc(it.id)}">
    <div>
      <div class="zh">${esc(it.translatedName)}</div>
      ${it.originalName ? `<div class="orig">${esc(it.originalName)}</div>` : ''}
      ${showDesc ? `<div class="dish-tags"><span class="dish-tag">${esc(desc)}</span></div>` : ''}
      ${priceHtml(it)}
    </div>
    <div class="qty-col">${qtyHtml(it.id)}</div>
  </div>`;
}

let catObserver = null;
function setActiveCatTab(targetId) {
  const tabsEl = $('#catTabs');
  if (!tabsEl) return;
  let active = null;
  tabsEl.querySelectorAll('.cat-tab[data-target]').forEach((b) => {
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
  const pinnedHtml = selCount
    ? `<div class="cat-pinned"><button class="cat-tab sel-filter${state.onlySelected ? ' on' : ''}" data-act="toggleOnlySelected">已選 (${selCount})</button></div>`
    : '';
  const scrollHtml = entries.length >= 2
    ? `<div class="cat-scroll">${entries.map(([cat], i) => `<button class="cat-tab${!state.onlySelected && i === 0 ? ' on' : ''}" data-act="jumpCat" data-target="cat-${i}">${esc(cat)}</button>`).join('')}</div>`
    : '';
  tabsEl.innerHTML = pinnedHtml + scrollHtml;
}

function renderMenu({ animate = true } = {}) {
  const m = state.menu;
  if (!m) { show('home'); return; }
  $('#menuTitle').textContent = m.restaurantNameOriginal || '翻譯菜單';
  $('#menuSub').textContent = `${C().name} · ${activeCurrency()} · ${m.items.length} 道`;

  if (state.onlySelected && !calc().count) state.onlySelected = false;
  const allGroups = new Map();
  for (const it of m.items) { if (!allGroups.has(it.category)) allGroups.set(it.category, []); allGroups.get(it.category).push(it); }
  renderCatTabs([...allGroups]);

  const visibleItems = state.onlySelected ? m.items.filter((it) => state.qty[it.id] > 0) : m.items;
  const groups = new Map();
  for (const it of visibleItems) { if (!groups.has(it.category)) groups.set(it.category, []); groups.get(it.category).push(it); }
  const entries = [...groups];
  const body = entries.map(([cat, items], i) => `<div class="cat" id="cat-${i}">${esc(cat)}</div>${items.map(itemHtml).join('')}`).join('');

  const retryBanner = state.failedPages.length
    ? `<div class="retry-bar">
        <span>有 ${state.failedPages.length} 張菜單辨識失敗</span>
        <div class="retry-bar-actions">
          <button class="btn btn-primary btn-sm" data-act="retryFailed">${ICON.refresh}重試失敗頁</button>
          <button class="btn btn-ghost btn-sm" data-act="dismissFailed">略過</button>
        </div>
      </div>`
    : '';

  $('#menuBody').innerHTML = `
    ${retryBanner}
    <div class="scroll${animate ? '' : ' no-anim'}">
      <div class="rod top"></div>
      <div class="paper">
        <div class="paper-top-meta"><div class="stamp-inline">翻譯完成 OK</div></div>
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

  catObserver?.disconnect();
  catObserver = null;
  if (!state.onlySelected && entries.length >= 2 && 'IntersectionObserver' in window) {
    catObserver = new IntersectionObserver((obs) => {
      for (const e of obs) {
        if (e.isIntersecting) { setActiveCatTab(e.target.id); break; }
      }
    }, { rootMargin: '-125px 0px -70% 0px', threshold: 0 });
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
function selectedItems() { return (state.menu?.items || []).filter((it) => state.qty[it.id] > 0); }

function renderOrder() {
  const items = selectedItems();
  const t = calc();
  const body = $('#orderBody');
  $('#toStaffBtn').disabled = !items.length;
  const saveBtn = $('#saveReceiptBtn');
  if (saveBtn) saveBtn.disabled = !items.length;
  if (!items.length) {
    body.innerHTML = `<div class="empty-state"><p>還沒有點任何餐點</p><button class="btn btn-secondary btn-sm" style="width:auto;margin:12px auto 0" data-act="backToMenu">回到菜單</button></div>`;
    return;
  }
  const list = items.map((it) => {
    const q = state.qty[it.id];
    const p = priceOf(it);
    return `<div class="o-item">
      <div><div class="zh">${esc(it.translatedName)}</div><div class="orig">${esc(it.originalName)}</div></div>
      <div class="sub">${p == null ? '—' : fmtLocal(p * q)}${p == null ? '<small>價格未顯示</small>' : `<small>≈ ${fmtTWD(p * q * rate())}</small>`}</div>
      <div class="ctrls">
        <div class="ctrls-l">
          <button class="trash" data-act="removeItem" data-id="${esc(it.id)}" aria-label="移除 ${esc(it.translatedName)}">${ICON.trash}</button>
          <span class="unit">${p == null ? '單價未知' : '單價 ' + fmtLocal(p)}</span>
        </div>
        ${qtyHtml(it.id, true)}
      </div>
    </div>`;
  }).join('');

  const presets = C().tipPresets || TIP_PRESETS;
  const isCustom = state.tipCustomMode || !presets.includes(state.tipPct);
  const tipPills = presets.map((p) => {
    const on = !isCustom && state.tipPct === p;
    return `<button class="tip-pill${on ? ' on' : ''}" role="radio" aria-checked="${on}" data-act="setTip" data-tip="${p}">${p}%</button>`;
  }).join('') + `<button class="tip-pill${isCustom ? ' on' : ''}" role="radio" aria-checked="${isCustom}" data-act="setTip" data-tip="custom">自訂</button>`;
  const note = state.menu.serviceChargeNote ? `<p class="hint-brass">⚜ <span>${esc(state.menu.serviceChargeNote)}</span></p>` : '';

  const people = Math.max(1, state.people);
  const sp = calcSplit(t.total, people);
  const roundSub = state.roundSplit
    ? `將每人 ${fmtLocal(sp.raw)} 進位為整數 ${fmtLocal(sp.rounded)}`
    : `開啟後將每人 ${fmtLocal(sp.raw)} 進位湊整`;

  body.innerHTML = `
    <div class="section-head">
      <div class="section-title">已選餐點（${t.count} 份）</div>
      <button class="clear-link" data-act="clearOrder">清空訂單</button>
    </div>
    <div class="card">${list}</div>

    <div class="section-title">總計與小費</div>
    <div class="card rows">
      <div class="row sub"><span>餐點小計</span><span>${fmtLocal(t.sub)}</span></div>
      <div class="tip-block">
        <div class="tip-head"><span id="tipPctLbl">服務費 / 小費 (${state.tipPct}%)</span><span id="tipAmtVal">${fmtLocal(t.tip)}</span></div>
        <div class="tip-pills" role="radiogroup" aria-label="選擇小費比例">${tipPills}</div>
        ${isCustom ? `<div class="tip-custom">
          <input class="tip-slider" id="tipRange" type="range" min="0" max="30" step="1" value="${Math.min(30, Math.round(state.tipPct))}" aria-label="自訂小費比例滑桿">
          <div class="tip-input-wrap">
            <input class="field" id="tipCustomInput" type="number" inputmode="decimal" step="any" min="0" max="100" value="${state.tipPct}" placeholder="8" aria-label="自訂小費百分比">
            <span>%</span>
          </div>
        </div>` : ''}
        <div class="tip-etiquette">${esc(C().tipHint || '')}</div>
      </div>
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
      <div class="split-round">
        <div class="split-round-lbl">每人金額湊整數<small id="roundHintVal">${roundSub}</small></div>
        <button class="toggle-switch${state.roundSplit ? ' on' : ''}" role="switch" aria-checked="${state.roundSplit}" data-act="toggleRoundSplit" aria-label="每人金額湊整數"><span class="toggle-knob"></span></button>
      </div>
      <div class="split per"><span>每人約</span><div class="per-amt" id="perAmtVal">${fmtLocal(sp.per)}<small>≈ ${fmtTWD(sp.per * rate())}${state.roundSplit ? '（實付含小費）' : ''}</small></div></div>
    </div>`;

  const syncCustomTip = (v) => {
    state.tipPct = Math.round(v * 10) / 10;
    saveSession();
    const nt = calc();
    const nsp = calcSplit(nt.total, Math.max(1, state.people));
    $('#tipPctLbl').textContent = `服務費 / 小費 (${state.tipPct}%)`;
    $('#tipAmtVal').textContent = fmtLocal(nt.tip);
    $('#totalAmtVal').textContent = fmtLocal(nt.total);
    $('#totalTwdVal').textContent = `≈ ${fmtTWD(nt.total * rate())}`;
    $('#perAmtVal').innerHTML = `${fmtLocal(nsp.per)}<small>≈ ${fmtTWD(nsp.per * rate())}${state.roundSplit ? '（實付含小費）' : ''}</small>`;
    const rh = $('#roundHintVal');
    if (rh) {
      rh.textContent = state.roundSplit
        ? `將每人 ${fmtLocal(nsp.raw)} 進位為整數 ${fmtLocal(nsp.rounded)}`
        : `開啟後將每人 ${fmtLocal(nsp.raw)} 進位湊整`;
    }
  };

  $('#tipRange')?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    const inp = $('#tipCustomInput');
    if (inp) inp.value = String(v);
    syncCustomTip(v);
  });
  $('#tipCustomInput')?.addEventListener('input', (e) => {
    const raw = e.target.value.trim().replace(',', '.');
    const v = raw === '' ? 0 : parseFloat(raw);
    if (!(v >= 0 && v <= 100)) return;
    const rng = $('#tipRange');
    if (rng) rng.value = String(Math.min(30, Math.round(v)));
    syncCustomTip(v);
  });
}

function sayItemText(q, name) {
  if (q <= 1) return name;
  switch (state.country) {
    case 'AT':
    case 'DE': return `${q} mal ${name}`;
    case 'CZ': return `${q} krát ${name}`;
    case 'HU': return `${q} adag ${name}`;
    case 'IT': return `${q} porzioni di ${name}`;
    default:   return `${q} ${name}`;
  }
}

/* ======================= Screen 4: Staff ======================= */
function renderStaff() {
  const c = C();
  const items = selectedItems();
  const t = calc();
  const lines = items.map((it) => {
    const q = state.qty[it.id];
    const name = it.originalName || it.translatedName;
    const chk = !!state.staffChecked[it.id];
    const key = `staff-${it.id}`;
    const playing = state.speakingKey === key;
    return `<div class="s-line${chk ? ' checked' : ''}">
      <button class="s-pick" data-act="toggleStaffCheck" data-id="${esc(it.id)}" aria-pressed="${chk}">
        <span class="s-chk" aria-hidden="true">✓</span>
        <span class="q">${q} ×</span>
        <div class="nm">${esc(name)}<div class="zhs">${esc(it.translatedName)}</div></div>
      </button>
      <button class="speaker${playing ? ' playing' : ''}" data-act="say" data-key="${esc(key)}" data-say="${esc(sayItemText(q, name))}" aria-label="${playing ? '停止朗讀' : '朗讀'}" aria-pressed="${playing}">${playing ? ICON.stop : ICON.speaker}</button></div>`;
  }).join('');
  const allText = items.map((it) => sayItemText(state.qty[it.id], it.originalName || it.translatedName)).join('. ');
  const allPlaying = state.speakingKey === 'staff-all';
  const rest = state.menu?.restaurantNameOriginal;
  const thanks = c.thanksPhrase || { k: '謝謝', p: 'Thank you!' };
  const thanksPlaying = state.speakingKey === 'staff-thanks';

  const summaryHtml = t.tip > 0
    ? `<div class="s-summary">
        <div class="s-sum-row"><span>餐點小計</span><span>${fmtLocal(t.sub)}</span></div>
        <div class="s-sum-row"><span>服務費 / 小費（${state.tipPct}%）</span><span>${fmtLocal(t.tip)}</span></div>
        <div class="s-sum-total has-tip">
          <span class="lbl">${esc(c.totalLabel)}<small>含小費總額</small></span>
          <span class="val">${fmtLocal(t.total)}<small>≈ ${fmtTWD(t.total * rate())}</small></span>
        </div>
      </div>`
    : `<div class="s-summary">
        <div class="s-sum-total">
          <span class="lbl">${esc(c.totalLabel)}</span>
          <span class="val">${fmtLocal(t.total)}<small>≈ ${fmtTWD(t.total * rate())}</small></span>
        </div>
      </div>`;

  $('#staffBody').innerHTML = `
    <div class="staff-head">
      <div><h2>${esc(c.orderTitle)}</h2>${rest ? `<div class="rest">${esc(rest)}</div>` : ''}</div>
      ${items.length ? `<button class="say-all${allPlaying ? ' playing' : ''}" data-act="say" data-key="staff-all" data-say="${esc(allText)}">${allPlaying ? ICON.stop : ICON.speaker}${allPlaying ? '停止朗讀' : '全部朗讀'}</button>` : ''}
    </div>
    ${lines || '<p style="color:var(--ink-2);padding:20px 0">尚未點餐</p>'}
    ${summaryHtml}
    <button class="phrase-row s-thanks-row" data-act="say" data-key="staff-thanks" data-say="${esc(thanks.p)}" aria-label="${thanksPlaying ? '停止朗讀' : '朗讀謝謝'}">
      <div class="phrase-row-text"><div class="k">${esc(thanks.k)}</div><div class="p">${esc(thanks.p)}</div></div>
      <span class="speaker${thanksPlaying ? ' playing' : ''}">${thanksPlaying ? ICON.stop : ICON.speaker}</span>
    </button>`;
}

/* ======================= Screen 5: Phrases ======================= */
let phraseObserver = null;
function setActivePhraseTab(targetId) {
  const tabsEl = $('#phraseTabs');
  if (!tabsEl) return;
  tabsEl.querySelectorAll('.cat-tab[data-target]').forEach((b) => {
    b.classList.toggle('on', b.dataset.target === targetId);
  });
}

function renderPhrases() {
  renderFlags();
  const c = C();
  $('#phrasesSub').textContent = `${c.name} · ${c.langLabel}`;
  const groups = c.phraseGroups || [];

  $('#phraseTabs').innerHTML = `<div class="phrase-tabs-inner">${groups.map((g, i) => `
    <button class="cat-tab${i === 0 ? ' on' : ''}" data-act="jumpPhraseCat" data-target="pcat-${i}">${esc(g.title)}</button>`).join('')}</div>`;

  $('#phrasesBody').innerHTML = groups.map((g, gi) => `
    <div class="phrases-divider${gi === 0 ? ' first' : ''}" id="pcat-${gi}">${esc(g.title)}</div>
    <div class="phrases-list">${g.items.map((ph, pi) => {
      const key = `ph-${gi}-${pi}`;
      const playing = state.speakingKey === key;
      return `<button class="phrase-row" data-act="say" data-key="${key}" data-say="${esc(ph.p)}" aria-label="${playing ? '停止朗讀' : '朗讀'} ${esc(ph.k)}">
        <div class="phrase-row-text"><div class="k">${esc(ph.k)}</div><div class="p">${esc(ph.p)}</div></div>
        <span class="speaker${playing ? ' playing' : ''}">${playing ? ICON.stop : ICON.speaker}</span>
      </button>`;
    }).join('')}</div>`).join('');

  phraseObserver?.disconnect();
  phraseObserver = null;
  if (groups.length >= 2 && 'IntersectionObserver' in window) {
    phraseObserver = new IntersectionObserver((obs) => {
      for (const e of obs) {
        if (e.isIntersecting) { setActivePhraseTab(e.target.id); break; }
      }
    }, { rootMargin: '-125px 0px -70% 0px', threshold: 0 });
    groups.forEach((_, i) => { const el = document.getElementById(`pcat-${i}`); if (el) phraseObserver.observe(el); });
  }
}

/* ======================= Speech ======================= */
let voices = [];
function loadVoices() { try { voices = speechSynthesis.getVoices(); } catch {} }
if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }

function rerenderSpeechScreen() {
  if (state.screen === 'staff') renderStaff();
  else if (state.screen === 'phrases') renderPhrases();
}

function stopSpeech() {
  try { speechSynthesis.cancel(); } catch {}
  if (state.speakingKey) {
    state.speakingKey = null;
    rerenderSpeechScreen();
  }
}

function speak(text, key = null) {
  if (!('speechSynthesis' in window)) { toast('此瀏覽器不支援語音朗讀'); return; }
  if (key && state.speakingKey === key) {
    stopSpeech();
    return;
  }
  const lang = C().lang;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = 0.9;
  const norm = (l) => l.replace('_', '-').toLowerCase();
  const v = voices.find((vo) => norm(vo.lang) === lang.toLowerCase()) || voices.find((vo) => norm(vo.lang).startsWith(lang.slice(0, 2)));
  if (v) u.voice = v;
  const clearIfSame = () => {
    if (state.speakingKey === key) {
      state.speakingKey = null;
      rerenderSpeechScreen();
    }
  };
  u.onend = clearIfSame;
  u.onerror = clearIfSame;
  state.speakingKey = key;
  speechSynthesis.speak(u);
  rerenderSpeechScreen();
}

/* ======================= Sheets ======================= */
function openSheet(html, onMount) {
  $('#sheetBody').innerHTML = html;
  const bd = $('#sheet');
  bd.classList.add('open');
  bd.setAttribute('aria-hidden', 'false');
  onMount?.($('#sheetBody'));
}
function closeSheet() {
  const bd = $('#sheet');
  bd.classList.remove('open');
  bd.setAttribute('aria-hidden', 'true');
}

function openCountry() {
  const rows = Object.values(COUNTRIES).map((c) => `
    <button class="c-row${c.code === state.country ? ' on' : ''}" data-act="pickCountry" data-code="${c.code}">
      <span class="flag-circle">${FLAGS[c.code]}</span>
      <span><div class="nm">${c.name} <span class="muted">${c.code}</span></div><div class="meta">預設 ${c.currency}（${c.symbol}）· 1 ${c.symbol} ≈ NT$${rateOf(c.currency)}</div></span>
      ${c.code === state.country ? '<span class="chk">✓</span>' : ''}
    </button>`).join('');
  openSheet(`<h3>選擇用餐國家</h3>${rows}<p class="muted" style="margin-top:14px">切換國家會改變預設幣別、小費建議、語音朗讀與常用會話；翻譯菜單仍以菜單標示的幣別為主。</p>`);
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

  const rateList = Object.values(CURRENCIES);
  const menuCur = state.menu?.currency?.toUpperCase();
  if (menuCur && !CURRENCIES[menuCur]) {
    const extra = EXTRA_CURRENCIES[menuCur] || { code: menuCur, name: menuCur, symbol: state.menu.currencySymbol || menuCur, rate: rateOf(menuCur) };
    rateList.push(extra);
  }
  const rates = rateList.map((c) => `
    <div class="rate-row">${c.flag && FLAGS[c.flag] ? `<span class="mini-flag">${FLAGS[c.flag]}</span>` : `<span class="mini-flag" style="display:grid;place-items:center;font-size:10px;font-weight:700;color:var(--brass-light)">${esc(c.symbol)}</span>`}
      <label for="rate-${c.code}"><b>${c.code}</b> · 1 ${esc(c.symbol)} = NT$</label>
      <input class="field" id="rate-${c.code}" data-rate="${c.code}" type="number" inputmode="decimal" step="any" min="0" value="${rateOf(c.code)}"></div>`).join('');

  openSheet(`<h3>設定</h3>
    <h4>Google 帳號</h4>${authBlock}
    <h4>匯率（台幣參考價）</h4>${rates}
    <div class="sheet-actions"><button class="btn btn-ghost btn-sm" data-act="resetRates">恢復預設匯率</button><button class="btn btn-secondary btn-sm" data-act="closeSheet">完成</button></div>`,
    (root) => {
      root.querySelectorAll('[data-rate]').forEach((inp) => inp.addEventListener('change', () => {
        const v = parseFloat(inp.value);
        if (v > 0) { state.rates[inp.dataset.rate] = v; LS.set('ms.currencyRates', state.rates); renderCurrent(); }
        else { inp.value = rateOf(inp.dataset.rate); toast('請輸入大於 0 的數字'); }
      }));
    });
}

function openPriceEditor(id) {
  const it = itemById(id);
  if (!it) return;
  const cur = priceOf(it);
  const hasOverride = Object.prototype.hasOwnProperty.call(state.overrides, id);
  openSheet(`<h3>修改價格</h3>
    <p style="margin:0;color:var(--paper);font-weight:700">${esc(it.translatedName)}</p>
    <p class="muted serif" style="margin:2px 0 14px;font-style:italic">${esc(it.originalName)}</p>
    <label class="muted" for="priceInput">單價（${esc(activeCurrency())}）${it.price != null ? `・辨識值 ${fmtLocal(it.price)}` : '・菜單上未辨識到價格'}</label>
    <input class="field wide" id="priceInput" type="number" inputmode="decimal" step="any" min="0" value="${cur ?? ''}" placeholder="輸入價格" style="margin-top:8px">
    <div class="sheet-actions">
      ${hasOverride ? `<button class="btn btn-ghost btn-sm" data-act="resetPrice" data-id="${esc(id)}">恢復辨識值</button>` : ''}
      <button class="btn btn-primary btn-sm" data-act="savePrice" data-id="${esc(id)}">儲存</button>
    </div>`, (root) => setTimeout(() => root.querySelector('#priceInput').focus(), 250));
}

/* ======================= Lightbox ======================= */
function openLightbox(startIdx = 0) {
  state.lb = { idx: startIdx, zoom: 1 };
  $('#lightbox').classList.remove('hidden');
  renderLightbox();
}
function renderLightbox() {
  const n = state.images.length;
  const stage = $('#lbStage');
  $('#lbBottom').classList.toggle('hidden', !n);
  if (!n) {
    $('#lbCount').textContent = '';
    stage.innerHTML = '<div class="lb-empty">此裝置上沒有保存原圖（可能因儲存空間不足而未保存）。</div>';
    return;
  }
  state.lb.idx = (state.lb.idx + n) % n;
  $('#lbCount').textContent = `第 ${state.lb.idx + 1} / ${n} 張 · ${Math.round(state.lb.zoom * 100)}%`;
  stage.innerHTML = `<img src="${state.images[state.lb.idx].dataUrl}" alt="菜單原圖" style="width:${state.lb.zoom * 100}%">`;
  stage.querySelector('img').addEventListener('dblclick', () => { state.lb.zoom = state.lb.zoom > 1 ? 1 : 2.5; renderLightbox(); });
}
function zoomLb(f) {
  state.lb.zoom = Math.max(1, Math.min(4, +(state.lb.zoom * f).toFixed(2)));
  renderLightbox();
}

/* ======================= Auth (Google Whitelist) ======================= */
function clearLocalUser() {
  clearAllPrefetch();
  state.user = null;
  LS.del('ms.user');
  renderCurrent();
}
function googleLogin() {
  window.location.href = '/api/auth/login';
}
async function googleLogout() {
  await postLogout();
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
    const data = await fetchMe();
    if (data) {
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

function buildCurrentOrderRecord() {
  const items = selectedItems();
  if (!items.length) return null;
  const t = calc();
  const cur = activeCurrency();
  const sym = activeSymbol();
  const r = rate();
  state.sessionId ||= `ord-${Date.now()}-${uid()}`;
  return {
    id: state.sessionId,
    savedAt: Date.now(),
    restaurantName: state.menu?.restaurantNameOriginal || '本日菜單',
    currency: cur,
    currencySymbol: sym,
    rate: r,
    people: Math.max(1, state.people),
    tipPct: state.tipPct,
    count: t.count,
    sub: t.sub,
    tip: t.tip,
    total: t.total,
    unpriced: t.unpriced,
    items: items.map((it) => ({
      translatedName: it.translatedName,
      originalName: it.originalName,
      qty: state.qty[it.id],
      price: priceOf(it),
    })),
  };
}

function saveCurrentToHistory() {
  saveLastMenu(state);
  const rec = buildCurrentOrderRecord();
  if (rec) upsertHistoryRecord(rec);
  return rec;
}

async function handleExportReceipt(rec) {
  if (!rec) { toast('還沒有點餐內容'); return; }
  try {
    const mode = await exportReceiptPng(rec);
    if (mode === 'downloaded') toast('已下載帳單圖片（PNG）');
    else if (mode === 'shared') toast('已開啟分享帳單圖');
  } catch (err) {
    toast(err?.message || '產生帳單圖失敗');
  }
}

function openHistory() {
  const list = loadHistory();
  if (!list.length) {
    openSheet(`<h3>歷史點餐紀錄</h3>
      <p class="muted" style="margin:8px 0 4px">目前還沒有紀錄。每次點「給店員看」、「存帳單圖」或拍「新菜單」時，會自動保存當次點餐明細（最多保留 20 筆）。</p>
      <div class="sheet-actions"><button class="btn btn-secondary btn-sm" data-act="closeSheet">關閉</button></div>`);
    return;
  }
  const rows = list.map((rec) => `
    <button class="hist-row" data-act="openHistoryDetail" data-id="${esc(rec.id)}">
      <div>
        <div class="nm">${esc(rec.restaurantName)}</div>
        <div class="meta">${fmtShortDate(rec.savedAt)} · ${rec.count} 份${rec.tipPct ? ` · 小費 ${rec.tipPct}%` : ''}</div>
      </div>
      <div class="amt">${fmtLocalBy(rec.total, rec.currency, rec.currencySymbol)}<small>≈ ${fmtTWD(rec.total * rec.rate)}</small></div>
    </button>`).join('');
  openSheet(`<h3>歷史點餐紀錄（${list.length}）</h3>
    ${rows}
    <div class="sheet-actions"><button class="btn btn-secondary btn-sm" data-act="closeSheet">關閉</button></div>`);
}

function openHistoryDetail(id) {
  const rec = loadHistory().find((r) => r.id === id);
  if (!rec) return openHistory();
  const rows = (rec.items || []).map((it) => `
    <div class="hist-item">
      <div><b>${it.qty} ×</b> ${esc(it.translatedName)}${it.originalName ? `<span class="orig">${esc(it.originalName)}</span>` : ''}</div>
      <div class="p">${it.price == null ? '未計價' : fmtLocalBy(it.price * it.qty, rec.currency, rec.currencySymbol)}</div>
    </div>`).join('');
  const perAmt = rec.people > 1 ? rec.total / rec.people : null;
  const per = perAmt != null
    ? ` · ${rec.people} 人平分約 ${fmtLocalBy(perAmt, rec.currency, rec.currencySymbol)}（≈ ${fmtTWD(perAmt * rec.rate)}）`
    : '';
  openSheet(`<div class="sheet-head">
      <h3>${esc(rec.restaurantName)}</h3>
      <button class="icon-btn sheet-head-act" data-act="exportHistoryReceipt" data-id="${esc(rec.id)}" aria-label="存帳單圖">${ICON.download}</button>
    </div>
    <p class="muted" style="margin:0">${fmtShortDate(rec.savedAt)} · ${rec.count} 份${rec.tipPct ? ` · 小費 ${rec.tipPct}%` : ''}${per}</p>
    <div class="hist-items">${rows}</div>
    <p style="margin:12px 0 0;text-align:right;font-weight:700;color:var(--paper)">總計 ${fmtLocalBy(rec.total, rec.currency, rec.currencySymbol)} <span class="muted">（≈ ${fmtTWD(rec.total * rec.rate)}）</span></p>
    <div class="sheet-actions sheet-actions-row">
      <button class="btn btn-secondary btn-sm" data-act="openHistory">返回列表</button>
      <button class="btn btn-ghost btn-sm btn-danger-ghost" data-act="deleteHistory" data-id="${esc(rec.id)}">刪除紀錄</button>
    </div>`);
}

/* ======================= Actions ======================= */
const actions = {
  openCountry, openHistory, openSettings, openAddPages, closeSheet, startTranslate, retryFailed,
  openPhrases: () => {
    if (state.screen !== 'phrases') state.prevScreen = state.screen;
    show('phrases');
  },
  closePhrases: () => {
    show(state.prevScreen || 'home');
  },
  jumpPhraseCat: (el) => {
    const target = el.dataset.target;
    setActivePhraseTab(target);
    document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },
  cancelTranslate: () => {
    if (activeTranslateCtrl) activeTranslateCtrl.abort();
    stopLoadingTimer();
    $('#bgProgress').classList.add('hidden');
    showLoading(false);
    toast('已取消翻譯');
  },
  openHistoryDetail: (el) => openHistoryDetail(el.dataset.id),
  deleteHistory: (el) => {
    if (!confirm('確定要刪除這筆歷史點餐紀錄嗎？')) return;
    deleteHistoryRecord(el.dataset.id);
    toast('已刪除紀錄');
    openHistory();
  },
  exportHistoryReceipt: (el) => { const rec = loadHistory().find((r) => r.id === el.dataset.id); handleExportReceipt(rec); },
  saveReceipt: () => { const rec = saveCurrentToHistory(); handleExportReceipt(rec); },
  dismissFailed: () => { state.failedPages = []; renderMenu({ animate: false }); },
  openLightbox: () => openLightbox(0),
  previewImg: (el) => openLightbox(Number(el.dataset.idx) || 0),
  pickCamera: () => { state.appendMode = false; if (state.images.length >= MAX_IMAGES) return toast(`最多 ${MAX_IMAGES} 張照片`); $('#camInput').click(); },
  pickGallery: () => { state.appendMode = false; if (state.images.length >= MAX_IMAGES) return toast(`最多 ${MAX_IMAGES} 張照片`); $('#galInput').click(); },
  appendCamera: () => { state.appendMode = true; $('#camInput').click(); },
  appendGallery: () => { state.appendMode = true; $('#galInput').click(); },
  googleLogin, googleLogout,
  removeImg: (el) => {
    cancelPrefetch(el.dataset.id);
    state.images = state.images.filter((i) => i.id !== el.dataset.id);
    saveImages();
    renderHome();
  },
  pickCountry: (el) => {
    const nextCode = el.dataset.code;
    const changed = nextCode !== state.country;
    stopSpeech();
    state.country = nextCode;
    LS.set('ms.country', state.country);
    if (!state.menu) {
      state.tipPct = C().defaultTip ?? 10;
      state.tipCustomMode = false;
      if (changed && state.images.length) {
        const hadPrefetch = state.images.some((im) => prefetchJobs.has(im.id));
        clearAllPrefetch();
        if (hadPrefetch && isAuthed()) state.images.forEach((im) => enqueuePrefetch(im));
      }
    }
    closeSheet();
    renderFlags();
    renderCurrent();
    toast(`已切換為 ${C().name}（預設 ${C().currency}）`);
  },
  resumeLastMenu: () => {
    const last = loadLastMenu();
    if (!last) { toast('找不到上次的菜單紀錄'); renderHome(); return; }
    clearAllPrefetch();
    if (last.country && COUNTRIES[last.country]) {
      state.country = last.country;
      LS.set('ms.country', state.country);
    }
    state.menu = last.menu;
    state.sessionId = last.sessionId || `ord-${Date.now()}-${uid()}`;
    state.qty = { ...(last.qty || {}) };
    state.overrides = { ...(last.overrides || {}) };
    state.tipPct = typeof last.tipPct === 'number' ? last.tipPct : (C().defaultTip ?? 10);
    state.tipCustomMode = false;
    state.staffChecked = { ...(last.staffChecked || {}) };
    state.onlySelected = false;
    saveSession();
    renderFlags();
    show('menu');
    toast('已恢復上次菜單，可直接繼續加點');
  },
  dismissLastMenu: () => {
    clearLastMenu();
    renderHome();
  },
  resetRates: () => { state.rates = defaultRates(); LS.set('ms.currencyRates', state.rates); openSettings(); renderCurrent(); toast('已恢復預設匯率'); },
  newMenu: () => {
    if (calc().count) {
      if (!confirm('目前的點餐內容會被清除，確定要拍新菜單嗎？')) return;
      saveCurrentToHistory();
    } else if (state.menu) {
      saveLastMenu(state);
    }
    if (activeTranslateCtrl) activeTranslateCtrl.abort();
    clearAllPrefetch();
    state.menu = null;
    state.sessionId = null;
    state.qty = {};
    state.overrides = {};
    state.images = [];
    state.staffChecked = {};
    state.failedPages = [];
    saveSession();
    saveImages();
    show('home');
  },
  inc: (el) => changeQty(el.dataset.id, 1),
  dec: (el) => changeQty(el.dataset.id, -1),
  jumpCat: (el) => {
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
  setTip: (el) => {
    const v = el.dataset.tip;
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
  },
  toggleRoundSplit: () => {
    state.roundSplit = !state.roundSplit;
    LS.set('ms.roundSplit', state.roundSplit);
    renderOrder();
  },
  removeItem: (el) => { delete state.qty[el.dataset.id]; saveSession(); renderOrder(); },
  editPrice: (el) => openPriceEditor(el.dataset.id),
  savePrice: (el) => {
    const raw = $('#priceInput').value.trim().replace(',', '.');
    const v = parseFloat(raw);
    if (raw === '') state.overrides[el.dataset.id] = null;
    else if (v >= 0) state.overrides[el.dataset.id] = v;
    else return toast('請輸入有效的價格');
    saveSession();
    closeSheet();
    renderCurrent();
  },
  resetPrice: (el) => { delete state.overrides[el.dataset.id]; saveSession(); closeSheet(); renderCurrent(); },
  toOrder: () => { if (calc().count) show('order'); },
  backToMenu: () => show('menu'),
  toStaff: () => { if (calc().count) { saveCurrentToHistory(); show('staff'); } },
  backToOrder: () => { stopSpeech(); show('order'); },
  finishMeal: () => {
    if (!confirm('完成本次點餐並回首頁？\n（點餐明細已自動保存至歷史紀錄）')) return;
    stopSpeech();
    saveCurrentToHistory();
    if (activeTranslateCtrl) activeTranslateCtrl.abort();
    clearAllPrefetch();
    state.menu = null;
    state.sessionId = null;
    state.qty = {};
    state.overrides = {};
    state.images = [];
    state.staffChecked = {};
    state.failedPages = [];
    saveSession();
    saveImages();
    show('home');
    toast('已保存至歷史點餐紀錄');
  },
  clearOrder: () => { if (!confirm('確定要清空所有已選餐點嗎？')) return; state.qty = {}; state.staffChecked = {}; saveSession(); show('menu'); },
  toggleStaffCheck: (el) => {
    const id = el.dataset.id;
    state.staffChecked[id] = !state.staffChecked[id];
    renderStaff();
  },
  peopleInc: () => { state.people = Math.min(50, state.people + 1); LS.set('ms.people', state.people); renderOrder(); },
  peopleDec: () => { state.people = Math.max(1, state.people - 1); LS.set('ms.people', state.people); renderOrder(); },
  say: (el) => speak(el.dataset.say, el.dataset.key || null),
  lbClose: () => $('#lightbox').classList.add('hidden'),
  lbPrev: () => { state.lb.idx--; state.lb.zoom = 1; renderLightbox(); },
  lbNext: () => { state.lb.idx++; state.lb.zoom = 1; renderLightbox(); },
  lbZoomIn: () => zoomLb(1.5),
  lbZoomOut: () => zoomLb(1 / 1.5),
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el, e); }
});
$('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeSheet(); $('#lightbox').classList.add('hidden'); }
  if (e.key === 'Enter' && $('#sheet').classList.contains('open')) {
    if (e.target.id === 'priceInput') $('[data-act="savePrice"]')?.click();
  }
});
['camInput', 'galInput'].forEach((id) => $('#' + id).addEventListener('change', async (e) => {
  const files = e.target.files;
  if (files?.length) await handleFiles(files);
  e.target.value = '';
}));

/* ======================= Boot ======================= */
show(state.menu ? 'menu' : 'home');
checkAuth();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
