import assert from 'node:assert/strict';
import test from 'node:test';
import { SETTINGS, act, daysAgo, withLoad } from './helpers.mjs';
import {
  between, decoupling, fitnessSeries, formAdvice, gapFactor, gapSpeed, goalProgress, haversine, isHard, loadOf, normalize,
  recentPRs, records, similarRoutes, streaks, timeInZones, totals, weekBuckets, zoneBounds,
} from '../../js/analytics.js';
import { addDays, startOfWeek } from '../../js/util.js';

test('normalize : sport, course, cadence, départ, dates locales', () => {
  const a = normalize({ id: 1, sport_type: 'TrailRun', start_date_local: '2026-05-01T07:12:00Z', distance: 8000, moving_time: 2400, average_cadence: 86, workout_type: 1, start_latlng: [45.7, 4.8], map: { summary_polyline: 'abc' } });
  assert.equal(a.sport, 'run');
  assert.equal(a.race, true);
  assert.equal(a.cadence, 172);
  assert.deepEqual([a.lat, a.lng], [45.7, 4.8]);
  assert.equal(new Date(a.ts).getHours(), 7);
  const ride = normalize({ id: 2, sport_type: 'Ride', start_date_local: '2026-05-01T07:12:00Z', workout_type: 11, average_cadence: 80, start_latlng: [] });
  assert.equal(ride.race, true);
  assert.equal(ride.cadence, 80);
  assert.equal(ride.lat, null);
  assert.equal(normalize({ id: 3, type: 'Yoga', start_date_local: '2026-05-01T07:12:00Z' }).sport, 'other');
});

test('charge : FC, puissance, durée', () => {
  const hr = act({ moving_time: 3600, average_heartrate: 160 });
  const easy = act({ moving_time: 3600, average_heartrate: 120 });
  assert.ok(loadOf(hr, SETTINGS) > loadOf(easy, SETTINGS) * 1.5);
  assert.ok(loadOf(hr, SETTINGS) > 60 && loadOf(hr, SETTINGS) < 140);
  const ride = act({ sport_type: 'Ride', moving_time: 3600, weighted_average_watts: 200, average_heartrate: 0 });
  assert.ok(Math.abs(loadOf(ride, { ...SETTINGS, ftp: 200 }) - 100) < 0.01);
  const noHr = act({ average_heartrate: 0, moving_time: 3600, total_elevation_gain: 0 });
  assert.equal(Math.round(loadOf(noHr, SETTINGS)), 65);
  assert.equal(loadOf(act({ moving_time: 0 }), SETTINGS), 0);
});

test('fitness/fatigue : une charge constante converge, une pause fait baisser la fatigue plus vite', () => {
  const now = new Date();
  const acts = withLoad(Array.from({ length: 300 }, (_, i) => act({ start_date_local: daysAgo(299 - i), moving_time: 3600, average_heartrate: 150 })));
  const target = acts[0].load;
  const s = fitnessSeries(acts, now);
  const last = s.at(-1);
  assert.ok(Math.abs(last.ctl - target) < target * 0.03, `ctl ${last.ctl} vs ${target}`);
  assert.ok(Math.abs(last.atl - target) < target * 0.01);
  const rest = fitnessSeries(acts, addDays(now, 5));
  const r = rest.at(-1);
  assert.ok(r.atl < last.atl * 0.6);
  assert.ok(r.ctl > last.ctl * 0.8);
  assert.ok(r.tsb > 5);
  assert.deepEqual(fitnessSeries([], now), []);
});

test('conseil de forme', () => {
  assert.equal(formAdvice(-40, 1, 0).tone, 'bad');
  assert.equal(formAdvice(0, 1, 0).title, 'Équilibre');
  assert.equal(formAdvice(30, 1, 0).tone, 'warn');
  assert.equal(formAdvice(0, 1.7, 5).flags.length, 2);
});

test('séries : jours et semaines consécutifs', () => {
  const now = new Date();
  const acts = [0, 1, 2, 4, 5].map((n) => act({ start_date_local: daysAgo(n) }));
  const s = streaks(acts, now);
  assert.equal(s.day, 3);
  assert.equal(s.bestDay, 3);
  assert.ok(s.week >= 1);
});

