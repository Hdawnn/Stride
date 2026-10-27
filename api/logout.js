'use strict';
const { STRAVA, clearSession, getSession, configured, sameOrigin, send } = require('./_lib');

// POST /api/logout            : efface la session locale.
// POST /api/logout?revoke=1   : révoque aussi l'autorisation côté Strava.
module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST requis' });
  if (!sameOrigin(req)) return send(res, 403, { error: 'Origine refusée' });
  const revoke = new URL(req.url, 'http://x').searchParams.get('revoke') === '1';
  if (revoke && configured()) {
    const s = getSession(req);
    if (s) {
      try {
        await fetch(`${STRAVA}/oauth/deauthorize`, { method: 'POST', headers: { Authorization: `Bearer ${s.access_token}` } });
      } catch {}
    }
  }
  clearSession(req, res);
  send(res, 200, { ok: true });
};
