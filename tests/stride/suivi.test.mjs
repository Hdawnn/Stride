import assert from 'node:assert/strict';
import test from 'node:test';
import { act, daysAgo, withLoad } from './helpers.mjs';
import { compareActivities, cumulative, presets, summarize } from '../../js/compare.js';
import { healthReport } from '../../js/health.js';

const run = (d, over = {}) => act({ start_date_local: daysAgo(d), distance: 10000, moving_time: 3000, average_speed: 3.33, average_heartrate: 140, ...over });

test('santé : charge stable et jours de repos → risque faible', () => {
  const acts = withLoad(Array.from({ length: 40 }, (_, i) => run(i * 2 + 1)));
  const r = healthReport(acts, {});
  assert.equal(r.level.name, 'Faible');
  assert.ok(r.metrics.restDays14 >= 6);
  assert.ok(r.next && r.next.lo > 0 && r.next.hi >= r.next.lo);
});

test('santé : montée brutale de charge → alerte et semaine suivante allégée', () => {
  const calm = Array.from({ length: 14 }, (_, i) => run(8 + i * 2, { distance: 6000, moving_time: 2000, average_speed: 3 }));
  const spike = Array.from({ length: 7 }, (_, i) => run(i, { distance: 22000, moving_time: 7200, average_speed: 3.05 }));
  const acts = withLoad([...calm, ...spike]);
  const r = healthReport(acts, {});
  assert.notEqual(r.level.name, 'Faible');
  assert.ok(r.metrics.ramp > 1.5);
  assert.ok(r.metrics.streak >= 7);
  assert.ok(r.flags.some((f) => f.tone === 'bad'));
  assert.ok(r.next.hi <= r.metrics.L7, 'la semaine conseillée ne dépasse pas la charge actuelle');
});

test('santé : sans activité récente, pas de plantage', () => {
  const r = healthReport(withLoad([run(200)]), {});
  assert.equal(r.level.name, 'Faible');
  assert.equal(r.metrics.monotony, null);
  assert.deepEqual(healthReport([], {}).flags, []);
});

test('comparaison de périodes : cumul et synthèse', () => {
  const now = new Date();
  const acts = withLoad([run(1), run(3, { distance: 5000, moving_time: 1500, average_speed: 3.33 }), run(40)]);
  const [, , a] = presets(now).find(([k]) => k === 'd30');
  const s = summarize(acts, a.from, a.to);
  assert.equal(s.count, 2);
  assert.equal(s.dist, 15000);
  assert.equal(s.days, 2);
  const cum = cumulative(acts, a.from, a.to);
  assert.equal(cum.length, 30);
  assert.equal(cum[cum.length - 1].y, 15000);
  assert.ok(cum.every((p, i) => i === 0 || p.y >= cum[i - 1].y));
  assert.equal(presets(now).length, 5);
  for (const [, , x, y] of presets(now)) assert.ok(x.from < x.to && y.from < y.to);
});

test('comparaison d’activités : meilleur côté selon la mesure', () => {
  const fast = run(1, { average_speed: 3.8, average_heartrate: 150, distance: 10000, moving_time: 2630 });
  const slow = run(5, { average_speed: 3.2, average_heartrate: 145, distance: 10000, moving_time: 3125 });
  const rows = Object.fromEntries(compareActivities(fast, slow).map((r) => [r.key, r]));
  assert.equal(rows.speed.better, 'a');
  assert.equal(rows.hr.better, 'b'); // FC plus basse = mieux à distance égale
  assert.equal(rows.dist.better, null);
});
