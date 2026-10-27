// Plan d'entraînement jusqu'à une course : périodisation prudente (progression ≤ 7 %/semaine, semaine allégée
// toutes les 4 semaines, affûtage). Indicatif : à adapter à ton ressenti.
import * as F from './format.js';
import { timeForVdot, trainingPaces, vdotOf } from './running.js';
import { addDays, startOfDay, startOfWeek } from './util.js';

export const RACE_TYPES = [
  { k: '5k', label: '5 km', d: 5000, peak: 55, long: 14, taper: 1 },
  { k: '10k', label: '10 km', d: 10000, peak: 70, long: 20, taper: 1 },
  { k: 'half', label: 'Semi-marathon', d: 21097.5, peak: 90, long: 26, taper: 2 },
  { k: 'marathon', label: 'Marathon', d: 42195, peak: 110, long: 34, taper: 3 },
];

const nearest = (d) => RACE_TYPES.reduce((b, t) => (Math.abs(t.d - d) < Math.abs(b.d - d) ? t : b), RACE_TYPES[0]);
const TAPER = { 1: [0.55], 2: [0.75, 0.5], 3: [0.8, 0.6, 0.45] };
const MAX_WEEKS = 24;

function keySession(type, phase, i, p, racePace) {
  const pick = (a) => a[i % a.length];
  const sp = (x) => (x ? `${F.speed(x, 'run', false)} /${F.distUnit()}` : 'effort soutenu');
  const thr = p ? sp(p.threshold.fast) : 'effort soutenu';
  const itv = p ? sp(p.interval.fast) : 'effort dur';
  const mar = p ? sp(p.marathon.fast) : 'allure modérée';
  const rp = sp(racePace);
  const long = type.k === 'marathon' || type.k === 'half';
  if (phase === 'Base') return pick(long ? [`Fartlek : 10 × 1 min vif / 1 min facile`, `Tempo : 20 min à ${thr}`] : ['Fartlek : 8 × 1 min vif / 1 min facile', 'Côtes : 6 × 45 s en montée, descente en trottinant']);
  if (phase === 'Développement') return pick(type.k === 'marathon' ? [`Seuil : 4 × 8 min à ${thr} (récup 2 min)`, `Sortie longue progressive : terminer à ${mar}`] : type.k === 'half' ? [`Seuil : 3 × 10 min à ${thr} (récup 2 min)`, `Intervalles : 5 × 4 min à ${itv} (récup 2 min)`] : [`Seuil : 3 × 8 min à ${thr} (récup 2 min)`, `Intervalles : 5 × 3 min à ${itv} (récup 2 min)`]);
  if (phase === 'Spécifique') return pick(type.k === 'marathon' ? [`Sortie longue dont 14 km à ${rp}`, `3 × 5 km à ${rp} (récup 1 km facile)`] : type.k === 'half' ? [`Allure semi : 2 × 20 min à ${rp} (récup 3 min)`, `Sortie longue dont 8 km à ${rp}`] : type.k === '10k' ? [`Allure 10 km : 4 × 2 000 m à ${rp} (récup 2 min)`, `Intervalles : 6 × 800 m à ${itv} (récup 400 m)`] : [`Allure 5 km : 5 × 1 000 m à ${rp} (récup 2 min)`, `Intervalles : 6 × 600 m à ${itv} (récup 400 m)`]);
  if (phase === 'Affûtage') return pick([`Rappel d’allure : 3 × 2 km à ${rp}`, 'Footing facile + 5 lignes droites de 80 m']);
  return 'Footing 20 min + 4 lignes droites, repos la veille de la course';
}

