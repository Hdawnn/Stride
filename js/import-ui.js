// Strava export archive import: button shared by the landing page and Settings.
import { readArchive } from './importer.js';
import * as store from './store.js';
import { h } from './util.js';

// Adds the archive activities to the local cache without overwriting known ones.
export async function importFile(file) {
  const rows = await readArchive(file);
  const have = new Set((await store.all('activities')).map((a) => a.id));
  const fresh = rows.filter((r) => !have.has(r.id));
  if (fresh.length) await store.putMany('activities', fresh);
  return { added: fresh.length, total: rows.length };
}

export const HOW_TO = 'On strava.com: Settings › My Account › “Download or Delete Your Account” › “Request Your Archive”. Strava emails you a link (allow a few hours); then pick the downloaded ZIP file, or the activities.csv file inside it.';

export function importButton({ label = 'Import my Strava archive', primary = false, onDone }) {
  const msg = h('p', { class: 'muted', role: 'status', style: 'font-size:13px;min-height:18px;margin-top:8px' });
  const btn = h('button', { class: `btn${primary ? ' primary' : ''}`, type: 'button', onclick: () => input.click() }, label);
  const input = h('input', {
    type: 'file', accept: '.zip,.csv,application/zip,text/csv', hidden: true, 'aria-label': 'Strava archive (ZIP or activities.csv)',
    onchange: async () => {
      const file = input.files[0];
      input.value = '';
      if (!file) return;
      btn.disabled = true;
      msg.style.color = '';
      msg.textContent = 'Reading the archive…';
      try {
        const r = await importFile(file);
        msg.textContent = `${r.added} activit${r.added > 1 ? 'ies' : 'y'} imported${r.total > r.added ? ` (${r.total - r.added} already there)` : ''}.`;
        onDone && onDone(r);
      } catch (e) {
        msg.style.color = 'var(--bad-text)';
        msg.textContent = e.message || 'Import failed.';
        btn.disabled = false;
      }
    },
  });
  return h('div', null, btn, input, msg);
}
