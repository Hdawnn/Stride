// Santé et récupération : repère les signaux de surcharge (montée de charge trop rapide, monotonie, manque de repos…)
// et propose une charge pour la semaine suivante. Règles issues de la littérature courante (ratio aigu/chronique,
// monotonie de Foster, pics de séance longue) : indicatif, pas un avis médical.
import { fitnessSeries, isHard } from './analytics.js';
import { addDays, dayKey, startOfDay } from './util.js';

const DAY = 864e5;

export const RISK_LEVELS = [
  { max: 1, name: 'Low', tone: 'good' },
  { max: 3, name: 'Moderate', tone: 'warn' },
  { max: Infinity, name: 'High', tone: 'bad' },
];

const sumLoad = (acts) => acts.reduce((s, a) => s + (a.load || 0), 0);

export function healthReport(acts, { hrMax = 190, now = Date.now() } = {}) {
  const end = new Date(now);
  const today = startOfDay(end);
  const inRange = (from, to) => acts.filter((a) => a.ts >= from && a.ts < to);
  const t0 = today.getTime() + DAY; // fin de journée courante
  const last7 = inRange(t0 - 7 * DAY, t0);
  const prev28 = inRange(t0 - 35 * DAY, t0 - 7 * DAY);
  const L7 = sumLoad(last7);
  const base = sumLoad(prev28) / 4; // charge hebdomadaire moyenne des 4 semaines précédentes
  const ramp = base > 0 ? L7 / base : null;

  const series = fitnessSeries(acts, end);
  const lastPt = series[series.length - 1];
  const acwr = lastPt && lastPt.ctl > 5 ? lastPt.atl / lastPt.ctl : null;

  // charge quotidienne des 14 derniers jours
  const byDay = new Map();
  for (const a of inRange(t0 - 14 * DAY, t0)) byDay.set(dayKey(a.ts), (byDay.get(dayKey(a.ts)) || 0) + (a.load || 0));
  const days14 = Array.from({ length: 14 }, (_, i) => byDay.get(dayKey(addDays(today, -13 + i))) || 0);
  const days7 = days14.slice(7);
  const mean = days7.reduce((s, v) => s + v, 0) / 7;
  const sd = Math.sqrt(days7.reduce((s, v) => s + (v - mean) ** 2, 0) / 7);
  const monotony = mean > 0 ? (sd > 0 ? mean / sd : 5) : null;
  const strain = monotony != null ? L7 * monotony : null;
  const restDays14 = days14.filter((v) => v === 0).length;
  let streak = 0;
  for (let i = 13; i >= 0 && days14[i] > 0; i--) streak++;
  const hard7 = last7.filter((a) => isHard(a, hrMax)).length;
  const longest = (list) => list.reduce((m, a) => Math.max(m, a.moving), 0);
  const spike = longest(prev28) > 0 ? longest(last7) / longest(prev28) : null;
  const runKm = (list) => list.filter((a) => a.sport === 'run').reduce((s, a) => s + a.dist, 0) / 1000;
  const runBase = runKm(prev28) / 4;
  const runRamp = runBase >= 5 ? runKm(last7) / runBase : null;
  const f = (v, d = 2) => v.toFixed(d);

  const flags = [];
  const add = (points, tone, title, text) => flags.push({ points, tone, title, text });
  if (acwr != null && acwr > 1.5) add(3, 'bad', 'Acute load far above your usual load', `Acute/chronic ratio of ${f(acwr)} (guide: 0.8 to 1.3). Such a sharp rise increases injury risk: ease off for the next 3 to 5 days.`);
  else if (acwr != null && acwr > 1.3) add(1, 'warn', 'High acute/chronic ratio', `${f(acwr)}: you are above the controlled progress zone (0.8 to 1.3). Keep sessions easy to absorb the load.`);
  if (ramp != null && L7 > 100) {
    if (ramp > 1.5) add(2, 'bad', 'Week much heavier than usual', `Your load over the last 7 days is ${f(ramp, 1)} times your average of the previous 4 weeks. Aim for no more than +10 to 20 % from one week to the next.`);
    else if (ramp > 1.3) add(1, 'warn', 'Fast load increase', `Load of the last 7 days: ×${f(ramp, 1)} compared with your recent average. Above ×1.3, risk rises.`);
  }
  if (runRamp != null && runRamp > 1.3) add(1, 'warn', 'Running mileage rising sharply', `${f(runKm(last7), 0)} km in 7 days against ${f(runBase, 0)} km on average: ×${f(runRamp, 1)}. Avoid going beyond +10 to 15 % per week.`);
  if (spike != null && spike > 1.3 && longest(last7) > 5400) add(1, 'warn', 'Outing much longer than your recent ones', `Your longest recent outing is ${f(spike, 1)} times the longest of the previous 4 weeks: a 10 % increase per week is safer.`);
  if (monotony != null && monotony > 2 && L7 > 150) add(1, 'warn', 'Training too uniform', `Monotony of ${f(monotony, 1)} (guide: under 2): your days are too alike. Alternate hard days, easy days and real rest days.`);
  if (streak >= 7) add(2, 'bad', `${streak} active days in a row`, 'At least one full rest day per week lets tendons and nervous recovery keep up.');
  else if (restDays14 < 2 && L7 > 0) add(1, 'warn', 'Few rest days', `Only ${restDays14} day${restDays14 > 1 ? 's' : ''} without activity in the last 14 days: plan at least one rest day per week.`);
  if (hard7 >= 3) add(1, 'warn', `${hard7} hard sessions in 7 days`, 'Space hard sessions at least 48 h apart and keep the rest as easy endurance.');
  if (acwr != null && acwr < 0.8 && base > 100) add(0, 'ok', 'Load falling', `Acute/chronic ratio of ${f(acwr)}: you are losing a little fitness. A gradual build (+10 % per week) is possible if you feel good.`);

  const score = flags.reduce((s, x) => s + x.points, 0);
  const level = RISK_LEVELS.find((l) => score <= l.max);

  // Charge conseillée pour la semaine suivante (points de charge) et durée équivalente.
  const sumH = prev28.concat(last7).reduce((s, a) => s + a.moving, 0) / 3600;
  const perHour = sumH > 0 ? (sumLoad(prev28) + L7) / sumH : 0;
  let lo, hi;
  const ref = Math.max(base, 1);
  if (level.name === 'High') [lo, hi] = [0.6 * L7, 0.8 * L7];
  else if (level.name === 'Moderate') [lo, hi] = [0.85 * ref, Math.max(0.85 * ref, Math.min(1.05 * L7, 1.05 * ref))];
  else [lo, hi] = [0.95 * ref, Math.min(1.1 * Math.max(L7, ref), 1.15 * ref)];
  if (hi < lo) hi = lo;
  const next = base > 0 || L7 > 0 ? { lo: Math.round(lo), hi: Math.round(hi), hoursLo: perHour ? lo / perHour : null, hoursHi: perHour ? hi / perHour : null } : null;

  // courbes : ratio aigu/chronique quotidien sur 16 semaines et charge des 8 dernières semaines
  const acwrSeries = series.slice(-112).filter((p) => p.ctl > 5).map((p) => ({ x: p.t, y: p.atl / p.ctl }));
  return { level, score, flags, next, acwrSeries, metrics: { L7, base, ramp, acwr, monotony, strain, restDays14, streak, hard7, spike, runRamp, count7: last7.length } };
}
