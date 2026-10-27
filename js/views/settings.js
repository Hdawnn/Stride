import { logout, rate, resetCache } from '../api.js';
import { cancelEnrich, enrich } from '../enrich.js';
import { profile, saveSettings, state } from '../state.js';
import { card } from '../ui.js';
import { download, fmtDate, h } from '../util.js';

export function settings(root, { resync, rerender }) {
  const s = state.settings;
  const p = profile();
  const num = (key, label, hint, placeholder, min = 0, max = 300) =>
    h('label', { class: 'field' }, label,
      h('input', { type: 'number', min, max, value: s[key] || '', placeholder, inputmode: 'numeric', onchange: (e) => { saveSettings({ [key]: Number(e.target.value) || 0 }); rerender(); } }),
      h('small', null, hint));
  const select = (key, label, opts) =>
    h('label', { class: 'field' }, label,
      h('select', { onchange: (e) => { saveSettings({ [key]: e.target.value }); rerender(); } }, opts.map(([v, l]) => h('option', { value: v, selected: s[key] === v }, l))));

  const csv = () => {
    const head = ['id', 'date', 'nom', 'type', 'distance_m', 'duree_s', 'denivele_m', 'vitesse_ms', 'fc_moy', 'charge'];
    const rows = state.all.map((a) => [a.id, new Date(a.ts).toISOString().slice(0, 19), `"${a.name.replace(/"/g, '""')}"`, a.type, Math.round(a.dist), a.moving, Math.round(a.elev), a.speed.toFixed(3), Math.round(a.hr) || '', Math.round(a.load || 0)]);
    download('stride-activites.csv', [head, ...rows].map((r) => r.join(',')).join('\n'));
  };

  const signOut = async (revoke) => {
    if (revoke && !confirm('Révoquer l’accès de Stride à ton compte Strava ? Tu devras te reconnecter pour réutiliser le site.')) return;
    await logout(revoke);
    await resetCache();
    try { localStorage.removeItem('stride.seen'); } catch {}
    location.href = '/';
  };
  const e = state.enrichment;
  root.append(
    h('div', { class: 'grid cols-2' },
      card('Profil physiologique', 'Affine la charge d’entraînement et les zones. Laisse vide pour l’estimation automatique.',
        h('div', { class: 'grid cols-2' },
          num('hrMax', 'FC max (bpm)', state.hrMaxAuto ? `Estimée d’après tes sorties : ${state.hrMaxAuto}` : 'Ex. 220 − âge, ou valeur mesurée', `auto (${p.hrMax})`, 120, 230),
          num('hrRest', 'FC repos (bpm)', 'Au réveil, au calme', `auto (${p.hrRest})`, 30, 100),
          num('ftp', 'FTP vélo (W)', 'Optionnel : charge vélo via la puissance', '—', 0, 600)
        )),
      card('Affichage', null,
        h('div', { class: 'grid cols-2' },
          select('units', 'Unités', [['metric', 'Métrique (km, m)'], ['imperial', 'Impérial (mi, ft)']]),
          select('theme', 'Thème', [['auto', 'Automatique'], ['light', 'Clair'], ['dark', 'Sombre']])
        ))
    ),
    card('Analyse approfondie', 'Récupère le détail de chaque course (meilleurs efforts réels, VDOT) en tâche de fond, dans la limite des quotas Strava.',
      h('label', { style: 'display:flex;gap:16px;align-items:center;justify-content:space-between;font-weight:600;padding:6px 0' },
        'Activer l’analyse en arrière-plan',
        h('input', { type: 'checkbox', class: 'switch', checked: s.enrich, onchange: (ev) => { saveSettings({ enrich: ev.target.checked }); if (ev.target.checked) enrich(() => {}); else cancelEnrich(); rerender(); } })),
      e && e.total > 0 && h('p', { class: 'muted', style: 'margin-top:8px;font-size:13px' }, `${e.done} / ${e.total} courses analysées.`, e.state === 'daily' ? ' Quota quotidien atteint : reprise demain.' : '')),
    card('Données', `${state.all.length} activités en cache local dans ton navigateur${state.all.length ? `, la plus ancienne du ${fmtDate(Math.min(...state.all.map((a) => a.ts)))}` : ''}.`,
      h('div', { class: 'toolbar' },
        h('button', { class: 'btn', onclick: () => resync(true) }, 'Tout resynchroniser'),
        h('button', { class: 'btn', onclick: csv, disabled: !state.all.length }, 'Exporter en CSV'),
        h('button', { class: 'btn', onclick: () => signOut(false) }, 'Se déconnecter'),
        h('button', { class: 'btn danger', onclick: () => signOut(true) }, 'Déconnecter et révoquer l’accès Strava')
      ),
      h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:12px' }, 'La synchronisation est incrémentale : seules les nouvelles activités sont demandées à Strava. « Tout resynchroniser » repart de zéro (utile après la suppression ou la modification d’anciennes activités).')
    ),
    card('Quota Strava', 'Strava limite le nombre de requêtes de lecture. Stride garde une réserve pour ton usage.',
      h('p', { style: 'font-size:14px' }, `${rate.u15} / ${rate.l15} sur 15 minutes · ${rate.uDay} / ${rate.lDay} aujourd’hui`)),
    card('À propos', null,
      h('p', { style: 'font-size:13.5px' }, 'Stride lit tes activités via l’API officielle Strava (lecture seule). Le secret de l’application reste sur le serveur ; la session est stockée dans un cookie chiffré httpOnly. Les calculs se font dans ton navigateur. Données Strava affichées pour ton compte uniquement.')
    )
  );
}
