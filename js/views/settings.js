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
    if (!confirm('Delete all imported activities from this device? Your feeling notes are kept.')) return;
    await store.clear('activities');
    location.href = './';
  };
  put(root, 
    h('div', { class: 'grid cols-2' },
      card('Body profile', 'Refines training load and zones. Leave empty for automatic estimation.',
        h('div', { class: 'grid cols-2' },
          num('hrMax', 'Max HR (bpm)', state.hrMaxAuto ? `Estimated from your outings: ${state.hrMaxAuto}` : 'E.g. 220 − age, or a measured value', `auto (${p.hrMax})`, 120, 230),
          num('hrRest', 'Resting HR (bpm)', 'On waking, at rest', `auto (${p.hrRest})`, 30, 100),
          num('ftp', 'Cycling FTP (W)', 'Optional: cycling load from power', '—', 0, 600)
        )),
      card('Display', null,
        h('div', { class: 'grid cols-2' },
          select('units', 'Units', [['metric', 'Metric (km, m)'], ['imperial', 'Imperial (mi, ft)']]),
          select('theme', 'Theme', [['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']])
        ))
    ),
    importCard(),
    installCard(),
    card('Data', `${state.all.length} activities saved in your browser${state.all.length ? `, the oldest from ${fmtDate(Math.min(...state.all.map((a) => a.ts)))}` : ''}.`,
      h('div', { class: 'toolbar' },
        h('button', { class: 'btn', onclick: csv, disabled: !state.all.length }, 'Export as CSV'),
        h('button', { class: 'btn danger', onclick: wipe }, 'Delete imported data'))
    ),
    card('About', null,
      h('p', { style: 'font-size:13.5px' }, 'Stride reads the export archive of your Strava data. Everything stays and is computed in your browser: nothing is sent to a server.')
    )
  );
}

// Propose d'installer Stride comme application (si le navigateur le permet) ou explique comment le faire.
function importCard() {
  return card('Import a Strava archive', 'To add your new outings, import a more recent archive; existing activities are kept.',
    h('p', { class: 'muted', style: 'font-size:13px;margin-bottom:12px' }, HOW_TO),
    importButton({ label: 'Choose an archive', onDone: () => setTimeout(() => location.reload(), 900) }));
}

function installCard() {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (standalone) return null;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const prompt = window.__installPrompt;
  if (!prompt && !ios) return null;
  return card('Install the app', 'Direct access from your home screen, full screen and even offline.',
    prompt
      ? h('button', { class: 'btn primary', type: 'button', onclick: async () => { prompt.prompt(); await prompt.userChoice; window.__installPrompt = null; } }, 'Install Stride')
      : h('p', { style: 'font-size:14px' }, 'In Safari: tap Share, then “Add to Home Screen”.'));
}
