import { prepare } from './analytics.js';
import { tip } from './charts.js';
import { exportCsv } from './export.js';
import { openPalette } from './palette.js';
import { setPref } from './prefs.js';
import { SPORTS } from './sports.js';
import { estimateHrMax, profile, saveSettings, state } from './state.js';
import { animateCounts, seg, topo } from './ui.js';
import { $, $$, fmtDate, h, icon, typo } from './util.js';
import { activities } from './views/activities.js';
import { activityModal } from './views/activity.js';
import { dashboard } from './views/dashboard.js';
import { compare } from './views/compare.js';
import { gearView } from './views/gear.js';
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
  '': { label: 'Tableau de bord', short: 'Accueil', icon: 'home', group: 'Principal', view: dashboard, sub: () => cap(fmtDate(new Date(), 'full')) },
  activites: { label: 'Activités', icon: 'list', group: 'Principal', view: activities, sub: () => 'Toutes tes sorties, filtrables et détaillées' },
  bilans: { label: 'Bilans', icon: 'cal', group: 'Principal', view: recap, sub: () => 'Une semaine, un mois ou une année en un coup d’œil' },
  charge: { label: 'Charge', nofilter: true, icon: 'pulse', group: 'Analyse', view: load, sub: () => 'Forme, fatigue et fraîcheur au fil du temps' },
  records: { label: 'Records', icon: 'award', group: 'Analyse', view: recordsView, sub: () => 'Niveau de course, compétitions et meilleurs efforts' },
  niveau: { label: 'Mon niveau', short: 'Niveau', nofilter: true, icon: 'trend', group: 'Analyse', view: level, sub: () => 'Ton indice sur 100 par discipline, tes projections et des conseils' },
  analyses: { label: 'Analyses', icon: 'chart', group: 'Analyse', view: insights, sub: () => 'Régularité, tendances et matériel' },
  sante: { label: 'Santé et récup', short: 'Santé', nofilter: true, icon: 'shield', group: 'Suivi', view: healthView, sub: () => 'Risque de surcharge, signaux d’alerte et charge conseillée' },
  materiel: { label: 'Matériel', nofilter: true, icon: 'route', group: 'Suivi', view: gearView, sub: () => 'Usure et rotation de tes chaussures et de tes vélos' },
  comparer: { label: 'Comparer', icon: 'trend', group: 'Suivi', view: compare, sub: () => 'Deux périodes ou deux activités côte à côte' },
  objectifs: { label: 'Objectifs', nofilter: true, icon: 'target', group: 'Préparation', view: goals, sub: () => 'Ta prochaine course, ton plan et tes kilomètres' },
  outils: { label: 'Outils', nofilter: true, icon: 'calc', group: 'Préparation', view: tools, sub: () => 'Allures, équivalences et zones de fréquence' },
  reglages: { label: 'Réglages', nofilter: true, icon: 'sliders', group: 'Compte', view: settings, sub: () => 'Profil, affichage et données' },
  aide: { label: 'Aide', nofilter: true, icon: 'help', group: 'Compte', view: help, sub: () => 'Prise en main, glossaire, raccourcis et questions fréquentes' },
};
const PRIMARY = ['', 'activites', 'bilans', 'records'];

const app = $('#app');
let viewEl = null;
let closeModal = null;
let baseRoute = '';

const logo = () => h('div', { class: 'brand' }, h('img', { src: 'assets/icon.svg', alt: '' }), h('span', null, 'Stride'));

function landing() {
  const feat = (ic, t, d) => h('div', { class: 'card' }, h('div', { class: 'ficon', html: icon(ic, 22) }), h('h2', null, t), h('p', null, d));
  const trust = (ic, t) => h('span', { html: `${icon(ic, 15)}${t}` });
  app.replaceChildren(
    h('main', { class: 'welcome' },
      topo(4, 16),
      h('div', { class: 'welcome-in' },
        h('div', { class: 'hero' },
          logo(),
          h('span', { class: 'pill-eyebrow' }, h('span', { class: 'dot' }), 'Pour celles et ceux qui s’entraînent'),
          h('h1', { html: 'Comprends enfin <em>ton entraînement</em>.' }),
          h('p', null, 'Forme et fatigue, records, niveau de course, plan jusqu’à ta prochaine compétition, séance conseillée et bilans : importe l’archive de tes données Strava, tout est calculé dans ton navigateur.'),
          h('div', { class: 'cta' }, importButton({ primary: true, onDone: () => location.reload() })),
          h('p', { class: 'muted', style: 'max-width:560px;font-size:13px' }, HOW_TO),
          h('div', { class: 'trust' }, trust('lock', 'Aucun compte'), trust('shield', 'Données conservées dans ton navigateur'), trust('bolt', 'Analyses instantanées'))
        ),
        h('div', { class: 'feat' },
          feat('pulse', 'Forme & séance conseillée', 'Fitness, fatigue, fraîcheur, et ce qu’il vaut mieux faire aujourd’hui avec les allures cibles.'),
          feat('award', 'Records & niveau', 'Tes meilleures sorties, leur progression, ton VDOT et tes compétitions.'),
          feat('route', 'Comparaisons & matériel', 'Deux périodes ou deux sorties côte à côte, et l’usure de tes chaussures.'),
          feat('target', 'Plan de course & bilans', 'Un objectif, un plan semaine par semaine et des bilans de période.')
        )
      )
    )
  );
}

