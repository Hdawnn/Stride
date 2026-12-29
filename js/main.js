import { prepare } from './analytics.js';
import { tip } from './charts.js';
import { exportCsv } from './export.js';
import { openPalette } from './palette.js';
import { setPref } from './prefs.js';
import { SPORTS } from './sports.js';
import { estimateHrMax, profile, saveSettings, state } from './state.js';
import { animateCounts, seg, topo } from './ui.js';
import { $, $$, fmtDate, h, icon } from './util.js';
import { activities } from './views/activities.js';
import { activityModal } from './views/activity.js';
import { dashboard } from './views/dashboard.js';
import { compare } from './views/compare.js';
import { goals } from './views/goals.js';
import { healthView } from './views/health.js';
import { HOW_TO, importButton } from './import-ui.js';
import { loadJournal } from './journal.js';
import * as store from './store.js';
import { help, SHORTCUTS } from './views/help.js';
import { insights } from './views/insights.js';
import { level } from './views/level.js';
import { load } from './views/load.js';
import { recap } from './views/recap.js';
import { recordsView } from './views/records.js';
import { settings } from './views/settings.js';
import { tools } from './views/tools.js';

const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const ROUTES = {
  '': { label: 'Dashboard', short: 'Home', icon: 'home', group: 'Main', view: dashboard, sub: () => cap(fmtDate(new Date(), 'full')) },
  activites: { label: 'Activities', icon: 'list', group: 'Main', view: activities, sub: () => 'All your outings, filterable and detailed' },
  bilans: { label: 'Reviews', icon: 'cal', group: 'Main', view: recap, sub: () => 'A week, a month or a year at a glance' },
  charge: { label: 'Load', nofilter: true, icon: 'pulse', group: 'Analysis', view: load, sub: () => 'Fitness, fatigue and form over time' },
  records: { label: 'Records', icon: 'award', group: 'Analysis', view: recordsView, sub: () => 'Running level, races and best efforts' },
  niveau: { label: 'My level', short: 'Level', nofilter: true, icon: 'trend', group: 'Analysis', view: level, sub: () => 'Your score out of 100 per discipline, projections and advice' },
  analyses: { label: 'Insights', icon: 'chart', group: 'Analysis', view: insights, sub: () => 'Consistency and trends' },
  sante: { label: 'Health & recovery', short: 'Health', nofilter: true, icon: 'shield', group: 'Tracking', view: healthView, sub: () => 'Overload risk, warning signs and advised load' },
  comparer: { label: 'Compare', icon: 'trend', group: 'Tracking', view: compare, sub: () => 'Two periods or two activities side by side' },
  objectifs: { label: 'Goals', nofilter: true, icon: 'target', group: 'Planning', view: goals, sub: () => 'Your next race, your plan and your mileage' },
  outils: { label: 'Tools', nofilter: true, icon: 'calc', group: 'Planning', view: tools, sub: () => 'Paces, equivalents and heart rate zones' },
  reglages: { label: 'Settings', nofilter: true, icon: 'sliders', group: 'Account', view: settings, sub: () => 'Profile, display and data' },
  aide: { label: 'Help', nofilter: true, icon: 'help', group: 'Account', view: help, sub: () => 'Getting started, glossary, shortcuts and FAQ' },
};
const PRIMARY = ['', 'activites', 'bilans', 'records'];

const app = $('#app');
let viewEl = null;
let closeModal = null;
let baseRoute = '';

const logo = () => h('div', { class: 'brand' }, h('img', { src: 'assets/icon.svg', alt: '' }), h('span', null, 'Stride'));

function landing() {
  app.replaceChildren(
    h('main', { class: 'welcome' },
      topo(4, 16),
      h('div', { class: 'welcome-in' },
        h('div', { class: 'hero' },
          logo(),
          h('h1', { html: 'Understand <em>your training</em>.' }),
          h('div', { class: 'cta' }, importButton({ primary: true, onDone: () => location.reload() })),
          h('details', { class: 'muted', style: 'max-width:520px;font-size:13px' }, h('summary', null, 'How do I get my archive?'), h('p', { style: 'margin-top:8px' }, HOW_TO))
        )
      )
    )
  );
}

