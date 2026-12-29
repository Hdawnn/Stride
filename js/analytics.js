import { groupOf } from './sports.js';
import { addDays, clamp, dayKey, daysInYear, dayOfYear, startOfDay, startOfWeek, sum } from './util.js';

export function normalize(a) {
  const type = a.sport_type || a.type || 'Workout';
  const sport = groupOf(type);
  const local = String(a.start_date_local || a.start_date || '').replace('Z', '');
  const ll = Array.isArray(a.start_latlng) && a.start_latlng.length === 2 ? a.start_latlng : null;
  return {
    id: a.id,
    name: a.name || 'Untitled',
    type,
    sport,
    ts: Date.parse(local),
    dist: a.distance || 0,
    moving: a.moving_time || 0,
    elapsed: a.elapsed_time || 0,
    elev: a.total_elevation_gain || 0,
    speed: a.average_speed || 0,
    maxSpeed: a.max_speed || 0,
    hr: a.average_heartrate || 0,
    maxHr: a.max_heartrate || 0,
    watts: a.average_watts || 0,
    np: a.weighted_average_watts || 0,
    kudos: a.kudos_count || 0,
    trainer: Boolean(a.trainer),
    commute: Boolean(a.commute),
    lat: ll ? ll[0] : null,
    lng: ll ? ll[1] : null,
    // workout_type Strava : course 1 = compétition, 2 = sortie longue, 3 = séance ; vélo 11 = compétition, 12 = séance
    race: (sport === 'run' && a.workout_type === 1) || (sport === 'ride' && a.workout_type === 11),
    workout: (sport === 'run' && a.workout_type === 3) || (sport === 'ride' && a.workout_type === 12),
    cadence: a.average_cadence ? (sport === 'run' ? a.average_cadence * 2 : a.average_cadence) : 0,
  };
}

// ---------- Charge d'entraînement ----------
// Estimation d'une charge (échelle type TSS : 100 ≈ 1 h au seuil).
export function loadOf(a, s) {
  const hours = a.moving / 3600;
  if (hours <= 0) return 0;
  if (a.sport === 'ride' && a.np > 0 && s.ftp > 0) return hours * (a.np / s.ftp) ** 2 * 100;
  if (a.hr > 0 && s.hrMax > s.hrRest) {
    const r = clamp((a.hr - s.hrRest) / (s.hrMax - s.hrRest), 0, 1.05);
    return hours * 60 * r * 0.64 * Math.exp(1.92 * r) * 0.6;
  }
  const perHour = { run: 65, ride: 50, swim: 55, walk: 25, other: 40 }[a.sport];
  return hours * perHour + a.elev / 20;
}

export function prepare(acts, settings) {
  for (const a of acts) a.load = loadOf(a, settings);
  acts.sort((x, y) => y.ts - x.ts);
  return acts;
}

export function fitnessSeries(acts, now = new Date()) {
  if (!acts.length) return [];
  const byDay = new Map();
  let first = Infinity;
  for (const a of acts) {
    const k = dayKey(a.ts);
    byDay.set(k, (byDay.get(k) || 0) + a.load);
    first = Math.min(first, a.ts);
  }
  const kc = 1 - Math.exp(-1 / 42);
  const ka = 1 - Math.exp(-1 / 7);
  const start = startOfDay(new Date(first));
  // Point de départ = charge moyenne des 28 premiers jours : sans cela, un historique court (ou récemment
  // synchronisé) ferait apparaître une fatigue artificielle puisque la forme part de zéro.
  let warm = 0;
  for (let i = 0; i < 28; i++) warm += byDay.get(dayKey(addDays(start, i))) || 0;
  let ctl = warm / 28, atl = warm / 28;
  const out = [];
  const end = startOfDay(now);
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const load = byDay.get(dayKey(d)) || 0;
    out.push({ t: d.getTime(), load, ctl, atl, tsb: ctl - atl });
    ctl += (load - ctl) * kc;
    atl += (load - atl) * ka;
  }
  // valeurs « de fin de journée » pour le dernier point (rien si toutes les activités sont datées dans le futur)
  const last = out[out.length - 1];
  if (!last) return out;
  last.ctl = ctl;
  last.atl = atl;
  return out;
}

