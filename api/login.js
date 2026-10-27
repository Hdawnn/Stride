'use strict';
const crypto = require('crypto');
const { STATE_COOKIE, appendCookie, baseUrl, configured, cookie, redirect, send } = require('./_lib');

module.exports = (req, res) => {
  if (!configured()) return send(res, 503, { error: 'Variables STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET et SESSION_SECRET manquantes.' });
  const state = crypto.randomBytes(16).toString('hex');
  appendCookie(res, cookie(req, STATE_COOKIE, state, 600));
  const params = new URLSearchParams({
    client_id: process.env.STRAVA_CLIENT_ID,
    redirect_uri: `${baseUrl(req)}/api/callback`,
    response_type: 'code',
    approval_prompt: 'auto',
    scope: 'read,activity:read_all,profile:read_all',
    state,
  });
  redirect(res, `https://www.strava.com/oauth/authorize?${params}`);
};
