'use strict';
const { STRAVA, clearSession, configured, getSession, send, setSession, tokenRequest } = require('./_lib');

// Seuls ces endpoints Strava (lecture) sont relayés.
const ALLOWED = [
  /^\/athlete$/,
  /^\/athlete\/zones$/,
  /^\/athlete\/activities$/,
  /^\/athletes\/\d+\/stats$/,
  /^\/activities\/\d+$/,
  /^\/activities\/\d+\/(streams|laps|zones)$/,
];

module.exports = async (req, res) => {
  if (!configured()) return send(res, 503, { error: 'Backend non configuré.' });
  let session = getSession(req);
  if (!session) return send(res, 401, { error: 'Non connecté.' });

  const url = new URL(req.url, 'http://x');
  const path = url.searchParams.get('path') || '';
  if (!ALLOWED.some((re) => re.test(path))) return send(res, 400, { error: 'Endpoint non autorisé.' });

  try {
    if (session.expires_at < Date.now() / 1000 + 60) {
      let t;
      try {
        t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: session.refresh_token });
      } catch (e) {
        if (e.status === 400 || e.status === 401) {
          clearSession(req, res);
          return send(res, 401, { error: 'Autorisation Strava révoquée ou expirée.' });
        }
        throw e;
      }
      session = { ...session, access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at };
      setSession(req, res, session);
    }
    url.searchParams.delete('path');
    const qs = url.searchParams.toString();
    const r = await fetch(`${STRAVA}/api/v3${path}${qs ? `?${qs}` : ''}`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    if (r.status === 401) {
      clearSession(req, res);
      return send(res, 401, { error: 'Session Strava expirée.' });
    }
    for (const name of ['x-ratelimit-usage', 'x-ratelimit-limit', 'x-readratelimit-usage', 'x-readratelimit-limit']) {
      const v = r.headers.get(name);
      if (v) res.setHeader(name, v);
    }
    const text = await r.text();
    res.statusCode = r.status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'private, no-store');
    res.end(text);
  } catch (e) {
    send(res, 502, { error: 'Erreur de communication avec Strava.' });
  }
};
