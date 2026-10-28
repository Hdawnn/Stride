import assert from 'node:assert/strict';
import test from 'node:test';
import { act, daysAgo, withLoad } from './helpers.mjs';
import { compareActivities, cumulative, presets, summarize } from '../../js/compare.js';
import { gearSummary, rotation } from '../../js/gear.js';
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

test('matériel : kilométrage, usure et projection', () => {
  const acts = withLoad([
    ...Array.from({ length: 30 }, (_, i) => run(i * 3 + 1, { gear_id: 'g1', distance: 20000 })), // 600 km
    ...Array.from({ length: 5 }, (_, i) => run(i * 10 + 1, { gear_id: 'g2', distance: 10000 })),
    ...Array.from({ length: 4 }, (_, i) => act({ sport_type: 'Ride', start_date_local: daysAgo(i * 5 + 1), distance: 50000, moving_time: 6000, average_speed: 8, gear_id: 'b1' })),
  ]);
  const gear = { g1: { kind: 'shoe', name: 'Pegasus', km: 650 }, g2: { kind: 'shoe', name: 'Vaporfly', km: 50, retired: false }, b1: { kind: 'bike', name: 'Gravel', km: 200 } };
  const s = gearSummary(acts, gear, {}, Date.now());
  const g1 = s.find((x) => x.id === 'g1');
  assert.equal(g1.status, 'soon'); // 650 / 700 = 93 %
  assert.ok(g1.weeksLeft > 0 && g1.weeksLeft < 10);
  assert.equal(s.find((x) => x.id === 'b1').kind, 'bike');
  const over = gearSummary(acts, gear, { gearLimits: { g1: 500 } }).find((x) => x.id === 'g1');
  assert.equal(over.status, 'over');
  assert.equal(over.weeksLeft, 0);
  const aside = gearSummary(acts, gear, { gearAside: { g1: true } });
  assert.equal(aside.find((x) => x.id === 'g1').status, 'aside');
  assert.equal(aside[aside.length - 1].id, 'g1', 'le matériel mis de côté passe en dernier');
  const rot = rotation(s);
  assert.ok(Math.abs(rot.reduce((t, x) => t + x.share, 0) - 1) < 1e-9);
});

test('matériel importé : nom lu dans l’identifiant', () => {
  const acts = withLoad(Array.from({ length: 3 }, (_, i) => run(i + 1, { gear_id: 'imp:Nike Pegasus 41' })));
  assert.equal(gearSummary(acts, {})[0].name, 'Nike Pegasus 41');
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
