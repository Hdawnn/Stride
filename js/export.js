import { state } from './state.js';
import { stepsOf } from './steps.js';
import { download } from './util.js';

// Texte entre guillemets ; une valeur commençant par = + - @ est neutralisée (injection de formule dans un tableur).
const csvText = (v) => {
  const s = String(v ?? '').replace(/\r?\n/g, ' ');
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

// Exporte les activités (par défaut toutes) au format CSV.
export function exportCsv(rows = state.all, name = 'stride-activites.csv') {
  const head = ['id', 'date', 'nom', 'type', 'distance_m', 'duree_s', 'denivele_m', 'vitesse_ms', 'fc_moy', 'charge', 'ressenti', 'note', 'pas_estimes'];
  const lines = rows.map((a) => [a.id, new Date(a.ts).toISOString().slice(0, 19), csvText(a.name), a.type, Math.round(a.dist), a.moving, Math.round(a.elev), a.speed.toFixed(3), Math.round(a.hr) || '', Math.round(a.load || 0), (state.journal[a.id] || {}).feel || '', csvText((state.journal[a.id] || {}).note), (stepsOf(a) || {}).steps || '']);
  download(name, [head, ...lines].map((r) => r.join(',')).join('\n'));
}
