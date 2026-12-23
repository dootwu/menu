import { MAX_EDGE, JPEG_QUALITY, AI_CONTRAST } from './config.js';

export function loadImg(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image load failed'));
    img.src = src;
  });
}

export async function compress(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImg(url);
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const s = Math.min(1, MAX_EDGE / Math.max(w, h));
    const cw = Math.round(w * s);
    const ch = Math.round(h * s);
    const cv = document.createElement('canvas');
    cv.width = cw;
    cv.height = ch;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, 0, 0, cw, ch);
    return cv.toDataURL('image/jpeg', JPEG_QUALITY);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function toAiBase64(dataUrl) {
  const img = await loadImg(dataUrl);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const s = Math.min(1, MAX_EDGE / Math.max(w, h));
  const cw = Math.round(w * s);
  const ch = Math.round(h * s);
  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, cw, ch);
  ctx.drawImage(img, 0, 0, cw, ch);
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

export async function parseSinglePage(base64, country, signal) {
  const res = await fetch('/api/parse-menu', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      country,
      image: { mimeType: 'image/jpeg', data: base64 },
    }),
    signal,
  });
  let data = null;
  try { data = await res.json(); } catch {}
  if (!res.ok) {
    const err = new Error(res.status === 413 ? '圖片太大，請重拍再試' : (data?.error || `翻譯失敗（${res.status}）`));
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function runPool(items, limit, fn) {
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

export function mergeMenus(pages) {
  const merged = {
    restaurantNameOriginal: null,
    currency: null,
    currencySymbol: null,
    serviceChargeNote: null,
    items: [],
  };
  const seen = new Map();
  const normKey = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();

  for (const p of pages) {
    merged.restaurantNameOriginal ||= p.restaurantNameOriginal || null;
    merged.currency ||= p.currency || null;
    merged.currencySymbol ||= p.currencySymbol || null;
    merged.serviceChargeNote ||= p.serviceChargeNote || null;
    for (const it of p.items || []) {
      const k = normKey(it.originalName || it.translatedName);
      if (k && seen.has(k)) {
        const idx = seen.get(k);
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

export async function fetchMe() {
  const res = await fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store' });
  if (!res.ok) return null;
  return res.json();
}

export async function postLogout() {
  try { await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }); } catch {}
}
