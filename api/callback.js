'use strict';
const { STATE_COOKIE, appendCookie, configured, cookie, cookies, redirect, send, setSession, tokenRequest } = require('./_lib');

module.exports = async (req, res) => {
  if (!configured()) return send(res, 503, { error: 'Configuration serveur incomplète.' });
  const url = new URL(req.url, 'http://x');
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const scope = url.searchParams.get('scope') || '';
  appendCookie(res, cookie(req, STATE_COOKIE, '', 0));

  if (url.searchParams.get('error') || !code) return redirect(res, '/?auth=denied');
  if (!state || state !== cookies(req)[STATE_COOKIE]) return redirect(res, '/?auth=state');
  if (!scope.includes('activity:read_all')) return redirect(res, '/?auth=scope');

  try {
    const t = await tokenRequest({ grant_type: 'authorization_code', code });
    const a = t.athlete || {};
    setSession(req, res, {
      access_token: t.access_token,
      refresh_token: t.refresh_token,
      expires_at: t.expires_at,
      athlete: { id: a.id, firstname: a.firstname, lastname: a.lastname, profile: a.profile_medium || a.profile },
    });
    redirect(res, '/#/');
  } catch {
    redirect(res, '/?auth=error');
  }
};
