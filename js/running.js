// Modèle de Jack Daniels (VDOT) : niveau de course, allures d'entraînement, équivalences de temps.
export function vdotOf(d, t) {
  const min = t / 60;
  const v = d / min;
  const vo2 = -4.6 + 0.182258 * v + 0.000104 * v * v;
  const pct = 0.8 + 0.1894393 * Math.exp(-0.012778 * min) + 0.2989558 * Math.exp(-0.1932605 * min);
  return vo2 / pct;
}

// Temps (s) équivalent sur la distance d pour un VDOT donné.
export function timeForVdot(V, d) {
  let lo = d / 600, hi = d / 80; // minutes
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (vdotOf(d, mid * 60) > V) lo = mid;
    else hi = mid;
  }
  return ((lo + hi) / 2) * 60;
}

// Vitesse (m/s) correspondant à une fraction du VO2 max.
export function speedAt(V, f) {
  const a = 0.000104, b = 0.182258, c = -(4.6 + f * V);
  return ((-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a)) / 60;
}

export function trainingPaces(V) {
  const r = (lo, hi) => ({ slow: speedAt(V, lo), fast: speedAt(V, hi) });
  return {
    easy: r(0.6, 0.72),
    marathon: r(0.78, 0.82),
    threshold: r(0.86, 0.89),
    interval: r(0.95, 1.0),
    repetition: r(1.05, 1.1),
  };
}

export const EFFORTS = [
  { name: '400m', label: '400 m', d: 400 },
  { name: '1/2 mile', label: '800 m', d: 805 },
  { name: '1k', label: '1 km', d: 1000 },
  { name: '1 mile', label: '1 mile', d: 1609 },
  { name: '2 mile', label: '2 miles', d: 3219 },
  { name: '5k', label: '5 km', d: 5000 },
  { name: '10k', label: '10 km', d: 10000 },
  { name: '15k', label: '15 km', d: 15000 },
  { name: '10 mile', label: '10 miles', d: 16093 },
  { name: '20k', label: '20 km', d: 20000 },
  { name: 'Half-Marathon', label: 'Semi-marathon', d: 21097.5 },
  { name: '30k', label: '30 km', d: 30000 },
  { name: 'Marathon', label: 'Marathon', d: 42195 },
];

// Meilleurs efforts réels (fournis par Strava dans le détail de chaque course).
export function bestEfforts(acts, details) {
  const byId = new Map(acts.map((a) => [a.id, a]));
  const out = EFFORTS.map((e) => ({ ...e, best: null, history: [] }));
  const rows = [];
  for (const d of details.values()) {
    const a = byId.get(d.id);
    if (!a || !d.best_efforts) continue;
    for (const b of d.best_efforts) rows.push({ name: b.name, t: b.elapsed_time, act: a });
  }
  rows.sort((x, y) => x.act.ts - y.act.ts);
  for (const r of rows) {
    const e = out.find((o) => o.name === r.name);
    if (!e || !r.t) continue;
    if (!e.best || r.t < e.best.t) {
      e.best = r;
      e.history.push({ x: r.act.ts, y: r.t, act: r.act });
    }
  }
  return out;
}

const D = 864e5;

// Événements « niveau » : meilleurs efforts réels et compétitions (fiables), sorties entières (minorants).
function vdotEvents(acts, details) {
  const out = [];
  const byId = new Map(acts.map((a) => [a.id, a]));
  for (const d of details.values()) {
    const a = byId.get(d.id);
    if (!a) continue;
    for (const b of d.best_efforts || []) {
      if (!b.elapsed_time || b.distance < 1609 || b.distance > 21100) continue;
      out.push({ ts: a.ts, v: vdotOf(b.distance, b.elapsed_time), from: a, effort: b, source: 'effort' });
    }
  }
  for (const a of acts) {
    if (a.sport !== 'run' || a.dist < 3000 || a.dist > 45000 || !a.moving) continue;
    out.push({ ts: a.ts, v: vdotOf(a.dist, a.moving), from: a, effort: null, source: a.race ? 'race' : 'activity' });
  }
  return out.filter((e) => e.v >= 20 && e.v <= 85);
}

const best = (list) => list.reduce((b, e) => (!b || e.v > b.v ? e : b), null);
const strong = (e) => e.source !== 'activity';

// Niveau actuel : meilleur effort (180 j) ou compétition (270 j) ; à défaut, meilleure sortie entière (120 j).
export function currentVdot(acts, details, now = Date.now()) {
  const ev = vdotEvents(acts, details);
  return (
    best(ev.filter((e) => (e.source === 'effort' && e.ts >= now - 180 * D) || (e.source === 'race' && e.ts >= now - 270 * D))) ||
    best(ev.filter((e) => e.source === 'activity' && e.ts >= now - 120 * D))
  );
}

// Évolution du niveau : meilleur VDOT glissant sur 90 jours, un point par mois.
export function vdotTimeline(acts, details, months = 24, now = new Date()) {
  const all = vdotEvents(acts, details);
  // Mélanger mesures fiables et estimations (sorties entières, toujours plus lentes qu'un vrai effort) fausserait la courbe :
  // dès que 3 mois ont des mesures fiables, on n'utilise qu'elles.
  const reliable = all.filter(strong);
  const monthsWith = new Set(reliable.map((e) => new Date(e.ts).getFullYear() * 12 + new Date(e.ts).getMonth())).size;
  const ev = monthsWith >= 3 ? reliable : all;
  const out = [];
  out.estimated = monthsWith < 3;
  for (let i = months - 1; i >= 0; i--) {
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59).getTime();
    const win = ev.filter((e) => e.ts <= end && e.ts > end - 90 * D);
    const e = best(win.filter(strong)) || best(win);
    if (e) out.push({ x: Math.min(end, now.getTime()), y: e.v });
  }
  return out;
}

export const riegel = (t1, d1, d2) => t1 * (d2 / d1) ** 1.06;

// Plan d'allure : temps par tronçon (unitM) pour un temps total visé. strategy : even | negative | positive.
export function pacingPlan(distM, totalSec, strategy = 'even', unitM = 1000) {
  const n = Math.ceil(distM / unitM - 1e-9);
  const lens = Array.from({ length: n }, (_, i) => (i < n - 1 ? unitM : distM - unitM * (n - 1)));
  const w = lens.map((_, i) => {
    const f = n > 1 ? i / (n - 1) : 0.5;
    return strategy === 'negative' ? 1.02 - 0.04 * f : strategy === 'positive' ? 0.98 + 0.04 * f : 1;
  });
  const raw = lens.reduce((t, l, i) => t + (l / unitM) * w[i], 0);
  const base = totalSec / raw;
  let cum = 0;
  return lens.map((len, i) => {
    const pace = base * w[i];
    const t = pace * (len / unitM);
    cum += t;
    return { n: i + 1, len, pace, time: t, cum };
  });
}
