import { AuthError, getLastSync, getSession, loadCached, loadDetails, loadGear, loadZones, prepareCache, sync } from './api.js';
import { prepare } from './analytics.js';
import { tip } from './charts.js';
import { enrich } from './enrich.js';
import { exportCsv } from './export.js';
import { openPalette } from './palette.js';
import { setPref } from './prefs.js';
import { SPORTS } from './sports.js';
import { estimateHrMax, profile, saveSettings, state } from './state.js';
import { animateCounts, seg, topo } from './ui.js';
import { $, $$, fmtDate, h, icon, relTime, toast, typo } from './util.js';
import { activities } from './views/activities.js';
import { activityModal } from './views/activity.js';
import { dashboard } from './views/dashboard.js';
import { compare } from './views/compare.js';
import { gearView } from './views/gear.js';
import { goals } from './views/goals.js';
import { healthView } from './views/health.js';
import { importButton, importMode } from './import-ui.js';
import { loadJournal } from './journal.js';
import { help, SHORTCUTS } from './views/help.js';
import { insights } from './views/insights.js';
import { level } from './views/level.js';
import { load } from './views/load.js';
import { mapView } from './views/map.js';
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
  carte: { label: 'Carte', icon: 'map', group: 'Analyse', view: mapView, sub: () => 'Tous tes parcours superposés' },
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

const seenKey = 'stride.seen';
const wasConnected = () => {
  try { return localStorage.getItem(seenKey) === '1'; } catch { return false; }
};
const markConnected = (v) => {
  try { v ? localStorage.setItem(seenKey, '1') : localStorage.removeItem(seenKey); } catch {}
};

// Reconnexion automatique, au plus une fois par minute : évite une boucle infinie si Strava refuse l'accès en continu.
function autoLogin() {
  try {
    const last = Number(sessionStorage.getItem('stride.reauth') || 0);
    if (Date.now() - last < 60000) return false;
    sessionStorage.setItem('stride.reauth', String(Date.now()));
  } catch {}
  location.replace('/api/login');
  return true;
}

// ---------- Écrans d'accueil ----------
const AUTH_MESSAGES = {
  denied: 'Connexion Strava annulée.',
  scope: 'Autorise l’accès « Voir les données de toutes tes activités » : sans lui Stride ne peut pas lire tes sorties.',
  state: 'La vérification de sécurité a échoué, réessaie.',
  error: 'Erreur lors de la connexion à Strava, réessaie.',
};

const stravaCredit = () => h('a', { class: 'credit', href: 'https://www.strava.com', target: '_blank', rel: 'noopener' }, 'Powered by Strava');
const logo = () => h('div', { class: 'brand' }, h('img', { src: 'assets/icon.svg', alt: '' }), h('span', null, 'Stride'));

function landing(authError) {
  const feat = (ic, t, d) => h('div', { class: 'card' }, h('div', { class: 'ficon', html: icon(ic, 22) }), h('h2', null, t), h('p', null, d));
  const trust = (ic, t) => h('span', { html: `${icon(ic, 15)}${t}` });
  app.replaceChildren(
    h('main', { class: 'welcome' },
      topo(4, 16),
      h('div', { class: 'welcome-in' },
        h('div', { class: 'hero' },
          logo(),
          h('span', { class: 'pill-eyebrow' }, h('span', { class: 'dot' }), 'Pour celles et ceux qui s’entraînent avec Strava'),
          h('h1', { html: 'Comprends enfin <em>ton entraînement</em>.' }),
          h('p', null, 'Forme et fatigue, vrais records, niveau de course, plan jusqu’à ta prochaine compétition, séance conseillée, heatmap et bilans : tout ce que ton historique Strava peut te dire.'),
          authError && h('div', { class: 'callout bad', style: 'max-width:560px;text-align:left' }, AUTH_MESSAGES[authError] || AUTH_MESSAGES.error),
          h('div', { class: 'cta' }, h('a', { class: 'btn primary lg', href: '/api/login' }, 'Se connecter avec Strava')),
          h('div', { class: 'import-alt' }, h('p', { class: 'muted' }, 'Sans connexion : importe l’archive d’export de tes données Strava.'), importButton({ label: 'Importer mon archive', onDone: () => location.reload() })),
          h('div', { class: 'trust' }, trust('lock', 'Lecture seule'), trust('shield', 'Données conservées dans ton navigateur'), trust('bolt', 'Analyses instantanées'))
        ),
        h('div', { class: 'feat' },
          feat('pulse', 'Forme & séance conseillée', 'Fitness, fatigue, fraîcheur, et ce qu’il vaut mieux faire aujourd’hui avec les allures cibles.'),
          feat('award', 'Records réels & niveau', 'Tes meilleurs temps de 400 m au marathon, leur progression, ton VDOT et tes compétitions.'),
          feat('route', 'Analyse de chaque sortie', 'Carte synchronisée, allure ajustée au dénivelé, zones, dérive cardiaque, tours, parcours similaires.'),
          feat('target', 'Plan de course & bilans', 'Un objectif, un plan semaine par semaine, des bilans de période et le suivi de tes kilomètres.')
        ),
        h('p', { style: 'text-align:center' }, stravaCredit())
      )
    )
  );
}

