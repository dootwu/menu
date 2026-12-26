import { CURRENCIES } from './config.js';

export const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};

export const defaultRates = () => Object.fromEntries(Object.values(CURRENCIES).map((c) => [c.code, c.rate]));

export function loadSavedSession() {
  const s = LS.get('ms.session', null);
  if (s && s.menu && Array.isArray(s.menu.items)) {
    return {
      menu: s.menu,
      sessionId: s.sessionId || null,
      qty: s.qty || {},
      overrides: s.overrides || {},
      tipPct: typeof s.tipPct === 'number' ? s.tipPct : 10,
    };
  }
  return null;
}

export function saveSession(state) {
  if (state.menu) {
    LS.set('ms.session', {
      menu: state.menu,
      sessionId: state.sessionId || null,
      qty: state.qty,
      overrides: state.overrides,
      tipPct: state.tipPct,
    });
  } else {
    LS.del('ms.session');
  }
}

export function saveImages(images) {
  let imgs = images;
  while (imgs.length && !LS.set('ms.images', imgs)) imgs = imgs.slice(1);
  if (!imgs.length) LS.del('ms.images');
}

const LAST_MENU_KEY = 'ms.lastMenu';

export function loadLastMenu() {
  const s = LS.get(LAST_MENU_KEY, null);
  if (s && s.menu && Array.isArray(s.menu.items) && s.menu.items.length) return s;
  return null;
}

export function saveLastMenu(state) {
  if (!state.menu || !Array.isArray(state.menu.items) || !state.menu.items.length) return;
  LS.set(LAST_MENU_KEY, {
    savedAt: Date.now(),
    country: state.country,
    menu: state.menu,
    sessionId: state.sessionId || null,
    qty: { ...state.qty },
    overrides: { ...state.overrides },
    tipPct: state.tipPct,
    staffChecked: { ...state.staffChecked },
  });
}

export function clearLastMenu() {
  LS.del(LAST_MENU_KEY);
}

const HISTORY_KEY = 'ms.history';
const MAX_HISTORY = 20;

export function loadHistory() {
  const list = LS.get(HISTORY_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function saveHistory(list) {
  LS.set(HISTORY_KEY, list.slice(0, MAX_HISTORY));
}

export function upsertHistoryRecord(record) {
  const list = loadHistory().filter((r) => r.id !== record.id);
  list.unshift(record);
  const trimmed = list.slice(0, MAX_HISTORY);
  saveHistory(trimmed);
  return trimmed;
}

export function deleteHistoryRecord(id) {
  const next = loadHistory().filter((r) => r.id !== id);
  saveHistory(next);
  return next;
}
