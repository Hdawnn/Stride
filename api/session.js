'use strict';
const { configured, getSession, send } = require('./_lib');

module.exports = (req, res) => {
  if (!configured()) return send(res, 200, { configured: false, authenticated: false });
  const s = getSession(req);
  send(res, 200, { configured: true, authenticated: Boolean(s), athlete: s ? s.athlete : null });
};
