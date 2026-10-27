import assert from 'node:assert/strict';
import test from 'node:test';
import { DAY, act, daysAgo } from './helpers.mjs';
import { EFFORTS, bestEfforts, currentVdot, pacingPlan, riegel, speedAt, timeForVdot, trainingPaces, vdotOf, vdotTimeline } from '../../js/running.js';

test('VDOT : valeurs des tables de Daniels', () => {
  assert.ok(Math.abs(vdotOf(5000, 20 * 60) - 49.8) < 0.15);
  assert.ok(Math.abs(vdotOf(10000, 40 * 60) - 51.9) < 0.2);
  assert.ok(Math.abs(vdotOf(42195, 3 * 3600) - 53.5) < 0.3);
});

test('timeForVdot est l’inverse de vdotOf', () => {
  for (const [d, t] of [[5000, 1300], [10000, 2700], [21097.5, 6000], [42195, 12000]]) {
    const v = vdotOf(d, t);
    assert.ok(Math.abs(timeForVdot(v, d) - t) < 1, `${d}`);
  }
});

test('allures d’entraînement ordonnées du plus lent au plus rapide', () => {
  const p = trainingPaces(50);
  assert.ok(p.easy.fast < p.marathon.fast && p.marathon.fast < p.threshold.fast && p.threshold.fast < p.interval.fast && p.interval.fast < p.repetition.fast);
  assert.ok(p.easy.slow < p.easy.fast);
  assert.ok(speedAt(50, 1) > 3.5 && speedAt(50, 1) < 5.5);
});

test('Riegel', () => assert.ok(Math.abs(riegel(1200, 5000, 10000) - 2501) < 3));

test('plan d’allure : somme = temps total, négatif = fin plus rapide', () => {
  for (const s of ['even', 'negative', 'positive']) {
    const plan = pacingPlan(10000, 3000, s);
    assert.equal(plan.length, 10);
    assert.ok(Math.abs(plan.at(-1).cum - 3000) < 0.01);
  }
  const neg = pacingPlan(10000, 3000, 'negative');
  assert.ok(neg[9].pace < neg[0].pace);
  const odd = pacingPlan(5500, 1650, 'even');
  assert.equal(odd.length, 6);
  assert.equal(odd[5].len, 500);
  assert.ok(Math.abs(odd[5].pace - 300) < 0.01);
});

test('meilleurs efforts : garde le plus rapide et l’historique des records', () => {
  const a = act({ start_date_local: daysAgo(30) });
  const b = act({ start_date_local: daysAgo(10) });
  const c = act({ start_date_local: daysAgo(5) });
  const details = new Map([
    [a.id, { id: a.id, best_efforts: [{ name: '5k', distance: 5000, elapsed_time: 1300 }] }],
    [b.id, { id: b.id, best_efforts: [{ name: '5k', distance: 5000, elapsed_time: 1250 }] }],
    [c.id, { id: c.id, best_efforts: [{ name: '5k', distance: 5000, elapsed_time: 1280 }] }],
  ]);
  const e = bestEfforts([a, b, c], details).find((x) => x.name === '5k');
  assert.equal(e.best.t, 1250);
  assert.deepEqual(e.history.map((h) => h.y), [1300, 1250]);
  assert.equal(EFFORTS.length, 13);
});

test('niveau actuel : préfère un effort fiable à une sortie entière', () => {
  const easy = act({ start_date_local: daysAgo(3), distance: 12000, moving_time: 4200, average_speed: 12000 / 4200 });
  const race = act({ start_date_local: daysAgo(40), distance: 10000, moving_time: 2400, average_speed: 10000 / 2400, workout_type: 1 });
  const v = currentVdot([easy, race], new Map());
  assert.equal(v.source, 'race');
  assert.ok(Math.abs(v.v - vdotOf(10000, 2400)) < 1e-9);
  const only = currentVdot([easy], new Map());
  assert.equal(only.source, 'activity');
  assert.equal(currentVdot([], new Map()), null);
});

test('évolution du niveau : un point par mois avec données', () => {
  const now = new Date();
  const acts = [act({ start_date_local: daysAgo(100), workout_type: 1 }), act({ start_date_local: daysAgo(5), distance: 10000, moving_time: 2500, average_speed: 4, workout_type: 1 })];
  const tl = vdotTimeline(acts, new Map(), 12, now);
  assert.ok(tl.length >= 3);
  assert.ok(tl.at(-1).y > tl[0].y);
  assert.ok(DAY > 0);
});
