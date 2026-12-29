import assert from 'node:assert/strict';
import test from 'node:test';
import { act, daysAgo, withLoad } from './helpers.mjs';
import { nextSession } from '../../js/coach.js';
import { RACE_TYPES, assessGoal, buildPlan } from '../../js/plan.js';
import { parseTime } from '../../js/views/race.js';
import { addDays, dayKey } from '../../js/util.js';

const runs = (n, per = 10000) => Array.from({ length: n }, (_, i) => act({ start_date_local: daysAgo(i * 2 + 1), distance: per, moving_time: per / 3, average_speed: 3, average_heartrate: 140 }));

test('parseTime', () => {
  assert.equal(parseTime('1:38:00'), 5880);
  assert.equal(parseTime('38:20'), 2300);
  assert.equal(parseTime('45'), 2700);
  assert.equal(parseTime('abc'), null);
  assert.equal(parseTime(''), null);
});

test('plan : course passée', () => {
  assert.equal(buildPlan({ race: { date: dayKey(addDays(new Date(), -3)), distance: 10000 }, acts: [], vdot: null }).past, true);
});

test('plan semi-marathon : durée, progression prudente, affûtage', () => {
  const acts = withLoad(runs(14, 10000));
  const race = { date: dayKey(addDays(new Date(), 77)), distance: 21097.5, target: 6000 };
  const plan = buildPlan({ race, acts, vdot: { v: 50 } });
  const km = plan.weeks.map((w) => w.km);
  assert.ok(plan.weeks.length >= 11 && plan.weeks.length <= 12);
  assert.equal(plan.weeks.at(-1).race, true);
  assert.equal(plan.taperWeeks, 2);
  const build = plan.weeks.filter((w) => !w.recovery && w.phase !== 'Affûtage' && !w.race);
  for (let i = 1; i < build.length; i++) assert.ok(build[i].km <= Math.ceil(build[i - 1].km * 1.07 + 1), `${build[i - 1].km} -> ${build[i].km}`);
  assert.ok(Math.max(...km) <= RACE_TYPES.find((t) => t.k === 'half').peak);
  assert.ok(km.at(-1) < km.at(-3));
  for (const w of plan.weeks) assert.ok(w.long <= 26 && w.key.length > 5);
  assert.ok(plan.weeks.some((w) => w.recovery));
  assert.ok(plan.weeks.every((w, i) => i === 0 || w.start > plan.weeks[i - 1].start));
});

test('plan : course lointaine plafonnée à 24 semaines', () => {
  const plan = buildPlan({ race: { date: dayKey(addDays(new Date(), 400)), distance: 42195, target: 0 }, acts: withLoad(runs(8)), vdot: null });
  assert.equal(plan.weeks.length, 24);
  assert.ok(plan.waitWeeks > 20);
  assert.equal(plan.taperWeeks, 3);
});

test('objectif : verdict selon l’écart de niveau', () => {
  const v = { v: 50 };
  assert.equal(assessGoal({ distance: 10000, target: 2600 }, v, 8).verdict[0], 'good');
  assert.equal(assessGoal({ distance: 10000, target: 2300 }, v, 8).verdict[0], 'bad');
  assert.equal(assessGoal({ distance: 10000, target: 0 }, v, 8), null);
  assert.equal(assessGoal({ distance: 10000, target: 2600 }, null, 8).current, null);
});

test('séance conseillée', () => {
  const none = nextSession([], null);
  assert.equal(none, null);
  const rested = withLoad(runs(10, 8000).map((a, i) => ({ ...a, ts: a.ts - 2 * 864e5 * 0 })));
  const s = nextSession(rested, { v: 48 }, new Date());
  assert.ok(['Séance de qualité', 'Endurance', 'Endurance facile', 'Sortie longue', 'Reprise en endurance'].includes(s.title), s.title);
  assert.ok(s.why.length >= 2);
  const tired = withLoad(Array.from({ length: 12 }, (_, i) => act({ start_date_local: daysAgo(i % 6), moving_time: 5400, distance: 16000, average_speed: 3, average_heartrate: 168 })));
  const t = nextSession(tired, { v: 48 }, new Date());
  assert.ok(['Récupération', 'Endurance facile'].includes(t.title), t.title);
});

import { currentPlanWeek, distributeWeek } from '../../js/plan.js';

test('répartition de la semaine : sortie longue en fin de semaine, séance clé à distance, total cohérent', () => {
  const acts = withLoad(runs(16, 9000));
  const week = { km: 40, long: 14, recovery: false, race: false, phase: 'Base', key: 'x' };
  const d = distributeWeek(week, acts, 4);
  assert.equal(d.length, 4);
  const long = d.find((x) => x.kind === 'long');
  const key = d.find((x) => x.kind === 'key');
  assert.ok(long && key && Math.abs(long.day - key.day) >= 2);
  assert.equal(long.km, 14);
  const total = d.reduce((s, x) => s + x.km, 0);
  assert.ok(Math.abs(total - 40) <= 6, String(total));
  assert.equal(distributeWeek({ ...week, recovery: true }, acts, 4).some((x) => x.kind === 'key'), false);
  const rw = distributeWeek({ km: 20, long: 6, race: true, recovery: false }, acts, 4, addDays(new Date(), 3));
  assert.ok(rw.some((x) => x.kind === 'race'));
});

test('séance conseillée : suit la semaine du plan', () => {
  const now = new Date();
  const base = withLoad(Array.from({ length: 10 }, (_, i) => act({ start_date_local: daysAgo(10 + i * 2), distance: 8000, moving_time: 2800, average_speed: 8000 / 2800, average_heartrate: 140 })));
  const week = { km: 40, long: 14, recovery: false, race: false, phase: 'Développement', key: 'Seuil : 3 × 10 min à 4:00 /km' };
  const s = nextSession(base, { v: 50 }, now, week);
  assert.ok(['Séance clé du plan', 'Sortie longue du plan', 'Reprise en endurance'].includes(s.title), s.title);
  if (s.title === 'Séance clé du plan') assert.match(s.detail, /Seuil/);
  const rec = nextSession(base, { v: 50 }, now, { ...week, recovery: true });
  assert.ok(['Endurance facile', 'Reprise en endurance', 'Sortie longue'].includes(rec.title), rec.title);
  assert.equal(currentPlanWeek(null), null);
});

test('plan : un gros volume n’est pas réduit sous le niveau actuel', () => {
  const acts = withLoad(runs(24, 20000)); // ≈ 120 km par semaine
  const race = { date: dayKey(addDays(new Date(), 70)), distance: 5000, target: 1200 };
  const plan = buildPlan({ race, acts, vdot: null });
  const build = plan.weeks.filter((w) => !w.recovery && !w.race && w.phase !== 'Affûtage');
  assert.ok(build.every((w) => w.km >= plan.v0), 'une semaine de montée est sous le volume actuel');
});

test('conseil : aucune activité exploitable → pas de plantage', () => {
  assert.equal(nextSession([], null), null);
});
