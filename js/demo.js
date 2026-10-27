// Données de démonstration déterministes (même format que l'API Strava) : permet d'essayer le site sans compte.
import { encode } from './polyline.js';
import { addDays, pad, startOfDay } from './util.js';

function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HOME = [45.764, 4.8357];
const ROUTES = 7;

function route(r, id, distM, sport) {
  const phase = (id * 1.7) % 6.28;
  const k = 2 + (id % 3);
  const R = distM / (2 * Math.PI * (sport === 'ride' ? 1.15 : 1.05));
  const cx = HOME[0] + Math.cos(phase) * R * 0.25 / 111320;
  const cy = HOME[1] + Math.sin(phase) * R * 0.25 / (111320 * Math.cos((HOME[0] * Math.PI) / 180));
  const n = 90;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const th = (i / n) * Math.PI * 2;
    const rr = R * (1 + 0.28 * Math.sin(k * th + phase) + 0.1 * Math.sin(5 * th) + (r() - 0.5) * 0.015);
    pts.push([cx + (Math.sin(th) * rr) / 111320, cy + (Math.cos(th) * rr * 0.8) / (111320 * Math.cos((HOME[0] * Math.PI) / 180))]);
  }
  return pts;
}

let cache = null;

export function demoActivities() {
  if (cache) return cache;
  const r = rng(42);
  const today = startOfDay(new Date());
  const days = 760;
  const out = [];
  let id = 9000000000;
  let fitness = 0.78;

  const push = (d, hour, type, name, dist, speed, hr, elev, extra = {}) => {
    const moving = dist / speed;
    const sport = type.includes('Ride') ? 'ride' : 'run';
    out.push({
      id: id++,
      name,
      type,
      sport_type: type,
      start_date_local: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hour)}:${pad(Math.floor(r() * 59))}:00Z`,
      distance: Math.round(dist),
      moving_time: Math.round(moving),
      elapsed_time: Math.round(moving * (1.02 + r() * 0.08)),
      total_elevation_gain: Math.round(elev),
      average_speed: speed,
      max_speed: speed * (1.3 + r() * 0.3),
      average_heartrate: Math.round(hr),
      max_heartrate: Math.round(hr + 14 + r() * 10),
      average_watts: sport === 'ride' ? Math.round(speed * 52) : undefined,
      weighted_average_watts: sport === 'ride' ? Math.round(speed * 58) : undefined,
      kudos_count: Math.floor(r() * 24),
      pr_count: r() < 0.06 ? 1 : 0,
      gear_id: sport === 'ride' ? 'b1' : id % 5 === 0 ? 'g2' : 'g1',
      map: { summary_polyline: encode(route(r, Math.floor(r() * ROUTES) + (sport === 'ride' ? 20 : 0), dist, sport)) },
      trainer: false,
      commute: false,
      ...extra,
    });
  };

  for (let i = days; i >= 0; i--) {
    const d = addDays(today, -i);
    const wd = (d.getDay() + 6) % 7; // 0 = lundi
    const season = 1 + 0.18 * Math.sin(((d.getMonth() - 2) / 12) * Math.PI * 2);
    const injured = i > 300 && i < 322;
    fitness = Math.min(1.12, fitness + 0.0004);
    if (injured) {
      fitness -= 0.002;
      continue;
    }
    const f = fitness * season;
    if (wd === 1 && r() < 0.9) push(d, 12, 'Run', 'Footing facile', (6500 + r() * 2500) * f, 2.85 * f, 143 + r() * 6, 40 + r() * 60);
    else if (wd === 3 && r() < 0.85) push(d, 18, 'Run', r() < 0.5 ? 'Fractionné 6×800' : 'Seuil 3×10 min', (8500 + r() * 2500) * f, 3.45 * f, 166 + r() * 8, 60 + r() * 70);
    else if (wd === 5 && r() < 0.9) {
      const long = r() < 0.55;
      if (long) push(d, 8, 'Run', 'Sortie longue', (13000 + r() * 11000) * f, 2.95 * f, 150 + r() * 6, 120 + r() * 220);
      else push(d, 9, 'Ride', 'Sortie vélo', (45000 + r() * 40000) * f, 7.6 * f, 138 + r() * 8, 350 + r() * 700);
    } else if (wd === 6 && r() < 0.6) push(d, 9, 'Ride', 'Balade vélo', (35000 + r() * 50000) * f, 7.2 * f, 132 + r() * 8, 250 + r() * 600);
    else if (wd === 2 && r() < 0.35) push(d, 12, 'Run', 'Footing récup', (5000 + r() * 2000) * f, 2.7 * f, 138 + r() * 5, 20 + r() * 30);
  }
  cache = out;
  return out;
}

export const demoAthlete = { id: 0, firstname: 'Démo', lastname: '', profile: null };
export const demoGear = {
  g1: { name: 'Pegasus 41 (bleues)', retired: false },
  g2: { name: 'Vaporfly 3', retired: false },
  b1: { name: 'Gravel Canyon Grizl', retired: false },
};

export function demoDetail(act) {
  const r = rng(act.id % 100000);
  const n = Math.min(400, Math.max(60, Math.round(act.moving / 12)));
  const time = [], distance = [], heartrate = [], altitude = [], velocity = [];
  let alt = 200 + r() * 100;
  const ride = act.sport_type.includes('Ride');
  const kmCount = Math.max(1, Math.round(act.distance / 1000));
  for (let i = 0; i < n; i++) {
    const p = i / (n - 1);
    time.push(Math.round(p * act.moving));
    distance.push(Math.round(p * act.distance));
    alt += Math.sin(p * 11 + (act.id % 7)) * (act.total_elevation_gain / n) * 2.4 + (r() - 0.5) * 0.8;
    altitude.push(Math.round(alt * 10) / 10);
    const intens = 1 + 0.09 * Math.sin(p * 17) + (r() - 0.5) * 0.05;
    velocity.push(+(act.average_speed * intens).toFixed(2));
    heartrate.push(Math.round(act.average_heartrate * (0.93 + 0.12 * p + (intens - 1) * 0.6) + (r() - 0.5) * 3));
  }
  const splits = [];
  for (let k = 0; k < kmCount; k++) {
    const sp = act.average_speed * (1 + 0.08 * Math.sin(k / 2.3) + (r() - 0.5) * 0.06);
    splits.push({
      split: k + 1,
      distance: 1000,
      elapsed_time: Math.round(1000 / sp),
      moving_time: Math.round(1000 / sp),
      average_speed: sp,
      average_heartrate: act.average_heartrate * (0.95 + 0.1 * (k / kmCount)),
      elevation_difference: Math.round((r() - 0.5) * 24),
    });
  }
  const bests = ride
    ? []
    : [
        ['400m', 400], ['1/2 mile', 805], ['1k', 1000], ['1 mile', 1609], ['2 mile', 3219], ['5k', 5000], ['10k', 10000],
      ]
        .filter(([, d]) => d <= act.distance)
        .map(([name, d]) => ({ name, distance: d, elapsed_time: Math.round((d / act.average_speed) * (0.93 + r() * 0.04)), pr_rank: r() < 0.1 ? 1 : null }));
  return {
    id: act.id,
    description: '',
    calories: Math.round(act.distance * 0.062 + act.total_elevation_gain * 0.5),
    splits_metric: ride ? [] : splits,
    best_efforts: bests,
    map: { polyline: act.map.summary_polyline },
    streams: { time, distance, heartrate, altitude, velocity_smooth: velocity },
    demo: true,
  };
}
