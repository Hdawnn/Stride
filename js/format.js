import { pad } from './util.js';

let imperial = false;
export const setUnits = (u) => (imperial = u === 'imperial');
export const isImperial = () => imperial;

export const KM = 1000;
export const MI = 1609.344;

export const distUnit = () => (imperial ? 'mi' : 'km');
export const distVal = (m) => (imperial ? m / MI : m / KM);
export const dist = (m, d = 1) => `${num(distVal(m), d)} ${distUnit()}`;
export const elevUnit = () => (imperial ? 'ft' : 'm');
export const elevVal = (m) => (imperial ? m * 3.28084 : m);
export const elev = (m) => `${Math.round(elevVal(m)).toLocaleString('fr-FR')} ${elevUnit()}`;

export function clock(s) {
  s = Math.round(s);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

export function hm(s) {
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  if (m === 60) return `${h + 1} h 00`;
  return h ? `${h} h ${pad(m)}` : `${m} min`;
}

export const num = (n, d = 0) => Number(n).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });

// Allure ou vitesse selon le sport : course/marche en min/km, natation en min/100 m, vélo en km/h.
export function paceKind(sport) {
  return sport === 'run' || sport === 'walk' ? 'pace' : sport === 'swim' ? 'swim' : 'speed';
}

export function speed(ms, sport, withUnit = true) {
  if (!ms || ms <= 0) return '—';
  const kind = paceKind(sport);
  if (kind === 'pace') {
    const sec = (imperial ? MI : KM) / ms;
    return `${clock(sec)}${withUnit ? ` /${distUnit()}` : ''}`;
  }
  if (kind === 'swim') return `${clock(100 / ms)}${withUnit ? ' /100 m' : ''}`;
  const v = imperial ? (ms * 3.6) / 1.609344 : ms * 3.6;
  return `${num(v, 1)}${withUnit ? ` ${imperial ? 'mph' : 'km/h'}` : ''}`;
}

// Unité affichée à côté d'une allure ou d'une vitesse.
export const speedUnit = (sport) => {
  const k = paceKind(sport);
  return k === 'pace' ? `/${distUnit()}` : k === 'swim' ? '/100 m' : imperial ? 'mph' : 'km/h';
};

export const speedLabel = (sport) => (paceKind(sport) === 'speed' ? 'Vitesse' : 'Allure');

export const signed = (v, d = 0, unit = '') => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}${unit}`;