// ---------- Coque de l'application ----------
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || '');
const THEMES = ['auto', 'light', 'dark'];
const THEME_ICON = { auto: 'monitor', light: 'sun', dark: 'moon' };
const THEME_LABEL = { auto: 'Thème automatique', light: 'Thème clair', dark: 'Thème sombre' };

function cycleTheme() {
  saveSettings({ theme: THEMES[(THEMES.indexOf(state.settings.theme) + 1) % THEMES.length] });
  refresh();
}

function openSearch() {
  openPalette({
    pages: Object.entries(ROUTES).map(([k, v]) => ({ label: v.label, hash: `#/${k}` })),
    actions: [
      { label: 'Changer de thème (automatique, clair, sombre)', run: cycleTheme },
      { label: 'Exporter mes activités en CSV', run: () => exportCsv() },
      { label: 'Basculer entre kilomètres et miles', run: () => { saveSettings({ units: state.settings.units === 'metric' ? 'imperial' : 'metric' }); refresh(); } },
      { label: 'Afficher les raccourcis clavier', run: openShortcuts },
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
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Autres pages' },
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
    h('button', { class: 'skip', type: 'button', onclick: () => viewEl && viewEl.focus() }, 'Aller au contenu'),
    h('div', { class: 'shell' },
      h('aside', { class: 'side' },
        logo(),
        h('nav', { class: 'nav', 'aria-label': 'Navigation principale' }, groups.map((g) => [
          h('div', { class: 'nav-label' }, g),
          Object.entries(ROUTES).filter(([, r]) => r.group === g).map(([k, v]) => link(k, v)),
        ])),
        h('div', { class: 'side-foot' },
          h('div', { class: 'sync' }, h('span', { html: `${icon('check', 14)} Données importées` }))
        )
      ),
      h('div', { class: 'main' },
        h('header', { class: 'top' },
          h('div', { class: 'top-title' }, h('h1', { id: 'title' }), h('p', { class: 'sub', id: 'subtitle' })),
          h('div', { id: 'filter' }),
          h('button', { class: 'search-btn', type: 'button', onclick: openSearch, 'aria-label': 'Rechercher', html: `${icon('search', 16)}<span>Rechercher</span><span class="kbd">${isMac ? '⌘' : 'Ctrl'} K</span>` }),
          h('button', { class: 'icon-btn theme-btn', type: 'button', title: THEME_LABEL[state.settings.theme], 'aria-label': `${THEME_LABEL[state.settings.theme]} (changer)`, onclick: cycleTheme, html: icon(THEME_ICON[state.settings.theme] || 'monitor', 18) })),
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
  const opts = [['all', 'Tout'], ...present.map((s) => [s, SPORTS[s].label.split(' ')[0]])];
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
  box.replaceChildren(...(navigator.onLine ? [] : [h('div', { class: 'banner', role: 'status' }, 'Hors ligne : tu consultes les données enregistrées sur cet appareil.')]));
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
    viewEl.append(h('div', { class: 'card empty' }, 'Une erreur est survenue lors de l’affichage de cette page.'));
  }
  [...viewEl.children].slice(0, 14).forEach((c, i) => c.style.setProperty('--i', i));
  void viewEl.offsetWidth;
  viewEl.classList.add('enter');
  animateCounts(viewEl);
  typo(viewEl);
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

const GO = { d: '', a: 'activites', b: 'bilans', c: 'charge', n: 'niveau', p: 'sante', e: 'materiel', v: 'comparer', r: 'records', o: 'objectifs', u: 'outils', s: 'reglages', h: 'aide' };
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
  const box = h('div', { class: 'pal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Raccourcis clavier', tabindex: '-1', style: 'padding:22px 24px' },
    h('h2', { style: 'font-size:18px;letter-spacing:-.03em;margin-bottom:10px' }, 'Raccourcis clavier'),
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
