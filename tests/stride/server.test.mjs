import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
process.env.SESSION_SECRET = '0123456789abcdef0123';
process.env.STRAVA_CLIENT_ID = '1';
process.env.STRAVA_CLIENT_SECRET = 'x';
const lib = require('../../api/_lib.js');

const req = (headers = {}) => ({ headers: { host: 'stride.test', ...headers } });
const fakeRes = () => {
  const h = {};
  return { h, getHeader: (k) => h[k], setHeader: (k, v) => (h[k] = v) };
};

test('configuration détectée', () => assert.equal(lib.configured(), true));

test('session chiffrée : aller-retour, falsification refusée, cookie httpOnly', () => {
  const res = fakeRes();
  lib.setSession(req(), res, { access_token: 'secret-token', refresh_token: 'r', athlete: { id: 7 } });
  const cookie = res.h['Set-Cookie'];
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Secure/);
  assert.ok(!cookie.includes('secret-token'));
  const value = cookie.split(';')[0];
  const back = lib.getSession({ headers: { cookie: value } });
  assert.equal(back.athlete.id, 7);
  const tampered = value.slice(0, -4) + (value.endsWith('AAAA') ? 'BBBB' : 'AAAA');
  assert.equal(lib.getSession({ headers: { cookie: tampered } }), null);
  assert.equal(lib.getSession({ headers: {} }), null);
});

test('cookie non Secure en local', () => {
  const res = fakeRes();
  lib.setSession({ headers: { host: 'localhost:3000' } }, res, { a: 1 });
  assert.ok(!/Secure/.test(res.h['Set-Cookie']));
});

test('même origine pour les actions d’écriture', () => {
  assert.equal(lib.sameOrigin(req()), true);
  assert.equal(lib.sameOrigin(req({ origin: 'https://stride.test' })), true);
  assert.equal(lib.sameOrigin(req({ origin: 'https://evil.test' })), false);
  assert.equal(lib.sameOrigin(req({ 'sec-fetch-site': 'cross-site' })), false);
  assert.equal(lib.sameOrigin(req({ 'sec-fetch-site': 'same-origin' })), true);
});

test('URL de base derrière un proxy', () => {
  assert.equal(lib.baseUrl(req({ 'x-forwarded-proto': 'https' })), 'https://stride.test');
  assert.equal(lib.baseUrl({ headers: { host: 'localhost:3000' } }), 'http://localhost:3000');
});

test('cookie mal encodé : ignoré sans faire échouer la requête', () => {
  const res = fakeRes();
  lib.setSession(req(), res, { athlete: { id: 9 } });
  const good = res.h['Set-Cookie'].split(';')[0];
  const parsed = lib.cookies({ headers: { cookie: `autre=%E0%A4%A; ${good}` } });
  assert.equal(parsed.autre, '%E0%A4%A');
  assert.equal(lib.getSession({ headers: { cookie: `autre=%E0%A4%A; ${good}` } }).athlete.id, 9);
});
