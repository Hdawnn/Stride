import { prepare } from '../analytics.js';
import { profile, saveSettings, state } from '../state.js';
import { card } from '../ui.js';
import { exportCsv } from '../export.js';
import { HOW_TO, importButton } from '../import-ui.js';
import * as store from '../store.js';
import { fmtDate, h, put } from '../util.js';

export function settings(root, { rerender }) {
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

  const wipe = async () => {
    if (!confirm('Supprimer toutes les activités importées de cet appareil ? Tes notes de ressenti sont conservées.')) return;
    await store.clear('activities');
    location.href = './';
  };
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
    importCard(),
    installCard(),
    card('Données', `${state.all.length} activités enregistrées dans ton navigateur${state.all.length ? `, la plus ancienne du ${fmtDate(Math.min(...state.all.map((a) => a.ts)))}` : ''}.`,
      h('div', { class: 'toolbar' },
        h('button', { class: 'btn', onclick: csv, disabled: !state.all.length }, 'Exporter en CSV'),
        h('button', { class: 'btn danger', onclick: wipe }, 'Supprimer les données importées'))
    ),
    card('À propos', null,
      h('p', { style: 'font-size:13.5px' }, 'Stride lit l’archive d’export de tes données Strava. Tout reste et se calcule dans ton navigateur : rien n’est envoyé à un serveur.')
    )
  );
}

// Propose d'installer Stride comme application (si le navigateur le permet) ou explique comment le faire.
function importCard() {
  return card('Importer une archive Strava', 'Pour ajouter tes nouvelles sorties : importe une archive plus récente, les activités déjà présentes sont conservées.',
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