// ---------- Coque de l'application ----------
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || '');
const THEMES = ['auto', 'light', 'dark'];
const THEME_ICON = { auto: 'monitor', light: 'sun', dark: 'moon' };
const THEME_LABEL = { auto: 'Automatic theme', light: 'Light theme', dark: 'Dark theme' };

function cycleTheme() {
  saveSettings({ theme: THEMES[(THEMES.indexOf(state.settings.theme) + 1) % THEMES.length] });
  refresh();
}

function openSearch() {
  openPalette({
    pages: Object.entries(ROUTES).map(([k, v]) => ({ label: v.label, hash: `#/${k}` })),
    actions: [
      { label: 'Change theme (auto, light, dark)', run: cycleTheme },
      { label: 'Export my activities as CSV', run: () => exportCsv() },
      { label: 'Switch between kilometres and miles', run: () => { saveSettings({ units: state.settings.units === 'metric' ? 'imperial' : 'metric' }); refresh(); } },
      { label: 'Show keyboard shortcuts', run: openShortcuts },
    ],
  });
}

// Feuille « Plus » (mobile) : les pages hors barre principale.
function openSheet() {
  const prev = document.activeElement;
  const close = () => {
    document.removeEventListener('keydown', onKey);
    back.remove();
    sheet.remove();
    if (prev && prev.isConnected) prev.focus();
  };
  const onKey = (e) => e.key === 'Escape' && close();
  const back = h('div', { class: 'sheet-back', onclick: close });
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Other pages' },
    h('div', { class: 'grab' }),
    h('div', { class: 'sheet-grid' }, [...Object.entries(ROUTES).filter(([k]) => !PRIMARY.includes(k)).map(([k, v]) =>
      h('a', { href: `#/${k}`, 'aria-current': baseRoute === k ? 'page' : null, onclick: close, html: `${icon(v.icon, 22)}<span>${v.label}</span>` }))]));
  document.addEventListener('keydown', onKey);
  document.body.append(back, sheet);
  sheet.querySelector('a').focus();
}

function shell() {
  const link = (key, v, short) => h('a', { href: `#/${key}`, 'data-r': key, title: v.label, html: `${icon(v.icon, short ? 22 : 19)}<span>${short ? v.short || v.label : v.label}</span>` });
  const groups = [...new Set(Object.values(ROUTES).map((r) => r.group))];
  app.replaceChildren(
    h('button', { class: 'skip', type: 'button', onclick: () => viewEl && viewEl.focus() }, 'Skip to content'),
    h('div', { class: 'shell' },
      h('aside', { class: 'side' },
        logo(),
        h('nav', { class: 'nav', 'aria-label': 'Main navigation' }, groups.map((g) => [
          h('div', { class: 'nav-label' }, g),
          Object.entries(ROUTES).filter(([, r]) => r.group === g).map(([k, v]) => link(k, v)),
        ])),
        h('div', { class: 'side-foot' },
          h('div', { class: 'sync' }, h('span', { html: `${icon('check', 14)} Data imported` }))
        )
      ),
      h('div', { class: 'main' },
        h('header', { class: 'top' },
          h('div', { class: 'top-title' }, h('h1', { id: 'title' }), h('p', { class: 'sub', id: 'subtitle' })),
          h('div', { id: 'filter' }),
          h('button', { class: 'search-btn', type: 'button', onclick: openSearch, 'aria-label': 'Search', html: `${icon('search', 16)}<span>Search</span><span class="kbd">${isMac ? '⌘' : 'Ctrl'} K</span>` }),
          h('button', { class: 'icon-btn theme-btn', type: 'button', title: THEME_LABEL[state.settings.theme], 'aria-label': `${THEME_LABEL[state.settings.theme]} (change)`, onclick: cycleTheme, html: icon(THEME_ICON[state.settings.theme] || 'monitor', 18) })),
        h('div', { id: 'banner' }),
        h('main', { id: 'view', class: 'view', tabindex: '-1' })
      ),
      h('nav', { class: 'tabbar', 'aria-label': 'Navigation' },
        PRIMARY.map((k) => link(k, ROUTES[k], true)),
        h('button', { type: 'button', id: 'more-btn', 'aria-haspopup': 'dialog', onclick: openSheet, html: `${icon('more', 22)}<span>Plus</span>` }))
    )
  );
  viewEl = $('#view');
  // hauteur de la barre du haut : les en-têtes de tableau collants se placent juste dessous
  const top = $('.top');
  if ('ResizeObserver' in window) new ResizeObserver(() => document.documentElement.style.setProperty('--top-h', `${top.offsetHeight}px`)).observe(top);
  renderFilter();
  updateBanner();
}

