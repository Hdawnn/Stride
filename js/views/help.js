
import { GLOSSARY } from '../glossary.js';

import { card } from '../ui.js';
import { h, put } from '../util.js';

const kbd = (...keys) => keys.map((k) => h('span', { class: 'kbd' }, k));
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || '');

export const SHORTCUTS = [
  [[isMac ? '⌘' : 'Ctrl', 'K'], 'Open search and commands (or press /)'],
  [['?'], 'Show keyboard shortcuts'],
  [['g', 'd'], 'Go to dashboard'],
  [['g', 'a'], 'Go to activities'],
  [['g', 'b'], 'Go to reviews'],
  [['g', 'c'], 'Go to training load'],
  [['g', 'n'], 'Go to my level'],
  [['g', 'p'], 'Go to health and recovery'],
  [['g', 'v'], 'Go to comparison (versus)'],
  [['g', 'r'], 'Go to records'],
  [['g', 'o'], 'Go to goals'],
  [['g', 'u'], 'Go to tools'],
  [['g', 's'], 'Go to settings'],
  [['g', 'h'], 'Go to help'],
  [['←', '→'], 'Previous or next activity (inside an outing)'],
  [['Esc'], 'Close a window or the search'],
];

const FAQ = [
  ['How do I add my new outings?', 'Request a new archive from Strava and import it in Settings: existing activities are kept, only new ones are added.'],
  ['Why do my records differ from Strava’s?', 'The archive holds the totals of each outing. Stride records therefore cover whole outings, not segments inside them.'],
  ['Is my data sent anywhere?', 'No. Your browser reads the archive, stores the activities (IndexedDB) and does all the calculations.'],
  ['How do I adjust load or zones?', 'Enter your max HR, resting HR and, for cycling, your FTP in Settings. Without a value, Stride estimates max HR from your outings.'],
  ['How do I install Stride as an app?', 'Computer and Android: install icon in the address bar (or Settings). iPhone: Share › Add to Home Screen.'],
  ['How do I delete all my data?', 'Settings › Delete imported data. Clearing this site’s browsing data also removes notes and settings.'],
];

export function help(root) {
  const gl = Object.values(GLOSSARY);
  put(root, 
    card('Getting started', 'Three minutes to get the most out of Stride',
      h('ol', { class: 'steps' },
        h('li', null, h('b', null, 'Import your Strava archive. '), 'All your outings appear at once, with no account or sign-in.'),
        h('li', null, h('b', null, 'Set a race and goals. '), 'In Goals: date, distance and target time give a week-by-week plan; the dashboard’s suggested session follows it.'),
        h('li', null, h('b', null, 'Open an outing. '), 'Note how it felt and compare it with another.'),
        h('li', null, h('b', null, 'Use the keyboard. '), 'Ctrl/Cmd + K finds a page, an activity or an action.')
      )),
    card('Glossary', 'Technical terms used in Stride',
      h('div', { class: 'help-grid' }, gl.map(([t, d]) => h('div', { class: 'gl-item' }, h('b', null, t), h('p', null, d))))),
    card('Keyboard shortcuts', null,
      h('table', { class: 'sc-table' }, h('tbody', null, SHORTCUTS.map(([keys, d]) => h('tr', null, h('td', null, kbd(...keys)), h('td', null, d)))))),
    card('Frequently asked questions', null, FAQ.map(([q, a]) => h('details', { class: 'faq' }, h('summary', null, q), h('p', null, a)))),
    card('About', null,
      h('p', { style: 'font-size:14px' }, 'Stride analyses the export archive of your Strava data. Inter and Instrument Serif fonts (SIL OFL licence). Load, level (VDOT) and plan calculations are indicative estimates, not medical advice.'))
  );
}
