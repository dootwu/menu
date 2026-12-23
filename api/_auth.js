// 共用認證工具：Google OAuth 白名單 + HMAC-SHA256 長效簽章 Session Cookie
// 僅使用 Node.js 內建 crypto，無額外 npm 依賴。
// 環境變數：
//   GOOGLE_CLIENT_ID      必填（Google OAuth Client ID）
//   GOOGLE_CLIENT_SECRET  必填（Google OAuth Client Secret）
//   ALLOWED_EMAILS        必填（白名單 Email，逗號／換行分隔，不分大小寫）
//   SESSION_SECRET        必填（建議至少 32 字元隨機字串，用來簽章 Cookie）
//   SESSION_TTL_DAYS      選填（預設 30 天）
//   APP_ORIGIN            選填（例如 https://your-app.vercel.app；未填則自動由請求標頭判斷）

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'ms_session';
export const OAUTH_STATE_COOKIE = 'ms_oauth_state';
const DEFAULT_TTL_DAYS = 30;
const REFRESH_AFTER_MS = 24 * 60 * 60 * 1000; // 超過 1 天即自動滑動續期

const b64url = (buf) => Buffer.from(buf).toString('base64url');

export function getSessionTtlSeconds() {
  const days = Number(process.env.SESSION_TTL_DAYS);
  const validDays = Number.isFinite(days) && days > 0 ? Math.min(days, 365) : DEFAULT_TTL_DAYS;
  return Math.round(validDays * 24 * 60 * 60);
}

export function getAllowedEmails() {
  return new Set(
    String(process.env.ALLOWED_EMAILS || '')
      .split(/[\s,;]+/)
      .map((s) => {
        const v = s.trim().toLowerCase();
        return v && !v.includes('@') ? `${v}@gmail.com` : v;
      })
      .filter(Boolean),
  );
}

export function isEmailAllowed(email) {
  if (typeof email !== 'string' || !email.trim()) return false;
  return getAllowedEmails().has(email.trim().toLowerCase());
}

export function getOrigin(req) {
  const configured = String(process.env.APP_ORIGIN || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  const proto = String(req.headers?.['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers?.['x-forwarded-host'] || req.headers?.host || 'localhost:3000').split(',')[0].trim();
  return `${proto}://${host}`;
}

function isSecureRequest(req) {
  const origin = getOrigin(req);
  return origin.startsWith('https://');
}

export function parseCookies(req) {
  const header = req.headers?.cookie;
  const out = {};
  if (!header) return out;
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
  }
  return out;
}

function appendSetCookie(res, cookieStr) {
  if (!res || typeof res.setHeader !== 'function') return;
  const prev = typeof res.getHeader === 'function' ? res.getHeader('Set-Cookie') : undefined;
  if (!prev) {
    res.setHeader('Set-Cookie', cookieStr);
  } else if (Array.isArray(prev)) {
    res.setHeader('Set-Cookie', [...prev, cookieStr]);
  } else {
    res.setHeader('Set-Cookie', [prev, cookieStr]);
  }
}

function sign(payloadB64, secret) {
  return createHmac('sha256', secret).update(payloadB64).digest('base64url');
}

function verifySig(payloadB64, sigB64, secret) {
  if (!payloadB64 || !sigB64 || !secret) return false;
  const expected = sign(payloadB64, secret);
  const a = Buffer.from(sigB64);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function createSessionToken({ email, name = '' }, secret = process.env.SESSION_SECRET) {
  const now = Date.now();
  const ttlMs = getSessionTtlSeconds() * 1000;
  const payload = b64url(JSON.stringify({
    email: String(email).trim().toLowerCase(),
    name: String(name || '').trim().slice(0, 80),
    iat: now,
    exp: now + ttlMs,
  }));
  return `${payload}.${sign(payload, secret)}`;
}

export function setSessionCookie(req, res, user) {
  const secret = process.env.SESSION_SECRET;
  const token = createSessionToken(user, secret);
  const maxAge = getSessionTtlSeconds();
  const secure = isSecureRequest(req) ? '; Secure' : '';
  appendSetCookie(
    res,
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`,
  );
}

export function clearSessionCookie(req, res) {
  const secure = isSecureRequest(req) ? '; Secure' : '';
  appendSetCookie(
    res,
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`,
  );
}

export function createOAuthStateCookie(req, res) {
  const secret = process.env.SESSION_SECRET;
  const nonce = randomBytes(18).toString('base64url');
  const payload = b64url(JSON.stringify({ n: nonce, exp: Date.now() + 10 * 60 * 1000 }));
  const token = `${payload}.${sign(payload, secret)}`;
  const secure = isSecureRequest(req) ? '; Secure' : '';
  appendSetCookie(
    res,
    `${OAUTH_STATE_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${secure}`,
  );
  return nonce;
}

export function verifyAndClearOAuthState(req, res, returnedState) {
  const secret = process.env.SESSION_SECRET;
  const secure = isSecureRequest(req) ? '; Secure' : '';
  appendSetCookie(
    res,
    `${OAUTH_STATE_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`,
  );
  const raw = parseCookies(req)[OAUTH_STATE_COOKIE];
  if (!raw || !returnedState || !secret) return false;
  const [payloadB64, sigB64] = raw.split('.');
  if (!verifySig(payloadB64, sigB64, secret)) return false;
  try {
    const data = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!data?.n || typeof data.exp !== 'number' || data.exp < Date.now()) return false;
    const a = Buffer.from(String(data.n));
    const b = Buffer.from(String(returnedState));
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/**
 * 驗證請求中的 Session Cookie：
 * 1. 簽章正確且未過期
 * 2. Email 仍在 ALLOWED_EMAILS 白名單內（從 Vercel 刪除並重新部署後立刻生效）
 * 3. 若距離上次簽發已超過 1 天，自動滑動續期
 */
export function verifySession(req, res) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || getAllowedEmails().size === 0) {
    return { ok: false, misconfigured: true };
  }
  const raw = parseCookies(req)[SESSION_COOKIE];
  if (!raw) return { ok: false, reason: 'missing' };

  const [payloadB64, sigB64] = raw.split('.');
  if (!verifySig(payloadB64, sigB64, secret)) {
    if (res) clearSessionCookie(req, res);
    return { ok: false, reason: 'invalid' };
  }
  try {
    const data = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!data?.email || typeof data.exp !== 'number' || data.exp < Date.now()) {
      if (res) clearSessionCookie(req, res);
      return { ok: false, reason: 'expired' };
    }
    if (!isEmailAllowed(data.email)) {
      if (res) clearSessionCookie(req, res);
      return { ok: false, reason: 'not_allowed' };
    }
    const user = { email: data.email, name: data.name || '' };
    if (res && typeof data.iat === 'number' && Date.now() - data.iat > REFRESH_AFTER_MS) {
      setSessionCookie(req, res, user);
    }
    return { ok: true, user };
  } catch {
    if (res) clearSessionCookie(req, res);
    return { ok: false, reason: 'invalid' };
  }
}