function setupScreen() {
  const code = (t) => h('code', null, t);
  app.replaceChildren(
    h('main', { class: 'welcome' },
      topo(9, 14),
      h('div', { class: 'welcome-in', style: 'max-width:680px' },
        h('div', { class: 'hero' }, logo(), h('h1', { html: 'Dernière <em>étape</em>.', style: 'font-size:clamp(38px,6vw,56px)' }), h('p', null, 'Le serveur n’a pas encore les clés Strava. Cela prend deux minutes.')),
        h('div', { class: 'card' },
          h('ol', { class: 'steps' },
            h('li', null, 'Ouvre ', h('a', { href: 'https://www.strava.com/settings/api', target: '_blank', rel: 'noopener' }, 'strava.com/settings/api'), ' et crée une application. « Authorization Callback Domain » : ', code(location.hostname), '.'),
            h('li', null, 'Ajoute ces variables d’environnement (fichier ', code('.env'), ' en local, ou réglages du projet sur Vercel) : ', code('STRAVA_CLIENT_ID'), ', ', code('STRAVA_CLIENT_SECRET'), ' et ', code('SESSION_SECRET'), ' (une chaîne aléatoire de 16 caractères minimum, par ex. ', code('openssl rand -hex 32'), ').'),
            h('li', null, 'Redémarre / redéploie, puis recharge cette page.')
          ),
          h('div', { class: 'cta', style: 'margin-top:18px;display:flex' }, h('button', { class: 'btn primary', onclick: () => location.reload() }, 'Recharger'))
        ),
        h('div', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Ou sans connexion Strava'), h('p', { class: 'card-sub' }, 'Importe l’archive d’export de tes données Strava : tout reste dans ton navigateur.'), importButton({ label: 'Importer mon archive', onDone: () => location.reload() }))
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
      ...(state.imported ? [] : [{ label: 'Synchroniser maintenant', run: () => resync(false) }, { label: 'Tout resynchroniser depuis Strava', run: () => resync(true) }]),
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
  const a = state.athlete;
  const name = a ? [a.firstname, a.lastname].filter(Boolean).join(' ') : '';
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
          h('div', { class: 'who' }, h('div', { class: 'avatar' }, a && a.profile && a.profile.startsWith('http') ? h('img', { src: a.profile, alt: '', referrerpolicy: 'no-referrer' }) : (name || 'S')[0]), h('div', { class: 'name' }, name || 'Athlète')),
          h('div', { class: 'sync', id: 'sync', 'aria-live': 'polite' }),
          h('div', { id: 'enrich' }),
          stravaCredit()
        )
      ),
      h('div', { class: 'main' },
        h('header', { class: 'top' },
          h('div', { class: 'top-title' }, h('h1', { id: 'title' }), h('p', { class: 'sub', id: 'subtitle' })),
          h('div', { id: 'filter' }),
          h('button', { class: 'search-btn', type: 'button', onclick: openSearch, 'aria-label': 'Rechercher', html: `${icon('search', 16)}<span>Rechercher</span><span class="kbd">${isMac ? '⌘' : 'Ctrl'} K</span>` }),
          h('button', { class: 'icon-btn theme-btn', type: 'button', title: THEME_LABEL[state.settings.theme], 'aria-label': `${THEME_LABEL[state.settings.theme]} (changer)`, onclick: cycleTheme, html: icon(THEME_ICON[state.settings.theme] || 'monitor', 18) }),
          !state.imported && h('button', { class: 'icon-btn', id: 'refresh-btn', type: 'button', title: 'Synchroniser avec Strava', 'aria-label': 'Synchroniser avec Strava', onclick: () => resync(false), html: icon('refresh', 18) }),
          h('div', { class: 'sync', id: 'sync-top' })),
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
  updateStatus();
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

function updateStatus() {
  const html = state.imported ? `<span title="Activités importées depuis l’archive Strava">${icon('check', 14)} Données importées</span>` : state.syncing
    ? `<span class="spin">${icon('refresh', 16)}</span> ${state.syncLabel}`
    : state.lastSync ? `<span title="Dernière synchronisation avec Strava">${icon('check', 14)} Synchronisé ${relTime(state.lastSync)}</span>` : '';
  const side = $('#sync');
  if (side) side.innerHTML = html;
  const top = $('#sync-top');
  if (top) top.innerHTML = state.syncing ? html : '';
  const rb = $('#refresh-btn');
  if (rb) {
    rb.classList.toggle('busy', state.syncing);
    rb.title = state.lastSync ? `Synchroniser avec Strava (dernière synchro ${relTime(state.lastSync)})` : 'Synchroniser avec Strava';
  }
  const e = state.enrichment;
  const box = $('#enrich');
  if (!box) return;
  if (!e || !e.total || e.state === 'done' || !state.settings.enrich) return box.replaceChildren();
  const pct = Math.round((e.done / e.total) * 100);
  const label = e.state === 'waiting' ? 'Pause quota Strava…' : e.state === 'daily' ? 'Reprise demain (quota)' : e.state === 'paused' ? 'En pause' : 'Analyse approfondie';
  box.replaceChildren(
    h('div', { class: 'muted', style: 'font-size:12px;margin-bottom:5px' }, `${label} · ${e.done}/${e.total}`),
    h('div', { class: 'bar-track', style: 'height:5px' }, h('div', { class: 'bar-fill', style: `width:${pct}%` }))
  );
}

function updateBanner() {
  const box = $('#banner');
  if (!box) return;
  if (state.authExpired) box.replaceChildren(h('div', { class: 'banner bad', role: 'alert' }, 'Ta session Strava a expiré ou l’accès a été révoqué.', h('a', { class: 'btn sm primary', href: '/api/login' }, 'Se reconnecter')));
  else if (!navigator.onLine) box.replaceChildren(h('div', { class: 'banner', role: 'status' }, 'Hors ligne : tu consultes les données enregistrées sur cet appareil.'));
  else if (state.syncError) box.replaceChildren(h('div', { class: 'banner bad', role: 'alert' }, `Synchronisation impossible : ${state.syncError}`, h('button', { class: 'btn sm', onclick: () => resync(false) }, 'Réessayer')));
  else box.replaceChildren();
}

// ---------- Routage ----------
const sk = (height) => h('div', { class: 'sk', style: `height:${height}px;border-radius:20px` });

function loadingView() {
  return [
    h('div', { class: 'sync', style: 'justify-content:center', 'aria-live': 'polite', html: `<span class="spin">${icon('refresh', 16)}</span> ${state.syncLabel || 'Chargement…'}` }),
    sk(210),
    h('div', { class: 'grid cols-32' }, h('div', { class: 'stack' }, sk(130), sk(320), sk(280)), h('div', { class: 'stack' }, sk(300), sk(200), sk(160))),
  ];
}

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
  if (!state.all.length) {
    viewEl.append(
      ...(state.syncing
        ? loadingView()
        : [state.syncError
          ? h('div', { class: 'card empty' }, h('p', null, 'Impossible de récupérer tes activités pour le moment.'), h('p', { style: 'margin-top:14px' }, h('button', { class: 'btn primary', onclick: () => resync(false) }, 'Réessayer')))
          : h('div', { class: 'card empty' }, 'Aucune activité trouvée sur ce compte Strava. Enregistre une sortie puis recharge.')])
    );
    return;
  }
  try {
    def.view(viewEl, { resync, rerender: refresh });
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
// Empreinte des données affichées : sans changement, la fin d'une synchronisation ne redessine pas la page
// (le focus, la saisie en cours et le défilement restent en place).
const signature = (rows) => rows.reduce((s, a) => (s * 31 + (a.id % 99991) + a.dist + a.moving * 3 + a.name.length * 7) % 1e12, rows.length + profile().hrMax);

// Redessine la page, ou la marque à redessiner si une fiche d'activité la recouvre.
const redraw = () => (closeModal ? (dirty = true) : render());

function announceNew(known) {
  if (!known.size) return;
  const fresh = state.all.filter((a) => !known.has(a.id));
  const n = fresh.length;
  if (!n) return;
  toast(`${n} nouvelle${n > 1 ? 's' : ''} activité${n > 1 ? 's' : ''} synchronisée${n > 1 ? 's' : ''}`, 7000, { label: 'Voir', run: () => (location.hash = n === 1 ? `#/activite/${fresh[0].id}` : '#/activites') });
}

async function resync(full = false) {
  if (state.syncing || state.imported) return;
  state.syncing = true;
  state.syncError = '';
  state.syncLabel = 'Synchronisation…';
  updateStatus();
  updateBanner();
  const known = new Set(state.all.map((a) => a.id));
  const before = signature(state.all);
  let changed = full;
  try {
    let shown = false;
    const rows = await sync({
      full,
      onProgress: (n, part) => {
        state.syncLabel = `Synchronisation… ${n} activités`;
        updateStatus();
        // Premier lancement : on affiche les activités les plus récentes dès la première page reçue.
        if (!shown && !state.all.length && part && part.length) {
          shown = true;
          state.all = prepare([...part], profile());
          renderFilter();
          if (!closeModal) render();
        }
      },
    });
    if (full) {
      state.details = new Map();
      state.enrichment = null;
    }
    state.hrMaxAuto = estimateHrMax(rows);
    state.all = prepare(rows, profile());
    [state.gear, state.zones] = await Promise.all([loadGear(), loadZones()]);
    state.lastSync = Date.now();
    changed = changed || shown || signature(state.all) !== before;
    announceNew(known);
    if (full) toast('Synchronisation complète terminée.');
  } catch (e) {
    if (e instanceof AuthError) {
      markConnected(true);
      toast('Session expirée : reconnexion…');
      state.syncing = false;
      setTimeout(() => {
        if (!autoLogin()) {
          state.authExpired = true;
          updateBanner();
        }
      }, 900);
      return;
    }
    state.syncError = e.message || 'erreur inconnue';
  } finally {
    state.syncing = false;
  }
  updateStatus();
  updateBanner();
  renderFilter();
  if (changed || !state.all.length) redraw();
  if (state.syncError) return;
  const analysed = state.details.size;
  enrich(updateStatus).then(() => {
    updateStatus();
    if (state.enrichment && state.enrichment.state === 'auth') {
      state.authExpired = true;
      updateBanner();
    }
    if (state.details.size !== analysed && ['records', ''].includes(baseRoute)) redraw();
  });
}

async function start(session) {
  state.athlete = session.athlete;
  state.imported = Boolean(session.imported);
  if (!state.imported) markConnected(true);
  await prepareCache(session.athlete ? session.athlete.id : null);
  // demande au navigateur de ne pas purger le cache local (flux détaillés des sorties) quand l'espace manque
  navigator.storage?.persist?.().catch(() => {});
  const [rows, det] = await Promise.all([loadCached(), loadDetails()]);
  state.details = new Map(det.map((d) => [d.id, d]));
  state.lastSync = await getLastSync();
  state.journal = await loadJournal();
  state.hrMaxAuto = estimateHrMax(rows);
  state.all = prepare(rows, profile());
  shell();
  route();
  if (session.offline) return;
  resync();
}

const GO = { d: '', a: 'activites', b: 'bilans', c: 'charge', n: 'niveau', p: 'sante', e: 'materiel', v: 'comparer', r: 'records', m: 'carte', o: 'objectifs', u: 'outils', s: 'reglages', h: 'aide' };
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
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    // Retire les anciens service workers encore installés sous d'autres chemins.
    navigator.serviceWorker.getRegistrations().then((l) => l.forEach((r) => new URL(r.scope).pathname !== '/' && r.unregister())).catch(() => {});
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  const params = new URLSearchParams(location.search);
  const authError = params.get('auth');
  if (authError) history.replaceState(null, '', location.pathname + location.hash);

  window.addEventListener('hashchange', () => viewEl && route(true));
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    window.__installPrompt = e;
  });
  setInterval(() => viewEl && updateStatus(), 30000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && viewEl && !state.syncing && navigator.onLine && state.lastSync && Date.now() - state.lastSync > 10 * 60 * 1000) resync(false);
  });
  document.addEventListener('stride:journal', () => {
    if (closeModal) dirty = true;
  });
  window.addEventListener('online', () => {
    updateBanner();
    // retour du réseau : on rattrape la synchronisation ratée ou trop ancienne
    if (viewEl && !state.syncing && (state.syncError || Date.now() - state.lastSync > 5 * 60 * 1000)) resync(false);
  });
  window.addEventListener('offline', updateBanner);
  shortcuts();
  const session = await getSession();
  if (session.authenticated) return start(session);
  // données importées depuis l'archive Strava : l'application fonctionne sans connexion
  if (importMode() && (await loadCached()).length) return start({ athlete: null, offline: true, imported: true });
  if (session.offline) {
    const rows = await loadCached();
    if (rows.length) return start({ athlete: null, offline: true });
    return landing('error');
  }
  if (!session.configured) return setupScreen();
  if (wasConnected() && !authError) {
    app.replaceChildren(h('div', { class: 'loading', style: 'height:100vh' }, h('span', { class: 'spin', html: icon('refresh', 28) }), 'Connexion à Strava…'));
    if (autoLogin()) return;
  }
  landing(authError);
}

boot();
