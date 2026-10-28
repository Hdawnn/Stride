import { prepare } from '../analytics.js';
import { logout, rate, resetCache } from '../api.js';
import { cancelEnrich, enrich } from '../enrich.js';
import { profile, saveSettings, state } from '../state.js';
import { card } from '../ui.js';
import { exportCsv } from '../export.js';
import { HOW_TO, importButton, setImportMode } from '../import-ui.js';
import * as store from '../store.js';
import { fmtDate, h, put } from '../util.js';

export function settings(root, { resync, rerender }) {
  const s = state.settings;
  const p = profile();
  const num = (key, label, hint, placeholder, min = 0, max = 300) =>
    h('label', { class: 'field' }, label,
      h('input', { type: 'number', min, max, value: s[key] || '', placeholder, inputmode: 'numeric', onchange: (e) => { saveSettings({ [key]: Number(e.target.value) || 0 }); prepare(state.all, profile()); } }),
      h('small', null, hint));
  const select = (key, label, opts) =>
    h('label', { class: 'field' }, label,
      h('select', { onchange: (e) => { saveSettings({ [key]: e.target.value }); rerender(); } }, opts.map(([v, l]) => h('option', { value: v, selected: s[key] === v }, l))));

  const csv = () => exportCsv();

  const signOut = async (revoke) => {
    if (revoke && !confirm('Révoquer l’accès de Stride à ton compte Strava ? Tes réglages enregistrés sur cet appareil seront effacés et tu devras te reconnecter pour réutiliser le site.')) return;
    await logout(revoke);
    await resetCache();
    try {
      localStorage.removeItem('stride.seen');
      if (revoke) ['stride.settings', 'stride.ui', 'stride.import'].forEach((k) => localStorage.removeItem(k));
    } catch {}
    if (revoke) await store.metaSet('journal', null);
    location.href = './';
  };
  const quitImport = async () => {
    if (!confirm('Supprimer toutes les activités importées de cet appareil ? Tes notes de ressenti sont conservées.')) return;
    await resetCache();
    setImportMode(false);
    location.href = './';
  };
  const e = state.enrichment;
  put(root, 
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
    !state.imported && card('Analyse approfondie', 'Récupère le détail de chaque course (meilleurs efforts réels, VDOT) en tâche de fond, dans la limite des quotas Strava.',
      h('label', { style: 'display:flex;gap:16px;align-items:center;justify-content:space-between;font-weight:600;padding:6px 0' },
        'Activer l’analyse en arrière-plan',
        h('input', { type: 'checkbox', class: 'switch', checked: s.enrich, onchange: (ev) => { saveSettings({ enrich: ev.target.checked }); if (ev.target.checked) enrich(() => {}); else cancelEnrich(); rerender(); } })),
      e && e.total > 0 && h('p', { class: 'muted', style: 'margin-top:8px;font-size:13px' }, `${e.done} / ${e.total} courses analysées.`, e.state === 'daily' ? ' Quota quotidien atteint : reprise demain.' : '')),
    importCard(),
    installCard(),
    card('Données', `${state.all.length} activités en cache local dans ton navigateur${state.all.length ? `, la plus ancienne du ${fmtDate(Math.min(...state.all.map((a) => a.ts)))}` : ''}.`,
      h('div', { class: 'toolbar' },
        !state.imported && h('button', { class: 'btn', onclick: () => resync(true) }, 'Tout resynchroniser'),
        h('button', { class: 'btn', onclick: csv, disabled: !state.all.length }, 'Exporter en CSV'),
        state.imported
          ? h('button', { class: 'btn danger', onclick: quitImport }, 'Supprimer les données importées')
          : [h('button', { class: 'btn', onclick: () => signOut(false) }, 'Se déconnecter'), h('button', { class: 'btn danger', onclick: () => signOut(true) }, 'Déconnecter et révoquer l’accès Strava')]
      ),
      h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:12px' }, 'La synchronisation est incrémentale : seules les nouvelles activités sont demandées à Strava. « Tout resynchroniser » repart de zéro (utile après la suppression ou la modification d’anciennes activités).')
    ),
    !state.imported && card('Quota Strava', 'Strava limite le nombre de requêtes de lecture. Stride garde une réserve pour ton usage.',
      h('p', { style: 'font-size:14px' }, `${rate.u15} / ${rate.l15} sur 15 minutes · ${rate.uDay} / ${rate.lDay} aujourd’hui`)),
    card('À propos', null,
      h('p', { style: 'font-size:13.5px' }, 'Stride lit tes activités via l’API officielle Strava (lecture seule). Le secret de l’application reste sur le serveur ; la session est stockée dans un cookie chiffré httpOnly. Les calculs se font dans ton navigateur. Données Strava affichées pour ton compte uniquement.')
    )
  );
}

// Propose d'installer Stride comme application (si le navigateur le permet) ou explique comment le faire.
function importCard() {
  return card('Importer une archive Strava', state.imported ? 'Ajoute une archive plus récente : les activités déjà présentes sont conservées.' : 'Sans connexion à l’API : charge l’archive d’export de tes données Strava (activités uniquement, sans carte ni graphiques détaillés).',
    h('p', { class: 'muted', style: 'font-size:13px;margin-bottom:12px' }, HOW_TO),
    importButton({ label: 'Choisir une archive', onDone: () => setTimeout(() => location.reload(), 900) }));
}

function installCard() {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (standalone) return null;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const prompt = window.__installPrompt;
  if (!prompt && !ios) return null;
  return card('Installer l’application', 'Un accès direct depuis ton écran d’accueil, en plein écran et même hors ligne.',
    prompt
      ? h('button', { class: 'btn primary', type: 'button', onclick: async () => { prompt.prompt(); await prompt.userChoice; window.__installPrompt = null; } }, 'Installer Stride')
      : h('p', { style: 'font-size:14px' }, 'Dans Safari : touche Partager, puis « Sur l’écran d’accueil ».'));
}