export function buildPlan({ race, acts, vdot, now = new Date() }) {
  const type = nearest(race.distance);
  const raceDate = new Date(`${race.date}T00:00:00`);
  if (!(raceDate >= startOfDay(now))) return { past: true };
  const thisMon = startOfWeek(now);
  const raceMon = startOfWeek(raceDate);
  const totalWeeks = Math.round((raceMon - thisMon) / (7 * 864e5)) + 1;
  const W = Math.min(totalWeeks, MAX_WEEKS);
  const waitWeeks = totalWeeks - W;

  const runs28 = acts.filter((a) => a.sport === 'run' && a.ts >= now - 28 * 864e5);
  const v0raw = runs28.reduce((s, a) => s + a.dist, 0) / 1000 / 4;
  const v0 = Math.max(12, Math.round(v0raw));
  const freq = Math.max(3, Math.min(6, Math.round(runs28.length / 4)));
  const T = Math.min(type.taper, W);
  const B = W - T;
  const capPeak = Math.max(v0, Math.min(type.peak, Math.round(v0 * 2)));
  const paces = vdot ? trainingPaces(vdot.v) : null;
  const racePace = race.target ? race.distance / race.target : vdot ? race.distance / timeForVdot(vdot.v, race.distance) : null;

  const weeks = [];
  let lastBuild = v0;
  let peak = v0;
  for (let i = 0; i < B; i++) {
    const n = i + 1;
    let km, recovery = false;
    if (i === 0) km = v0;
    else if (n % 4 === 0) {
      km = Math.round(lastBuild * 0.78);
      recovery = true;
    } else {
      km = Math.min(capPeak, Math.max(lastBuild, Math.round(lastBuild * 1.07 + 0.4)));
      lastBuild = km;
    }
    if (!recovery) peak = Math.max(peak, km);
    const frac = B > 1 ? i / (B - 1) : 0;
    const phase = frac < 0.4 ? 'Base' : frac < 0.8 ? 'Développement' : 'Spécifique';
    weeks.push({ km, recovery, phase, long: Math.min(type.long, Math.round(km * (recovery ? 0.28 : 0.32))), key: recovery ? 'Semaine allégée : tout en endurance facile' : keySession(type, phase, i, paces, racePace) });
  }
  const fr = TAPER[T] || [];
  for (let j = 0; j < T; j++) {
    const last = j === T - 1;
    const km = Math.round(peak * fr[j]);
    weeks.push({ km, recovery: false, phase: last ? 'Semaine de course' : 'Affûtage', race: last, long: Math.round(km * 0.3), key: keySession(type, last ? 'Course' : 'Affûtage', j, paces, racePace) });
  }
  const first = addDays(raceMon, -7 * (weeks.length - 1));
  weeks.forEach((w, i) => (w.start = addDays(first, 7 * i)));
  return { type, weeks, v0, freq, peak, waitWeeks, totalWeeks, buildWeeks: B, taperWeeks: T, raceDate, racePace, lowVolume: v0raw < 12 };
}

// Réalisme d'un temps objectif d'après le niveau actuel et le temps disponible.
export function assessGoal(race, vdot, buildWeeks) {
  if (!race.target) return null;
  const need = vdotOf(race.distance, race.target);
  if (!vdot) return { need, current: null };
  const expected = Math.min(3, (0.5 * Math.max(0, buildWeeks)) / 4);
  const gap = need - vdot.v;
  const verdict = gap <= 0.3 ? ['good', 'À ta portée'] : gap <= expected ? ['good', 'Réaliste'] : gap <= expected + 1.5 ? ['warn', 'Ambitieux'] : ['bad', 'Très ambitieux'];
  return { need, current: vdot.v, gap, expected, verdict, realistic: timeForVdot(vdot.v + expected, race.distance) };
}

const DAY_NAMES = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

// Répartition suggérée d'une semaine du plan sur les jours où tu cours d'habitude (8 dernières semaines) :
// sortie longue en fin de semaine, séance clé à distance de la sortie longue, footings pour le reste.
export function distributeWeek(week, acts, freq, raceDate = null, now = new Date()) {
  const since = now.getTime() - 56 * 864e5;
  const count = Array(7).fill(0);
  for (const a of acts) if (a.sport === 'run' && a.ts >= since) count[(new Date(a.ts).getDay() + 6) % 7]++;
  const n = Math.max(2, Math.min(6, freq));
  const days = [...Array(7).keys()].sort((x, y) => count[y] - count[x] || x - y).slice(0, n).sort((x, y) => x - y);
  const out = [];

  if (week.race && raceDate) {
    const rd = (raceDate.getDay() + 6) % 7;
    const easy = days.filter((d) => d < rd - 1).slice(0, 3);
    const each = Math.max(4, Math.round((week.km - 6) / Math.max(1, easy.length)));
    easy.forEach((d) => out.push({ day: d, name: DAY_NAMES[d], kind: 'easy', km: Math.min(each, 10) }));
    out.push({ day: rd, name: DAY_NAMES[rd], kind: 'race', km: 0 });
    return out.sort((x, y) => x.day - y.day);
  }

  const weekend = days.filter((d) => d >= 5).sort((x, y) => count[y] - count[x]);
  const long = weekend.length ? weekend[0] : days[days.length - 1];
  const keyCandidates = week.recovery
    ? []
    : days.filter((d) => d !== long && Math.abs(d - long) >= 2).sort((x, y) => (y === 3 || y === 1) - (x === 3 || x === 1) || count[y] - count[x]);
  const key = keyCandidates.length ? keyCandidates[0] : null;
  const keyKm = key == null ? 0 : Math.max(6, Math.round(week.km * 0.22));
  const others = days.filter((d) => d !== long && d !== key);
  const rest = Math.max(0, week.km - week.long - keyKm);
  const each = others.length ? Math.max(4, Math.round(rest / others.length)) : 0;
  for (const d of days) {
    if (d === long) out.push({ day: d, name: DAY_NAMES[d], kind: 'long', km: week.long });
    else if (d === key) out.push({ day: d, name: DAY_NAMES[d], kind: 'key', km: keyKm });
    else out.push({ day: d, name: DAY_NAMES[d], kind: 'easy', km: each });
  }
  return out;
}

// Semaine du plan correspondant à aujourd'hui (ou null).
export function currentPlanWeek(plan, now = new Date()) {
  if (!plan || plan.past) return null;
  const mon = startOfWeek(now).getTime();
  return plan.weeks.find((w) => w.start.getTime() === mon) || null;
}
