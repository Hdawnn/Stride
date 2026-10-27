import { state } from './state.js';
import { download } from './util.js';

// Exporte les activités (par défaut toutes) au format CSV.
export function exportCsv(rows = state.all, name = 'stride-activites.csv') {
  const head = ['id', 'date', 'nom', 'type', 'distance_m', 'duree_s', 'denivele_m', 'vitesse_ms', 'fc_moy', 'charge'];
  const lines = rows.map((a) => [a.id, new Date(a.ts).toISOString().slice(0, 19), `"${a.name.replace(/"/g, '""')}"`, a.type, Math.round(a.dist), a.moving, Math.round(a.elev), a.speed.toFixed(3), Math.round(a.hr) || '', Math.round(a.load || 0)]);
  download(name, [head, ...lines].map((r) => r.join(',')).join('\n'));
}
