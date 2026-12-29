import assert from 'node:assert/strict';
import test from 'node:test';
import { act, daysAgo } from './helpers.mjs';
import { estimatedCadence, stepsOf, totalSteps } from '../../js/steps.js';

test('pas mesurés : cadence enregistrée × temps (course comptée par pas, pas par jambe)', () => {
  const a = act({ average_cadence: 85, moving_time: 3000 }); // 170 pas/min pendant 50 min
  const s = stepsOf(a);
  assert.equal(s.steps, 8500);
  assert.equal(s.measured, true);
  assert.equal(s.cadence, 170);
});

test('pas estimés d’après la vitesse quand la cadence manque', () => {
  const slow = stepsOf(act({ distance: 6000, moving_time: 3000, average_speed: 2 })); // 20 min de plus lent
  const fast = stepsOf(act({ distance: 15000, moving_time: 3000, average_speed: 5 }));
  assert.equal(slow.measured, false);
  assert.ok(slow.cadence < fast.cadence);
  assert.ok(slow.cadence >= 150 && fast.cadence <= 190);
  assert.equal(estimatedCadence('walk', 1.4), 90 + 18 * 1.4);
});

test('marche : cadence par jambe doublée, randonnée comptée', () => {
  const w = stepsOf(act({ sport_type: 'Walk', distance: 5000, moving_time: 3600, average_speed: 1.4, average_cadence: 55 }));
  assert.equal(w.steps, 6600);
  assert.equal(w.measured, true);
  assert.ok(stepsOf(act({ sport_type: 'Hike', distance: 12000, moving_time: 14400, average_speed: 0.83 })).steps > 10000);
});

test('autres sports et activités vides : pas de pas', () => {
  assert.equal(stepsOf(act({ sport_type: 'Ride', distance: 40000, moving_time: 5000 })), null);
  assert.equal(stepsOf(act({ sport_type: 'Swim', distance: 1500, moving_time: 2400 })), null);
  assert.equal(stepsOf(act({ moving_time: 0 })), null);
});

test('total : somme et part mesurée', () => {
  const list = [act({ average_cadence: 85, moving_time: 3000 }), act({ distance: 6000, moving_time: 3000, average_speed: 2 }), act({ sport_type: 'Ride' })];
  const t = totalSteps(list);
  assert.equal(t.count, 2);
  assert.equal(t.measured, 8500);
  assert.ok(t.steps > 8500);
  assert.deepEqual(totalSteps([]), { steps: 0, measured: 0, count: 0 });
  assert.ok(daysAgo(1));
});
