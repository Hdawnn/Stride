// Import de l'archive d'export Strava : bouton réutilisé sur l'accueil, l'écran de configuration et les Réglages.
import { SCHEMA } from './api.js';
import { readArchive } from './importer.js';
import * as store from './store.js';
import { h } from './util.js';

const KEY = 'stride.import';
export const importMode = () => {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
};
export const setImportMode = (on) => {
  try { on ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY); } catch {}
};

// Ajoute les activités de l'archive au cache local sans écraser celles déjà connues (l'API Strava est plus complète).
export async function importFile(file) {
  const rows = await readArchive(file);
  const have = new Set((await store.all('activities')).map((a) => a.id));
  const fresh = rows.filter((r) => !have.has(r.id));
  await store.metaSet('schema', SCHEMA);
  if (fresh.length) await store.putMany('activities', fresh);
  setImportMode(true);
  return { added: fresh.length, total: rows.length };
}

export const HOW_TO = 'Sur strava.com : Réglages › Mon compte › « Télécharger ou supprimer votre compte » › « Demander votre archive ». Strava t’envoie un e-mail avec un lien (quelques heures d’attente) ; choisis ensuite le fichier ZIP téléchargé, ou le fichier activities.csv qu’il contient.';

export function importButton({ label = 'Importer mon archive Strava', primary = false, onDone }) {
  const msg = h('p', { class: 'muted', role: 'status', style: 'font-size:13px;min-height:18px;margin-top:8px' });
  const btn = h('button', { class: `btn${primary ? ' primary' : ''}`, type: 'button', onclick: () => input.click() }, label);
  const input = h('input', {
    type: 'file', accept: '.zip,.csv,application/zip,text/csv', hidden: true, 'aria-label': 'Archive Strava (ZIP ou activities.csv)',
    onchange: async () => {
      const file = input.files[0];
      input.value = '';
      if (!file) return;
      btn.disabled = true;
      msg.style.color = '';
      msg.textContent = 'Lecture de l’archive…';
      try {
        const r = await importFile(file);
        msg.textContent = `${r.added} activité${r.added > 1 ? 's' : ''} importée${r.added > 1 ? 's' : ''}${r.total > r.added ? ` (${r.total - r.added} déjà présente${r.total - r.added > 1 ? 's' : ''})` : ''}.`;
        onDone && onDone(r);
      } catch (e) {
        msg.style.color = 'var(--bad-text)';
        msg.textContent = e.message || 'Import impossible.';
        btn.disabled = false;
      }
    },
  });
  return h('div', null, btn, input, msg);
}