function renderFilter() {
  const present = ['run', 'ride', 'swim', 'walk', 'other'].filter((s) => state.all.some((a) => a.sport === s));
  const opts = [['all', 'All'], ...present.map((s) => [s, SPORTS[s].label.split(' ')[0]])];
  if (state.sport !== 'all' && !present.includes(state.sport)) state.sport = 'all';
  const box = $('#filter');
  if (opts.length <= 2 || (ROUTES[baseRoute] || ROUTES['']).nofilter) return box.replaceChildren();
  const key = opts.map(([v]) => v).join('|');
  const cur = box.firstChild;
  if (cur && cur.dataset.key === key) return cur.set(state.sport);
  box.replaceChildren(seg(opts, state.sport, (v) => { state.sport = v; setPref('sport', v); render(); }));
}

function updateBanner() {
  const box = $('#banner');
  if (!box) return;
  box.replaceChildren(...(navigator.onLine ? [] : [h('div', { class: 'banner', role: 'status' }, 'Offline: you are viewing the data saved on this device.')]));
}

// ---------- Routage ----------
// Vrai quand les données ont changé pendant qu'une fiche d'activité masquait la page.
let dirty = false;

function render() {
  if (!viewEl) return;
  dirty = false;
  tip.hide();
  const def = ROUTES[baseRoute] || ROUTES[''];
  $('#title').textContent = def.label;
  $('#subtitle').textContent = def.sub();
  document.title = `${def.label} — Stride`;
  $$('[data-r]').forEach((a) => (a.dataset.r === baseRoute ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const more = $('#more-btn');
  if (more) (PRIMARY.includes(baseRoute) ? more.removeAttribute('aria-current') : more.setAttribute('aria-current', 'true'));
  renderFilter();
  viewEl.replaceChildren();
  viewEl.classList.remove('enter');
  try {
    def.view(viewEl, { rerender: refresh });
  } catch (e) {
    console.error(e);
    viewEl.append(h('div', { class: 'card empty' }, 'Something went wrong while displaying this page.'));
  }
  [...viewEl.children].slice(0, 14).forEach((c, i) => c.style.setProperty('--i', i));
  void viewEl.offsetWidth;
  viewEl.classList.add('enter');
  animateCounts(viewEl);
}

function route(focus = false) {
  const m = location.hash.replace(/^#\/?/, '').split('/');
  const wasOpen = Boolean(closeModal);
  closeModal?.();
  closeModal = null;
  if (m[0] === 'activite' && m[1]) {
    if (!viewEl.childElementCount) render();
    closeModal = activityModal(m[1], () => (location.hash = `#/${baseRoute}`));
    return;
  }
  const next = ROUTES[m[0]] ? m[0] : '';
  // Fermeture d'une fiche : la page dessous est conservée telle quelle (défilement, recherche, filtres).
  if (wasOpen && next === baseRoute && !dirty && viewEl.childElementCount) return;
  baseRoute = next;
  render();
  window.scrollTo(0, 0);
  if (focus) viewEl.focus({ preventScroll: true });
}

const FOCUSABLE = 'input,select,textarea,button,a[href],[tabindex]';

// Reconstruit l'interface (thème, unités…) en rendant le focus au même contrôle : indispensable au clavier.
function refresh() {
  state.hrMaxAuto = estimateHrMax(state.all);
  prepare(state.all, profile());
  const hash = location.hash;
  const active = document.activeElement;
  const idx = viewEl && active && viewEl.contains(active) ? [...viewEl.querySelectorAll(FOCUSABLE)].indexOf(active) : -1;
  shell();
  if (hash.startsWith('#/activite')) route();
  else render();
  if (idx >= 0) [...viewEl.querySelectorAll(FOCUSABLE)][idx]?.focus({ preventScroll: true });
}

// ---------- Données ----------
async function start(rows) {
  navigator.storage?.persist?.().catch(() => {});
  state.journal = await loadJournal();
  state.hrMaxAuto = estimateHrMax(rows);
  state.all = prepare(rows, profile());
  shell();
  route();
}

const GO = { d: '', a: 'activites', b: 'bilans', c: 'charge', n: 'niveau', p: 'sante', v: 'comparer', r: 'records', o: 'objectifs', u: 'outils', s: 'reglages', h: 'aide' };
let goPending = 0;

let shortcutsOpen = false;

function openShortcuts() {
  if (shortcutsOpen) return;
  shortcutsOpen = true;
  const prev = document.activeElement;
  const close = () => {
    shortcutsOpen = false;
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('hashchange', close);
    back.remove();
    if (prev && prev.isConnected) prev.focus();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };
  const box = h('div', { class: 'pal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Keyboard shortcuts', tabindex: '-1', style: 'padding:22px 24px' },
    h('h2', { style: 'font-size:18px;letter-spacing:-.03em;margin-bottom:10px' }, 'Keyboard shortcuts'),
    h('table', { class: 'sc-table' }, h('tbody', null, SHORTCUTS.map(([keys, d]) => h('tr', null, h('td', null, keys.map((k) => h('span', { class: 'kbd' }, k))), h('td', null, d))))));
  const back = h('div', { class: 'pal-back', onclick: (e) => e.target === back && close() }, box);
  document.addEventListener('keydown', onKey, true);
  window.addEventListener('hashchange', close);
  document.body.append(back);
  box.focus();
}

function shortcuts() {
  document.addEventListener('keydown', (e) => {
    // la saisie automatique du navigateur envoie parfois des événements sans touche
    const key = typeof e.key === 'string' ? e.key : '';
    if (!viewEl || !key) return;
    const typing = e.target.closest && e.target.closest('input,select,textarea,[contenteditable]');
    if ((e.ctrlKey || e.metaKey) && key.toLowerCase() === 'k') {
      e.preventDefault();
      openSearch();
    } else if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (key === '/') {
        e.preventDefault();
        openSearch();
      } else if (key === '?') {
        e.preventDefault();
        openShortcuts();
      } else if (goPending && Date.now() - goPending < 1200) {
        goPending = 0;
        const target = GO[key.toLowerCase()];
        if (target !== undefined) {
          e.preventDefault();
          location.hash = `#/${target}`;
        }
      } else if (key === 'g') {
        goPending = Date.now();
      }
    }
  });
  window.addEventListener('scroll', () => $('.top')?.classList.toggle('stuck', window.scrollY > 6), { passive: true });
}

async function boot() {
  saveSettings({});
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
  window.addEventListener('hashchange', () => viewEl && route(true));
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    window.__installPrompt = e;
  });
  document.addEventListener('stride:journal', () => {
    if (closeModal) dirty = true;
  });
  window.addEventListener('online', updateBanner);
  window.addEventListener('offline', updateBanner);
  shortcuts();
  const rows = await store.all('activities');
  if (rows.length) return start(rows);
  landing();
}

boot();
