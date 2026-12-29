import { normalize, prepare } from '../../js/analytics.js';

export const DAY = 864e5;
export const SETTINGS = { hrMax: 190, hrRest: 55, ftp: 0 };

// Fabrique une activité normalisée (comme après lecture de l'API Strava).
let nextId = 1;
export function act(over = {}) {
  const raw = {
    id: nextId++,
    name: 'Sortie',
    sport_type: 'Run',
    start_date_local: '2026-01-01T08:00:00Z',
    distance: 10000,
    moving_time: 3000,
    elapsed_time: 3050,
    total_elevation_gain: 50,
    average_speed: 10000 / 3000,
    average_heartrate: 150,
    max_heartrate: 170,
    ...over,
  };
  return normalize(raw);
}

export function daysAgo(n, hour = 8, now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - n, hour, 0, 0);
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:00:00Z`;
}

export const withLoad = (acts) => prepare(acts, SETTINGS);
