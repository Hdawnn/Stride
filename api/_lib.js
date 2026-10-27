'use strict';
const crypto = require('crypto');

const SESSION_COOKIE = 'stride_session';
const STATE_COOKIE = 'stride_state';
const YEAR = 60 * 60 * 24 * 365;
const STRAVA = (process.env.STRAVA_BASE_URL || 'https://www.strava.com').replace(/\/$/, '');

function configured() {
  return Boolean(
    process.env.STRAVA_CLIENT_ID &&
      process.env.STRAVA_CLIENT_SECRET &&
      process.env.SESSION_SECRET &&
      process.env.SESSION_SECRET.length >= 16
  );
}

function key() {
  return crypto.createHash('sha256').update(process.env.SESSION_SECRET).digest();
}

function seal(obj) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify(obj), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), enc]).toString('base64url');
}

function unseal(str) {
  try {
    const buf = Buffer.from(str, 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key(), buf.subarray(0, 12));
    decipher.setAuthTag(buf.subarray(12, 28));
    const dec = Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]);
    return JSON.parse(dec.toString('utf8'));
  } catch {
    return null;
  }
}

// Un cookie mal encodé (posé par un autre site ou une extension) ne doit pas faire échouer toute la requête.
function safeDecode(v) {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

function cookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = safeDecode(part.slice(i + 1).trim());
  }
  return out;
}

function isLocal(req) {
  return /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '');
}

function cookie(req, name, value, maxAge) {
  const flags = ['Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAge}`];
  if (!isLocal(req)) flags.push('Secure');
  return `${name}=${encodeURIComponent(value)}; ${flags.join('; ')}`;
}

function appendCookie(res, value) {
  const prev = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', prev ? [].concat(prev, value) : value);
}

function setSession(req, res, session) {
  appendCookie(res, cookie(req, SESSION_COOKIE, seal(session), YEAR));
}

function clearSession(req, res) {
  appendCookie(res, cookie(req, SESSION_COOKIE, '', 0));
}

function getSession(req) {
  const raw = cookies(req)[SESSION_COOKIE];
  return raw ? unseal(raw) : null;
}

function baseUrl(req) {
  const proto = isLocal(req) ? 'http' : req.headers['x-forwarded-proto'] || 'https';
  return `${proto}://${req.headers.host}`;
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  res.end(JSON.stringify(body));
}

function redirect(res, location) {
  res.statusCode = 302;
  res.setHeader('Location', location);
  res.setHeader('Cache-Control', 'no-store');
  res.end();
}

async function tokenRequest(params) {
  const r = await fetch(`${STRAVA}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.STRAVA_CLIENT_ID,
      client_secret: process.env.STRAVA_CLIENT_SECRET,
      ...params,
    }),
  });
  if (!r.ok) throw Object.assign(new Error(`Strava OAuth ${r.status}`), { status: r.status });
  return r.json();
}

// Protège les actions d'écriture (déconnexion) contre les requêtes inter-sites.
function sameOrigin(req) {
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return false;
  const origin = req.headers.origin;
  if (origin) {
    try {
      return new URL(origin).host === req.headers.host;
    } catch {
      return false;
    }
  }
  return true;
}

module.exports = {
  STRAVA,
  STATE_COOKIE,
  appendCookie,
  baseUrl,
  clearSession,
  configured,
  cookie,
  cookies,
  getSession,
  redirect,
  sameOrigin,
  send,
  setSession,
  tokenRequest,
};
