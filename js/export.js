import { state } from './state.js';
import { stepsOf } from './steps.js';
import { download } from './util.js';

// Quoted text; a value starting with = + - @ is neutralised (spreadsheet formula injection).
const csvText = (v) => {
  const s = String(v ?? '').replace(/\r?\n/g, ' ');
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

// Exports activities (all by default) as CSV.
export function exportCsv(rows = state.all, name = 'stride-activities.csv') {
  const head = ['id', 'date', 'name', 'type', 'distance_m', 'duration_s', 'elevation_m', 'speed_ms', 'avg_hr', 'load', 'feeling', 'note', 'estimated_steps'];
  const lines = rows.map((a) => [a.id, new Date(a.ts).toISOString().slice(0, 19), csvText(a.name), a.type, Math.round(a.dist), a.moving, Math.round(a.elev), a.speed.toFixed(3), Math.round(a.hr) || '', Math.round(a.load || 0), (state.journal[a.id] || {}).feel || '', csvText((state.journal[a.id] || {}).note), (stepsOf(a) || {}).steps || '']);
  download(name, [head, ...lines].map((r) => r.join(',')).join('\n'));
}
