import { logout, resetCache } from '../api.js';
import { saveSettings, state } from '../state.js';
import { card } from '../ui.js';
import { download, fmtDate, h } from '../util.js';

export function settings(root, { resync, rerender }) {
  const s = state.settings;
  const num = (key, label, hint, min = 0, max = 300) =>
    h('label', { class: 'field' }, label,
      h('input', { type: 'number', min, max, value: s[key] || '', inputmode: 'numeric', onchange: (e) => { saveSettings({ [key]: Number(e.target.value) || 0 }); rerender(); } }),
      h('small', null, hint));
  const select = (key, label, opts) =>
    h('label', { class: 'field' }, label,
      h('select', { onchange: (e) => { saveSettings({ [key]: e.target.value }); rerender(); } }, opts.map(([v, l]) => h('option', { value: v, selected: s[key] === v }, l))));

  const csv = () => {
    const head = ['id', 'date', 'nom', 'type', 'distance_m', 'duree_s', 'denivele_m', 'vitesse_ms', 'fc_moy', 'charge'];
    const rows = state.all.map((a) => [a.id, new Date(a.ts).toISOString().slice(0, 19), `"${a.name.replace(/"/g, '""')}"`, a.type, Math.round(a.dist), a.moving, Math.round(a.elev), a.speed.toFixed(3), Math.round(a.hr) || '', Math.round(a.load || 0)]);
    download('stride-activites.csv', [head, ...rows].map((r) => r.join(',')).join('\n'));
  };

  root.append(
    h('div', { class: 'grid cols-2' },
      card('Profil physiologique', 'Ces valeurs affinent la charge d’entraînement et les zones d’intensité.',
        h('div', { class: 'grid cols-2' },
          num('hrMax', 'FC max (bpm)', 'Ex. 220 − âge, ou ta valeur mesurée', 120, 230),
          num('hrRest', 'FC repos (bpm)', 'Au réveil, au calme', 30, 100),
          num('ftp', 'FTP vélo (W)', 'Optionnel : charge vélo via la puissance', 0, 600)
        )),
      card('Affichage', null,
        h('div', { class: 'grid cols-2' },
          select('units', 'Unités', [['metric', 'Métrique (km, m)'], ['imperial', 'Impérial (mi, ft)']]),
          select('theme', 'Thème', [['auto', 'Automatique'], ['light', 'Clair'], ['dark', 'Sombre']])
        ))
    ),
    card('Données', state.mode === 'demo' ? 'Tu utilises les données de démonstration.' : `${state.all.length} activités en cache local dans ton navigateur${state.all.length ? `, la plus ancienne du ${fmtDate(Math.min(...state.all.map((a) => a.ts)))}` : ''}.`,
      h('div', { class: 'toolbar' },
        state.mode === 'strava' && h('button', { class: 'btn', onclick: () => resync(true) }, 'Tout resynchroniser'),
        h('button', { class: 'btn', onclick: csv, disabled: !state.all.length }, 'Exporter en CSV'),
        state.mode === 'strava'
          ? h('button', { class: 'btn danger', onclick: async () => { await logout(); await resetCache(); location.hash = ''; location.reload(); } }, 'Se déconnecter')
          : h('button', { class: 'btn', onclick: () => { try { localStorage.removeItem('stride.mode'); } catch {} location.hash = ''; location.reload(); } }, 'Quitter la démo')
      ),
      h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:12px' }, 'La synchronisation est incrémentale : seules les nouvelles activités sont demandées à Strava. « Tout resynchroniser » repart de zéro (utile après la suppression ou la modification d’anciennes activités).')
    ),
    card('À propos', null,
      h('p', { style: 'font-size:13.5px' }, 'Stride lit tes activités via l’API officielle Strava (lecture seule). Le secret de l’application reste sur le serveur ; la session est stockée dans un cookie chiffré httpOnly. Les calculs se font dans ton navigateur. Données Strava affichées pour ton compte uniquement.')
    )
  );
}