test('agrégats par semaine (lundi → dimanche)', () => {
  const now = new Date();
  const mon = startOfWeek(now);
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T09:00:00Z`;
  const inWeek = act({ start_date_local: iso(mon), distance: 5000 });
  // Le jeudi de la semaine précédente, quel que soit le jour où le test tourne (« il y a 8 jours » sortait de la fenêtre le lundi).
  const before = act({ start_date_local: iso(addDays(mon, -4)), distance: 7000 });
  const w = weekBuckets(withLoad([inWeek, before]), 2, now);
  assert.equal(w.length, 2);
  assert.equal(w[1].dist, 5000);
  assert.equal(w[0].dist, 7000);
  assert.equal(totals([inWeek, before]).count, 2);
  assert.equal(between([inWeek, before], mon, addDays(mon, 7)).length, 1);
});

test('records', () => {
  const a = act({ distance: 21000, moving_time: 6000, average_speed: 3.5, total_elevation_gain: 100 });
  const b = act({ distance: 5000, moving_time: 1300, average_speed: 5000 / 1300, total_elevation_gain: 400 });
  const r = records([a, b], 'run');
  assert.equal(r.longest, a);
  assert.equal(r.climb, b);
  assert.equal(r.fastest, b);
  assert.equal(r.windows.find((w) => w.label === '5 km').activity, b);
  assert.equal(r.windows.find((w) => w.label === 'Marathon').activity, null);
});

test('zones de FC et temps passé par zone', () => {
  const b = zoneBounds(null, 200);
  assert.equal(b.length, 5);
  assert.equal(b[1].min, 120);
  assert.equal(b[4].max, Infinity);
  const z = zoneBounds([{ min: 0, max: 130 }, { min: 130, max: 150 }, { min: 150, max: 165 }, { min: 165, max: 180 }, { min: 180, max: -1 }], 190);
  const hr = [100, 120, 140, 140, 170, 185];
  const time = [0, 10, 20, 30, 40, 50];
  const t = timeInZones(hr, time, z);
  assert.deepEqual(t, [10, 20, 0, 10, 10]);
});

test('dérive cardiaque', () => {
  const n = 400;
  const time = Array.from({ length: n }, (_, i) => i * 10);
  const flat = decoupling({ time, velocity_smooth: time.map(() => 3), heartrate: time.map(() => 150) });
  assert.ok(Math.abs(flat.pct) < 0.01);
  const drift = decoupling({ time, velocity_smooth: time.map(() => 3), heartrate: time.map((t) => 140 + (t / time[n - 1]) * 20) });
  assert.ok(drift.pct > 4 && drift.pct < 12, String(drift.pct));
  assert.equal(decoupling({ time: [0, 1], velocity_smooth: [1, 1], heartrate: [100, 100] }), null);
});

test('allure ajustée au dénivelé (Minetti)', () => {
  assert.ok(Math.abs(gapFactor(0) - 1) < 1e-9);
  assert.ok(gapFactor(0.1) > 1.5 && gapFactor(0.1) < 1.8);
  assert.ok(gapFactor(-0.1) < 0.7);
  const n = 200;
  const time = Array.from({ length: n }, (_, i) => i * 5);
  const distance = time.map((t) => t * 3);
  const flat = gapSpeed({ time, distance, grade_smooth: time.map(() => 0) });
  assert.ok(Math.abs(flat - 3) < 0.01);
  const up = gapSpeed({ time, distance, grade_smooth: time.map(() => 5) });
  assert.ok(up > 3.5);
  assert.equal(gapSpeed({}), null);
});

test('parcours similaires', () => {
  const base = { start_latlng: [45.764, 4.8357], distance: 10000 };
  const a = act(base);
  const near = act({ ...base, distance: 10800, start_latlng: [45.7645, 4.8358] });
  const far = act({ ...base, start_latlng: [45.9, 4.8357] });
  const other = act({ ...base, distance: 15000 });
  const ride = act({ ...base, sport_type: 'Ride' });
  assert.deepEqual(similarRoutes(a, [a, near, far, other, ride]).map((x) => x.id), [near.id]);
  assert.ok(Math.abs(haversine(0, 0, 0, 1) - 111195) < 200);
});

test('séance intense', () => {
  assert.equal(isHard(act({ workout_type: 3 }), 190), true);
  assert.equal(isHard(act({ average_heartrate: 170, moving_time: 2400 }), 190), true);
  assert.equal(isHard(act({ average_heartrate: 130, moving_time: 2400 }), 190), false);
});

test('records récents (PR Strava)', () => {
  const a = act({ start_date_local: daysAgo(10) });
  const old = act({ start_date_local: daysAgo(200) });
  const details = new Map([
    [a.id, { id: a.id, best_efforts: [{ name: '5k', distance: 5000, elapsed_time: 1200, pr_rank: 1 }, { name: '1k', distance: 1000, elapsed_time: 230, pr_rank: 2 }] }],
    [old.id, { id: old.id, best_efforts: [{ name: '5k', distance: 5000, elapsed_time: 1300, pr_rank: 1 }] }],
  ]);
  const r = recentPRs([a, old], details, 90);
  assert.equal(r.length, 1);
  assert.equal(r[0].name, '5k');
});

test('progression vers un objectif', () => {
  const now = new Date(2026, 5, 1);
  const p = goalProgress(500000, 1200000, new Date(2026, 0, 1), new Date(2027, 0, 1), now);
  assert.ok(p.pct > 0.41 && p.pct < 0.42);
  assert.ok(p.projected > 1.1e6 && p.projected < 1.25e6);
  assert.ok(p.daysLeft > 200);
});

test('forme : activités uniquement dans le futur → pas de plantage', () => {
  const future = withLoad([act({ start_date_local: daysAgo(-10) })]);
  assert.deepEqual(fitnessSeries(future), []);
});

test('objectif : la projection est stabilisée en début de période', () => {
  const start = new Date(2026, 5, 1), end = new Date(2026, 6, 1);
  // une sortie de 10 km au bout d'une demi-journée ne doit pas projeter 600 km sur le mois
  const p = goalProgress(10000, 100000, start, end, new Date(2026, 5, 1, 12));
  assert.ok(p.projected < 60000, `projection ${p.projected}`);
  // en fin de mois la projection reste le rythme réel
  const late = goalProgress(80000, 100000, start, end, new Date(2026, 5, 24));
  assert.ok(late.projected > 100000 && late.projected < 110000);
});

test('records : une vitesse aberrante (erreur GPS) n’est pas retenue', () => {
  const glitch = act({ distance: 1000000, moving_time: 100, average_speed: 10000 });
  const real = act({ distance: 10000, moving_time: 2700, average_speed: 10000 / 2700 });
  const r = records(withLoad([glitch, real]), 'run');
  assert.equal(r.fastest.id, real.id);
});

test('records « tous sports » : la meilleure allure compare des courses, pas du vélo', () => {
  const ride = act({ sport_type: 'Ride', distance: 40000, moving_time: 4000, average_speed: 10 });
  const run = act({ distance: 10000, moving_time: 2800, average_speed: 10000 / 2800 });
  assert.equal(records(withLoad([ride, run]), 'all').fastest.id, run.id);
  assert.equal(records(withLoad([ride]), 'all').fastest.id, ride.id);
});