export function formAdvice(tsb, acwr, daysOff) {
  let tone = 'ok', title, text;
  if (tsb < -30) {
    tone = 'bad';
    title = 'High fatigue';
    text = 'Put recovery first: rest, or 30 to 40 very easy minutes. Avoid any hard session for 48 h.';
  } else if (tsb < -10) {
    tone = 'good';
    title = 'Productive load';
    text = 'You are building fitness. Easy to moderate session; do not stack two hard sessions.';
  } else if (tsb < 5) {
    tone = 'good';
    title = 'Balanced';
    text = 'Good time for a quality session (threshold, intervals, long run).';
  } else if (tsb < 20) {
    tone = 'good';
    title = 'Fresh and ready';
    text = 'Ideal window for a key session or a race.';
  } else {
    tone = 'warn';
    title = 'Very fresh';
    text = 'You are losing fitness for lack of load. Build volume back gradually.';
  }
  const flags = [];
  if (acwr > 1.5) flags.push('High acute/chronic load ratio (> 1.5): sudden jump, higher injury risk.');
  if (daysOff >= 4) flags.push(`${daysOff} days without activity.`);
  return { tone, title, text, flags };
}

// ---------- Agrégats ----------
export function totals(acts) {
  return {
    count: acts.length,
    dist: sum(acts, (a) => a.dist),
    moving: sum(acts, (a) => a.moving),
    elev: sum(acts, (a) => a.elev),
    load: sum(acts, (a) => a.load || 0),
  };
}

export const between = (acts, from, to) => acts.filter((a) => a.ts >= from.getTime() && a.ts < to.getTime());

export function weekBuckets(acts, n, now = new Date()) {
  const cur = startOfWeek(now);
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const start = addDays(cur, -7 * i);
    const items = between(acts, start, addDays(start, 7));
    const bySport = {};
    for (const a of items) bySport[a.sport] = (bySport[a.sport] || 0) + a.dist;
    out.push({ start, items, bySport, ...totals(items) });
  }
  return out;
}

export function monthBuckets(acts, n, now = new Date()) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
    const items = between(acts, start, end);
    out.push({ start, items, ...totals(items) });
  }
  return out;
}

