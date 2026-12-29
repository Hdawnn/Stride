import assert from 'node:assert/strict';
import test from 'node:test';
import { act, daysAgo, withLoad } from './helpers.mjs';
import { fitnessSeries } from '../../js/analytics.js';
import { feelByForm, feelLabel } from '../../js/journal.js';
import { analyseLevel, levelHistory } from '../../js/level.js';
import { dayKey } from '../../js/util.js';

test('ressenti selon la fraîcheur : regroupement par tranche de TSB', () => {
  const acts = withLoad(Array.from({ length: 60 }, (_, i) => act({ start_date_local: daysAgo(i + 1), distance: 8000 + (i % 5) * 3000, moving_time: 2800 + (i % 5) * 900, average_speed: 3 })));
  const series = fitnessSeries(acts);
  const journal = {};
  acts.slice(0, 20).forEach((a, i) => (journal[a.id] = { feel: (i % 5) + 1 }));
  journal[acts[25].id] = { note: 'sans ressenti' };
  const res = feelByForm(journal, acts, series);
  assert.equal(res.total, 20);
  assert.equal(res.buckets.reduce((s, b) => s + b.n, 0), 20);
  for (const b of res.buckets) assert.ok(b.n === 0 ? b.avg === null : b.avg >= 1 && b.avg <= 5);
  // chaque sortie est classée d'après le TSB du jour de la sortie
  const tsb = new Map(series.map((p) => [dayKey(p.t), p.tsb]));
  assert.ok(acts.slice(0, 20).every((a) => tsb.has(dayKey(a.ts))));
  assert.equal(feelLabel(4), 'Good');
  assert.equal(feelLabel(9), '');
});

test('historique du niveau : mensuel, sans activités futures, cohérent avec l’analyse du jour', () => {
  const acts = withLoad(Array.from({ length: 120 }, (_, i) => act({ start_date_local: daysAgo(i * 3 + 1), distance: 10000, moving_time: 3300, average_speed: 3.03 })));
  const answers = { age: 35, sex: 'm', weight: 70, years: 3, sessions: 4, injury: 'none', goal: 'progress' };
  const ctx = { hrMax: 190, vdotAt: () => ({ v: 48, source: 'race' }) };
  const hist = levelHistory(acts, answers, ctx, 12);
  assert.ok(hist.length >= 6 && hist.length <= 13);
  assert.ok(hist.every((p, i) => i === 0 || p.ts > hist[i - 1].ts));
  assert.ok(hist.every((p) => p.overall >= 0 && p.overall <= 100 && Number.isFinite(p.run)));
  const now = analyseLevel(acts, answers, { ...ctx, vdot: { v: 48, source: 'race' } });
  assert.ok(Math.abs(hist[hist.length - 1].overall - now.overall) <= 1);
  assert.deepEqual(levelHistory([], answers, ctx, 12), []);
});
