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

// Niveau actuel : meilleur VDOT sur les efforts (1 mile → semi) des 180 derniers jours ; sinon estimation sur sorties entières.
export function currentVdot(acts, details, now = Date.now()) {
  const since = now - 180 * 864e5;
  let best = null;
  const byId = new Map(acts.map((a) => [a.id, a]));
  for (const d of details.values()) {
    const a = byId.get(d.id);
    if (!a || a.ts < since) continue;
    for (const b of d.best_efforts || []) {
      if (!b.elapsed_time || b.distance < 1609 || b.distance > 21100) continue;
      const v = vdotOf(b.distance, b.elapsed_time);
      if (!best || v > best.v) best = { v, from: a, effort: b, source: 'effort' };
    }
  }
  if (best) return best;
  for (const a of acts) {
    if (a.sport !== 'run' || a.ts < since || a.dist < 3000 || a.dist > 25000 || !a.moving) continue;
    const v = vdotOf(a.dist, a.moving);
    if (!best || v > best.v) best = { v, from: a, effort: null, source: 'activity' };
  }
  return best;
}