export function streaks(acts, now = new Date()) {
  const days = new Set(acts.map((a) => dayKey(a.ts)));
  const sorted = [...days].sort();
  let best = 0, run = 0, prev = null;
  for (const k of sorted) {
    const d = new Date(k + 'T00:00:00');
    run = prev && Math.round((d - prev) / 864e5) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  let cur = 0;
  let d = startOfDay(now);
  if (!days.has(dayKey(d))) d = addDays(d, -1);
  while (days.has(dayKey(d))) {
    cur++;
    d = addDays(d, -1);
  }
  // semaines consécutives avec au moins une activité
  const weeks = new Set(acts.map((a) => dayKey(startOfWeek(new Date(a.ts)))));
  let wk = 0;
  let w = startOfWeek(now);
  if (!weeks.has(dayKey(w))) w = addDays(w, -7);
  while (weeks.has(dayKey(w))) {
    wk++;
    w = addDays(w, -7);
  }
  return { day: cur, bestDay: best, week: wk };
}

// ---------- Records ----------
export const RUN_WINDOWS = [
  { label: '5 km', target: 5000, min: 4800, max: 6000 },
  { label: '10 km', target: 10000, min: 9700, max: 11500 },
  { label: 'Half marathon', target: 21097.5, min: 20500, max: 23000 },
  { label: 'Marathon', target: 42195, min: 41000, max: 45000 },
];

const MAX_SPEED = { run: 8, walk: 3.5, swim: 2.5, ride: 25 };

function bestPace(list, sport) {
  const kind = sport !== 'all' ? sport : list.some((a) => a.sport === 'run') ? 'run' : 'ride';
  const min = kind === 'ride' ? 20000 : 5000;
  return list.reduce((b, a) => (a.sport === kind && a.dist >= min && a.speed <= (MAX_SPEED[kind] || 25) && (!b || a.speed > b.speed) ? a : b), null);
}

export function records(acts, sport) {
  const list = sport === 'all' ? acts : acts.filter((a) => a.sport === sport);
  const best = (f) => list.reduce((b, a) => (f(a) > (b ? f(b) : -Infinity) ? a : b), null);
  const out = {
    longest: best((a) => a.dist),
    longestTime: best((a) => a.moving),
    climb: best((a) => a.elev),
    // vitesses aberrantes (erreur GPS) ignorées ; « tous sports » compare la course à pied (une allure n'est pas comparable à une vitesse de vélo)
    fastest: bestPace(list, sport),
    kudos: best((a) => a.kudos),
    windows: [],
    bestWeek: null,
    bestMonth: null,
  };
  if (sport === 'run') {
    out.windows = RUN_WINDOWS.map((w) => {
      const c = list.filter((a) => a.dist >= w.min && a.dist <= w.max && a.speed > 0);
      const a = c.reduce((b, x) => (!b || x.speed > b.speed ? x : b), null);
      return { ...w, activity: a, time: a ? w.target / a.speed : null };
    });
  }
  if (list.length) {
    const first = Math.min(...list.map((a) => a.ts));
    const weeks = Math.ceil((Date.now() - first) / (7 * 864e5)) + 1;
    out.bestWeek = weekBuckets(list, weeks).reduce((b, x) => (x.dist > (b ? b.dist : 0) ? x : b), null);
    const months = Math.ceil((Date.now() - first) / (30 * 864e5)) + 1;
    out.bestMonth = monthBuckets(list, months).reduce((b, x) => (x.dist > (b ? b.dist : 0) ? x : b), null);
  }
  return out;
}

// ---------- Analyses ----------
export function intensityBins(acts, hrMax) {
  const bins = [
    { label: 'Easy', hint: '< 70 % max HR', sec: 0, color: '#10b0a0' },
    { label: 'Moderate', hint: '70–80 %', sec: 0, color: '#7c9a2d' },
    { label: 'Hard', hint: '80–90 %', sec: 0, color: '#f2a516' },
    { label: 'Very hard', hint: '> 90 %', sec: 0, color: '#e5484d' },
  ];
  for (const a of acts) {
    if (!a.hr) continue;
    const p = a.hr / hrMax;
    bins[p < 0.7 ? 0 : p < 0.8 ? 1 : p < 0.9 ? 2 : 3].sec += a.moving;
  }
  return bins;
}

export function efficiencySeries(acts) {
  const byMonth = new Map();
  for (const a of acts) {
    if (a.sport !== 'run' || !a.hr || a.dist < 3000 || !a.speed) continue;
    const d = new Date(a.ts);
    const k = d.getFullYear() * 12 + d.getMonth();
    const e = (a.speed * 60) / a.hr;
    const cur = byMonth.get(k) || { sum: 0, n: 0, t: new Date(d.getFullYear(), d.getMonth(), 15).getTime() };
    cur.sum += e;
    cur.n++;
    byMonth.set(k, cur);
  }
  return [...byMonth.values()].sort((a, b) => a.t - b.t).map((v) => ({ x: v.t, y: v.sum / v.n }));
}

export function cumulativeByYear(acts, years) {
  return years.map((y) => {
    const days = daysInYear(y);
    const per = new Array(days + 1).fill(0);
    for (const a of acts) {
      const d = new Date(a.ts);
      if (d.getFullYear() === y) per[dayOfYear(d)] += a.dist;
    }
    const now = new Date();
    const limit = y === now.getFullYear() ? dayOfYear(now) : days;
    const pts = [];
    let c = 0;
    for (let i = 1; i <= limit; i++) {
      c += per[i];
      pts.push({ x: i, y: c });
    }
    return { year: y, points: pts };
  });
}

export function goalProgress(done, goal, start, end, now = new Date()) {
  const total = (end - start) / 864e5;
  const elapsed = clamp((now - start) / 864e5, 0.01, total);
  // Projection stabilisée en début de période : une seule sortie le premier jour ne doit pas annoncer 1 000 km.
  const basis = Math.max(elapsed, Math.min(7, total * 0.25));
  return {
    done,
    goal,
    pct: goal ? done / goal : 0,
    expected: goal * (elapsed / total),
    projected: done / (basis / total),
    perDay: Math.max(0, goal - done) / Math.max(1, total - elapsed),
    daysLeft: Math.max(0, Math.ceil(total - elapsed)),
  };
}

// ---------- Zones de FC ----------
export function zoneBounds(hrMax) {
  return [[0, 0.6], [0.6, 0.7], [0.7, 0.8], [0.8, 0.9], [0.9, 9]].map(([a, b]) => ({ min: a * hrMax, max: b >= 9 ? Infinity : b * hrMax }));
}

// ---------- Séances intenses ----------
export const isHard = (a, hrMax) => a.race || a.workout || (a.hr > 0 && a.hr / hrMax >= 0.84 && a.moving >= 900);

