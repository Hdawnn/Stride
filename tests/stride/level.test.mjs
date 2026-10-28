import assert from 'node:assert/strict';
import test from 'node:test';
import { act, daysAgo, withLoad } from './helpers.mjs';
import { SCALES, analyseLevel, ageFactor, gradeOf, interp, invert, levelName, monthlyRate, monthsTo, nextLevel, projectScore } from '../../js/level.js';

const ANSWERS = { age: 30, sex: 'm', weight: 70, years: 3, sessions: 4, focus: '', injury: 'none', goal: 'progress' };
const runs = (n, per = 10000, every = 2) => Array.from({ length: n }, (_, i) => act({ start_date_local: daysAgo(i * every + 1), distance: per, moving_time: per / 3, average_speed: 3, average_heartrate: 140 }));

test('interpolation par morceaux et son inverse', () => {
  assert.equal(interp(SCALES.runPerf, 45), 50);
  assert.equal(interp(SCALES.runPerf, 10), 0);
  assert.equal(interp(SCALES.runPerf, 99), 100);
  assert.ok(Math.abs(invert(SCALES.runPerf, interp(SCALES.runPerf, 51.3)) - 51.3) < 1e-9);
});

test('niveaux nommés et palier suivant', () => {
  assert.equal(levelName(0), 'Débutant');
  assert.equal(levelName(19.9), 'Débutant');
  assert.equal(levelName(55), 'Intermédiaire');
  assert.equal(levelName(100), 'Expert');
  assert.deepEqual(nextLevel(55), { name: 'Avancé', at: 60 });
  assert.equal(nextLevel(85), null);
});

test('correction âge et sexe', () => {
  assert.equal(ageFactor(30), 1);
  assert.ok(ageFactor(55) < 0.9 && ageFactor(55) > 0.8);
  assert.ok(ageFactor(95) >= 0.6);
  assert.ok(Math.abs(gradeOf({ age: 30, sex: 'f' }) - 0.9) < 1e-9);
  assert.equal(gradeOf({ age: 30, sex: 'x' }), 1);
});

test('projection : monotone, bornée à 100, ralentie par une blessure', () => {
  const rate = monthlyRate(ANSWERS, 80);
  assert.ok(rate > 0 && rate < 0.05);
  let prev = 40;
  for (let m = 1; m <= 24; m++) {
    const v = projectScore(40, rate, m);
    assert.ok(v > prev && v < 100);
    prev = v;
  }
  assert.ok(monthlyRate({ ...ANSWERS, injury: 'yes' }, 80) < rate * 0.4);
  assert.ok(monthlyRate({ ...ANSWERS, goal: 'health' }, 80) < rate);
  assert.equal(monthsTo(50, rate, 40), 0);
  assert.equal(monthsTo(50, 0, 60), Infinity);
  const t = monthsTo(50, rate, 60);
  assert.ok(Math.abs(projectScore(50, rate, t) - 60) < 1e-6);
});

test('niveau : coureur régulier, disciplines sans données exclues', () => {
  const acts = withLoad(runs(40));
  const res = analyseLevel(acts, ANSWERS, { vdot: { v: 50, source: 'race' }, ftp: 0, hrMax: 190 });
  const run = res.disciplines.find((d) => d.sport === 'run');
  assert.equal(run.status, 'ok');
  assert.ok(run.score > 50 && run.score < 80, `score ${run.score}`);
  assert.ok(run.parts.regularity >= 90);
  assert.equal(res.disciplines.find((d) => d.sport === 'ride').status, 'insufficient');
  assert.equal(res.overall, run.score);
  assert.ok(run.projection.m12 > run.projection.m6 && run.projection.m6 > run.projection.m3 && run.projection.m3 >= run.score);
  assert.ok(run.advice.length >= 1 && run.advice.length <= 4);
});

test('niveau : l’âge relève l’indice à performance égale, le volume et la régularité comptent', () => {
  const acts = withLoad(runs(40));
  const ctx = { vdot: { v: 45, source: 'race' } };
  const young = analyseLevel(acts, ANSWERS, ctx).disciplines[0];
  const older = analyseLevel(acts, { ...ANSWERS, age: 60, sex: 'f' }, ctx).disciplines[0];
  assert.ok(older.parts.perf > young.parts.perf);
  const rare = analyseLevel(withLoad(runs(5, 10000, 20)), ANSWERS, ctx).disciplines[0];
  assert.ok(rare.parts.regularity < young.parts.regularity);
});

test('niveau : sans performance mesurable, indice fondé sur volume et régularité', () => {
  const res = analyseLevel(withLoad(runs(30)), ANSWERS, { vdot: null });
  const run = res.disciplines[0];
  assert.equal(run.parts.perf, null);
  assert.equal(run.confidence, 'faible');
  assert.ok(Number.isFinite(run.score));
});

test('niveau : vélo avec FTP, natation et marche', () => {
  const rides = Array.from({ length: 20 }, (_, i) => act({ sport_type: 'Ride', start_date_local: daysAgo(i * 3 + 1), distance: 50000, moving_time: 6000, average_speed: 8.3 }));
  const swims = Array.from({ length: 12 }, (_, i) => act({ sport_type: 'Swim', start_date_local: daysAgo(i * 5 + 1), distance: 1500, moving_time: 2400, average_speed: 0.62 }));
  const hikes = Array.from({ length: 6 }, (_, i) => act({ sport_type: 'Hike', start_date_local: daysAgo(i * 12 + 1), distance: 14000, moving_time: 18000, average_speed: 0.8 }));
  const res = analyseLevel(withLoad([...rides, ...swims, ...hikes]), ANSWERS, { ftp: 250 });
  const by = Object.fromEntries(res.disciplines.map((d) => [d.sport, d]));
  assert.equal(by.ride.status, 'ok');
  assert.match(by.ride.facts[0], /3,57 W\/kg/);
  assert.equal(by.swim.status, 'ok');
  assert.equal(by.walk.status, 'ok');
  assert.equal(by.run.status, 'insufficient');
  // sans FTP, conseil pour le renseigner
  const noFtp = analyseLevel(withLoad(rides), ANSWERS, {}).disciplines.find((d) => d.sport === 'ride');
  assert.ok(noFtp.advice.some((a) => /FTP/.test(a.title)));
});

test('conseils : une blessure passe en premier', () => {
  const res = analyseLevel(withLoad(runs(30)), { ...ANSWERS, injury: 'yes' }, { vdot: { v: 45, source: 'race' } });
  assert.equal(res.disciplines[0].advice[0].tone, 'warn');
  assert.match(res.disciplines[0].advice[0].title, /guérison/);
});

test('niveau : aucune discipline exploitable', () => {
  const res = analyseLevel([], ANSWERS, {});
  assert.equal(res.overall, null);
  assert.ok(res.disciplines.every((d) => d.status === 'insufficient'));
});

test('niveau : une activité aberrante (erreur GPS) est ignorée', () => {
  const clean = analyseLevel(withLoad(runs(30)), ANSWERS, { vdot: { v: 45, source: 'race' } }).disciplines[0];
  const glitch = act({ distance: 1000000, moving_time: 100, average_speed: 10000, start_date_local: daysAgo(3) });
  const noisy = analyseLevel(withLoad([...runs(30), glitch]), ANSWERS, { vdot: { v: 45, source: 'race' } }).disciplines[0];
  assert.equal(noisy.score, clean.score);
});
