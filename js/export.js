import { state } from './state.js';
import { stepsOf } from './steps.js';
import { download } from './util.js';

// Texte entre guillemets ; une valeur commençant par = + - @ est neutralisée (injection de formule dans un tableur).
const csvText = (v) => {
  const s = String(v ?? '').replace(/\r?\n/g, ' ');
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

// Exporte les activités (par défaut toutes) au format CSV.
export function exportCsv(rows = state.all, name = 'stride-activities.csv') {
  const head = ['id', 'date', 'name', 'type', 'distance_m', 'duration_s', 'elevation_m', 'speed_ms', 'avg_hr', 'load', 'feeling', 'note', 'estimated_steps'];
  const lines = rows.map((a) => [a.id, new Date(a.ts).toISOString().slice(0, 19), csvText(a.name), a.type, Math.round(a.dist), a.moving, Math.round(a.elev), a.speed.toFixed(3), Math.round(a.hr) || '', Math.round(a.load || 0), (state.journal[a.id] || {}).feel || '', csvText((state.journal[a.id] || {}).note), (stepsOf(a) || {}).steps || '']);
  download(name, [head, ...lines].map((r) => r.join(',')).join('\n'));
}
