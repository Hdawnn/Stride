import assert from 'node:assert/strict';
import test from 'node:test';
import * as F from '../../js/format.js';
import { decode, encode } from '../../js/polyline.js';

test('clock / hm', () => {
  assert.equal(F.clock(65), '1:05');
  assert.equal(F.clock(3725), '1:02:05');
  assert.equal(F.hm(3600 * 12 + 5 * 60), '12 h 05');
  assert.equal(F.hm(2700), '45 min');
});

test('allure et vitesse selon le sport', () => {
  F.setUnits('metric');
  assert.equal(F.speed(1000 / 300, 'run'), '5:00 /km');
  assert.equal(F.speed(100 / 90, 'swim'), '1:30 /100 m');
  assert.equal(F.speed(25 / 3.6, 'ride'), '25,0 km/h');
  assert.equal(F.speed(0, 'run'), '—');
});

test('distance avec virgule décimale et unités impériales', () => {
  F.setUnits('metric');
  assert.equal(F.dist(7110, 1), '7,1 km');
  F.setUnits('imperial');
  assert.equal(F.dist(1609.344, 2), '1,00 mi');
  assert.equal(F.speed(1609.344 / 480, 'run'), '8:00 /mi');
  F.setUnits('metric');
});

test('polyline : exemple officiel Google et aller-retour', () => {
  const pts = decode('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  assert.deepEqual(pts, [[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]);
  assert.equal(encode(pts), '_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  const round = decode(encode([[45.764, 4.8357], [45.7651, 4.8369]]));
  assert.ok(Math.abs(round[1][0] - 45.7651) < 1e-5);
});
