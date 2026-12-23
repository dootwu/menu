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
