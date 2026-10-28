// Santé et récupération : repère les signaux de surcharge (montée de charge trop rapide, monotonie, manque de repos…)
// et propose une charge pour la semaine suivante. Règles issues de la littérature courante (ratio aigu/chronique,
// monotonie de Foster, pics de séance longue) : indicatif, pas un avis médical.
import { fitnessSeries, isHard } from './analytics.js';
import { addDays, dayKey, startOfDay } from './util.js';

const DAY = 864e5;

export const RISK_LEVELS = [
  { max: 1, name: 'Faible', tone: 'good' },
  { max: 3, name: 'Modéré', tone: 'warn' },
  { max: Infinity, name: 'Élevé', tone: 'bad' },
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
  const f = (v, d = 2) => v.toFixed(d).replace('.', ',');

  const flags = [];
  const add = (points, tone, title, text) => flags.push({ points, tone, title, text });
  if (acwr != null && acwr > 1.5) add(3, 'bad', 'Charge aiguë très supérieure à ta charge habituelle', `Ratio aigu/chronique de ${f(acwr)} (repère : 0,8 à 1,3). Une hausse aussi brutale augmente le risque de blessure : allège les 3 à 5 prochains jours.`);
  else if (acwr != null && acwr > 1.3) add(1, 'warn', 'Ratio aigu/chronique élevé', `${f(acwr)} : tu es au-dessus de la zone de progression maîtrisée (0,8 à 1,3). Garde des séances faciles pour absorber la charge.`);
  if (ramp != null && L7 > 100) {
    if (ramp > 1.5) add(2, 'bad', 'Semaine nettement plus chargée que d’habitude', `Ta charge des 7 derniers jours est ${f(ramp, 1)} fois ta moyenne des 4 semaines précédentes. Vise au plus +10 à 20 % d’une semaine à l’autre.`);
    else if (ramp > 1.3) add(1, 'warn', 'Montée de charge rapide', `Charge des 7 derniers jours : ×${f(ramp, 1)} par rapport à ta moyenne récente. Au-delà de ×1,3, le risque augmente.`);
  }
  if (runRamp != null && runRamp > 1.3) add(1, 'warn', 'Kilométrage de course en forte hausse', `${f(runKm(last7), 0)} km sur 7 jours contre ${f(runBase, 0)} km en moyenne : ×${f(runRamp, 1)}. Évite de dépasser +10 à 15 % par semaine.`);
  if (spike != null && spike > 1.3 && longest(last7) > 5400) add(1, 'warn', 'Sortie nettement plus longue que tes dernières', `Ta plus longue sortie récente dure ${f(spike, 1)} fois la plus longue des 4 semaines précédentes : une progression de 10 % par semaine est plus sûre.`);
  if (monotony != null && monotony > 2 && L7 > 150) add(1, 'warn', 'Entraînement trop uniforme', `Monotonie de ${f(monotony, 1)} (repère : sous 2) : tes journées se ressemblent trop. Alterne jours durs, jours faciles et vrais jours de repos.`);
  if (streak >= 7) add(2, 'bad', `${streak} jours d’activité d’affilée`, 'Un jour de repos complet par semaine au minimum permet aux tendons et à la récupération nerveuse de suivre.');
  else if (restDays14 < 2 && L7 > 0) add(1, 'warn', 'Peu de jours de repos', `Seulement ${restDays14} jour${restDays14 > 1 ? 's' : ''} sans activité sur les 14 derniers jours : planifie au moins un jour de repos par semaine.`);
  if (hard7 >= 3) add(1, 'warn', `${hard7} séances intenses en 7 jours`, 'Espace les séances dures d’au moins 48 h et garde le reste en endurance facile.');
  if (acwr != null && acwr < 0.8 && base > 100) add(0, 'ok', 'Charge en baisse', `Ratio aigu/chronique de ${f(acwr)} : tu perds un peu de forme. Une remontée progressive (+10 % par semaine) est possible si tu te sens bien.`);

  const score = flags.reduce((s, x) => s + x.points, 0);
  const level = RISK_LEVELS.find((l) => score <= l.max);

  // Charge conseillée pour la semaine suivante (points de charge) et durée équivalente.
  const sumH = prev28.concat(last7).reduce((s, a) => s + a.moving, 0) / 3600;
  const perHour = sumH > 0 ? (sumLoad(prev28) + L7) / sumH : 0;
  let lo, hi;
  const ref = Math.max(base, 1);
  if (level.name === 'Élevé') [lo, hi] = [0.6 * L7, 0.8 * L7];
  else if (level.name === 'Modéré') [lo, hi] = [0.85 * ref, Math.max(0.85 * ref, Math.min(1.05 * L7, 1.05 * ref))];
  else [lo, hi] = [0.95 * ref, Math.min(1.1 * Math.max(L7, ref), 1.15 * ref)];
  if (hi < lo) hi = lo;
  const next = base > 0 || L7 > 0 ? { lo: Math.round(lo), hi: Math.round(hi), hoursLo: perHour ? lo / perHour : null, hoursHi: perHour ? hi / perHour : null } : null;

  // courbes : ratio aigu/chronique quotidien sur 16 semaines et charge des 8 dernières semaines
  const acwrSeries = series.slice(-112).filter((p) => p.ctl > 5).map((p) => ({ x: p.t, y: p.atl / p.ctl }));
  return { level, score, flags, next, acwrSeries, metrics: { L7, base, ramp, acwr, monotony, strain, restDays14, streak, hard7, spike, runRamp, count7: last7.length } };
}
