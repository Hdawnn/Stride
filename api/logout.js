'use strict';
const { clearSession, send } = require('./_lib');

module.exports = (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST requis' });
  clearSession(req, res);
  send(res, 200, { ok: true });
};
