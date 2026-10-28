// Comparaison de deux périodes ou de deux activités.
import { addDays, dayKey, startOfDay, startOfWeek } from './util.js';

export const summarize = (acts, from, to) => {
  const items = acts.filter((a) => a.ts >= from && a.ts < to);
  const sum = (f) => items.reduce((s, a) => s + f(a), 0);
  const withHr = items.filter((a) => a.hr > 0);
  const dist = sum((a) => a.dist), moving = sum((a) => a.moving);
  return {
    count: items.length, dist, moving, elev: sum((a) => a.elev), load: sum((a) => a.load || 0),
    days: new Set(items.map((a) => dayKey(a.ts))).size,
    longest: items.reduce((m, a) => Math.max(m, a.dist), 0),
    speed: moving > 0 ? dist / moving : 0,
    hr: withHr.length ? withHr.reduce((s, a) => s + a.hr * a.moving, 0) / withHr.reduce((s, a) => s + a.moving, 0) : 0,
    items,
  };
};

const month = (y, m) => ({ from: new Date(y, m, 1), to: new Date(y, m + 1, 1) });

// Paires de périodes prêtes à l'emploi : [clé, libellé, A (récente), B (référence)].
export function presets(now = new Date()) {
  const y = now.getFullYear(), m = now.getMonth();
  const day = startOfDay(now);
  const tomorrow = addDays(day, 1);
  const mondayThis = startOfWeek(now);
  const lbl = (d) => new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(d);
  return [
    ['week', 'Cette semaine vs la précédente', { from: mondayThis, to: tomorrow, label: 'Cette semaine' }, { from: addDays(mondayThis, -7), to: addDays(mondayThis, -7 + Math.round((tomorrow - mondayThis) / 864e5)), label: 'Semaine précédente (même durée)' }],
    ['month', 'Ce mois vs le mois précédent', { ...month(y, m), to: tomorrow, label: lbl(new Date(y, m, 1)) }, { from: new Date(y, m - 1, 1), to: new Date(y, m - 1, Math.min(day.getDate(), new Date(y, m, 0).getDate()) + 1), label: `${lbl(new Date(y, m - 1, 1))} (même durée)` }],
    ['monthly', 'Ce mois vs le même mois l’an dernier', { ...month(y, m), to: tomorrow, label: lbl(new Date(y, m, 1)) }, { from: new Date(y - 1, m, 1), to: new Date(y - 1, m, day.getDate() + 1), label: `${lbl(new Date(y - 1, m, 1))} (même durée)` }],
    ['d30', '30 derniers jours vs les 30 précédents', { from: addDays(day, -29), to: tomorrow, label: '30 derniers jours' }, { from: addDays(day, -59), to: addDays(day, -29), label: '30 jours précédents' }],
    ['year', 'Cette année vs l’an dernier (même période)', { from: new Date(y, 0, 1), to: tomorrow, label: String(y) }, { from: new Date(y - 1, 0, 1), to: new Date(y - 1, m, day.getDate() + 1), label: `${y - 1} (même période)` }],
  ];
}

// Distance cumulée jour après jour depuis le début de la période (courbe de comparaison).
export function cumulative(acts, from, to) {
  const days = Math.max(1, Math.round((to - from) / 864e5));
  const per = Array(days).fill(0);
  for (const a of acts) if (a.ts >= from && a.ts < to) per[Math.min(days - 1, Math.floor((a.ts - from) / 864e5))] += a.dist;
  let c = 0;
  return per.map((v, i) => ({ x: i + 1, y: (c += v) }));
}

// Lignes de comparaison de deux activités : { label, a, b, better: 'a' | 'b' | null }.
export function compareActivities(a, b) {
  const rows = [
    ['Distance', a.dist, b.dist, 'dist', 0],
    ['Durée', a.moving, b.moving, 'time', 0],
    ['Vitesse moyenne', a.speed, b.speed, 'speed', 1],
    ['Dénivelé', a.elev, b.elev, 'elev', 0],
    ['FC moyenne', a.hr, b.hr, 'hr', -1],
    ['Charge estimée', a.load || 0, b.load || 0, 'load', 0],
    ['Cadence', a.cadence, b.cadence, 'cad', 0],
  ];
  return rows.map(([label, x, y, key, dir]) => ({ label, key, a: x, b: y, better: dir && x > 0 && y > 0 && Math.abs(x - y) / Math.max(x, y) > 0.01 ? ((x > y) === (dir > 0) ? 'a' : 'b') : null }));
}
