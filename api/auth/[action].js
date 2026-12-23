// Vercel Serverless Function — /api/auth/[action]
// 支援路由：
//   GET  /api/auth/login     導向 Google 登入頁（僅要求 openid email profile）
//   GET  /api/auth/callback  接收 Google OAuth 回傳，核對白名單後簽發長效 Cookie
//   GET  /api/auth/me        回傳目前登入狀態
//   POST /api/auth/logout    清除登入 Cookie

import {
  clearSessionCookie,
  createOAuthStateCookie,
  getAllowedEmails,
  getOrigin,
  isEmailAllowed,
  setSessionCookie,
  verifyAndClearOAuthState,
  verifySession,
} from '../_auth.js';

function getAction(req) {
  if (req.query?.action) return String(req.query.action);
  const pathname = new URL(req.url || '/', 'http://localhost').pathname;
  return pathname.split('/').filter(Boolean).pop() || '';
}

function redirect(res, location) {
  res.statusCode = 302;
  res.setHeader('Location', location);
  res.end();
}

function checkOAuthEnv() {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, SESSION_SECRET } = process.env;
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !SESSION_SECRET || getAllowedEmails().size === 0) {
    return null;
  }
  return { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, SESSION_SECRET };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const action = getAction(req);

  // ---------- GET /api/auth/me ----------
  if (action === 'me') {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return res.status(405).json({ error: 'Method Not Allowed' });
    }
    const result = verifySession(req, res);
    if (result.misconfigured) {
      return res.status(500).json({ error: '伺服器尚未設定 Google 登入環境變數' });
    }
    if (!result.ok) {
      return res.status(200).json({ authenticated: false, reason: result.reason });
    }
    return res.status(200).json({ authenticated: true, user: result.user });
  }

  // ---------- POST /api/auth/logout ----------
  if (action === 'logout') {
    if (req.method !== 'POST' && req.method !== 'GET') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ error: 'Method Not Allowed' });
    }
    clearSessionCookie(req, res);
    if (req.method === 'GET') return redirect(res, '/');
    return res.status(200).json({ ok: true });
  }

  // ---------- GET /api/auth/login ----------
  if (action === 'login') {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return res.status(405).json({ error: 'Method Not Allowed' });
    }
    const env = checkOAuthEnv();
    if (!env) return redirect(res, '/?auth_error=config');

    const origin = getOrigin(req);
    const redirectUri = `${origin}/api/auth/callback`;
    const state = createOAuthStateCookie(req, res);
    const params = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    });
    return redirect(res, `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  }

  // ---------- GET /api/auth/callback ----------
  if (action === 'callback') {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return res.status(405).json({ error: 'Method Not Allowed' });
    }
    const env = checkOAuthEnv();
    if (!env) return redirect(res, '/?auth_error=config');

    const url = new URL(req.url || '/', getOrigin(req));
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    const oauthErr = url.searchParams.get('error');

    if (oauthErr) return redirect(res, '/?auth_error=cancelled');
    if (!code || !verifyAndClearOAuthState(req, res, state)) {
      return redirect(res, '/?auth_error=state');
    }

    try {
      const origin = getOrigin(req);
      const redirectUri = `${origin}/api/auth/callback`;

      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: env.GOOGLE_CLIENT_ID,
          client_secret: env.GOOGLE_CLIENT_SECRET,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });
      if (!tokenRes.ok) {
        console.error('[auth] token exchange failed', tokenRes.status, await tokenRes.text());
        return redirect(res, '/?auth_error=failed');
      }
      const tokenData = await tokenRes.json();
      if (!tokenData.access_token) return redirect(res, '/?auth_error=failed');

      const userRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      if (!userRes.ok) {
        console.error('[auth] userinfo failed', userRes.status);
        return redirect(res, '/?auth_error=failed');
      }
      const profile = await userRes.json();
      if (!profile.email || profile.email_verified === false) {
        return redirect(res, '/?auth_error=failed');
      }

      if (!isEmailAllowed(profile.email)) {
        clearSessionCookie(req, res);
        return redirect(res, '/?auth_error=not_allowed');
      }

      setSessionCookie(req, res, { email: profile.email, name: profile.name || '' });
      return redirect(res, '/');
    } catch (err) {
      console.error('[auth] callback error', err);
      return redirect(res, '/?auth_error=failed');
    }
  }

  return res.status(404).json({ error: 'Not Found' });
}
