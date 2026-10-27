import { AuthError, demo, getSession, loadCached, loadGear, sync } from './api.js';
import { prepare } from './analytics.js';
import { SPORTS } from './sports.js';
import { saveSettings, state } from './state.js';
import { seg } from './ui.js';
import { $, $$, h, icon, toast } from './util.js';
import { activities } from './views/activities.js';
import { activityModal } from './views/activity.js';
import { dashboard } from './views/dashboard.js';
import { goals } from './views/goals.js';
import { insights } from './views/insights.js';
import { load } from './views/load.js';
import { mapView } from './views/map.js';
import { recordsView } from './views/records.js';
import { settings } from './views/settings.js';

const ROUTES = {
  '': ['Tableau de bord', 'home', dashboard],
  activites: ['Activités', 'list', activities],
  charge: ['Charge', 'pulse', load],
  records: ['Records', 'award', recordsView],
  carte: ['Carte', 'map', mapView],
  objectifs: ['Objectifs', 'target', goals],
  analyses: ['Analyses', 'chart', insights],
  reglages: ['Réglages', 'sliders', settings],
};

const app = $('#app');
let viewEl = null;
let closeModal = null;
let baseRoute = '';

const modeKey = 'stride.mode';
const getMode = () => {
  try { return localStorage.getItem(modeKey); } catch { return null; }
};
const setMode = (m) => {
  try { m ? localStorage.setItem(modeKey, m) : localStorage.removeItem(modeKey); } catch {}
};

// ---------- Écran d'accueil ----------
function welcome(session, authError) {
  const msgs = {
    denied: 'Connexion Strava annulée.',
    scope: 'Autorise l’accès à « Voir les données de toutes tes activités » pour que Stride puisse lire tes sorties.',
    state: 'La vérification de sécurité a échoué, réessaie.',
    error: 'Erreur lors de la connexion à Strava, réessaie.',
  };
  const feat = (t, d) => h('div', { class: 'card' }, h('h3', null, t), h('p', null, d));
  app.replaceChildren(
    h('div', { class: 'welcome' },
      h('div', { class: 'welcome-in' },
        h('div', { class: 'hero' },
          h('div', { class: 'brand' }, h('img', { src: 'assets/icon.svg', alt: '' }), 'Stride'),
          h('h1', null, 'Comprends enfin ', h('em', null, 'ton entraînement'), '.'),
          h('p', null, 'Connecte Strava et obtiens ce que l’appli ne te montre pas : forme et fatigue, records, prédictions de course, heatmap, objectifs et analyses détaillées.'),
          authError && h('div', { class: 'callout bad', style: 'max-width:560px' }, msgs[authError] || msgs.error),
          h('div', { class: 'cta' },
            session.configured
              ? h('a', { class: 'btn primary', href: '/api/login' }, 'Se connecter avec Strava')
              : h('button', { class: 'btn primary', onclick: () => start('demo') }, 'Essayer la démo'),
            session.configured && h('button', { class: 'btn', onclick: () => start('demo') }, 'Essayer la démo')
          ),
          !session.configured && h('div', { class: 'note' }, 'Connexion Strava non configurée sur ce serveur. Renseigne ', h('code', null, 'STRAVA_CLIENT_ID'), ', ', h('code', null, 'STRAVA_CLIENT_SECRET'), ' et ', h('code', null, 'SESSION_SECRET'), ' (voir le README), ou explore avec des données de démonstration.')
        ),
        h('div', { class: 'feat' },
          feat('Forme & fatigue', 'Courbes fitness / fatigue / fraîcheur et conseil du jour pour savoir quand pousser et quand récupérer.'),
          feat('Records & prédictions', 'Tes meilleures performances et des temps estimés sur 5 km, 10 km, semi et marathon.'),
          feat('Cartes & heatmap', 'Tous tes tracés superposés, et le détail de chaque sortie avec profil d’allure, FC et altitude.'),
          feat('Objectifs', 'Suis tes kilomètres annuels et mensuels avec le rythme nécessaire pour y arriver.')
        ),
        h('p', { class: 'muted', style: 'text-align:center;font-size:12.5px' }, 'Lecture seule · tes données restent dans ton navigateur · compatible mobile')
      )
    )
  );
}

// ---------- Coque de l'application ----------
function shell() {
  const link = (key, [label, ic]) => h('a', { href: `#/${key}`, 'data-r': key, html: `${icon(ic)}<span>${label}</span>` });
  const entries = Object.entries(ROUTES);
  const a = state.athlete;
  const name = a ? [a.firstname, a.lastname].filter(Boolean).join(' ') : '';
  app.replaceChildren(
    h('div', { class: 'shell' },
      h('aside', { class: 'side' },
        h('div', { class: 'brand' }, h('img', { src: 'assets/icon.svg', alt: '' }), 'Stride'),
        h('nav', { class: 'nav', 'aria-label': 'Navigation principale' }, entries.map(([k, v]) => link(k, v))),
        h('div', { class: 'side-foot' },
          h('div', { class: 'who' }, h('div', { class: 'avatar' }, a && a.profile && a.profile.startsWith('http') ? h('img', { src: a.profile, alt: '', referrerpolicy: 'no-referrer' }) : (name || 'D')[0]), h('div', null, h('div', { style: 'font-weight:650' }, name || 'Mode démo'), state.mode === 'demo' && h('span', { class: 'badge' }, 'DÉMO'))),
          h('div', { class: 'sync', id: 'sync' })
        )
      ),
      h('div', { class: 'main' },
        h('header', { class: 'top' }, h('h1', { id: 'title' }), h('div', { id: 'filter' }), h('div', { class: 'sync', id: 'sync-top' })),
        h('main', { id: 'view', class: 'view', tabindex: '-1' })
      ),
      h('nav', { class: 'tabbar', 'aria-label': 'Navigation' }, entries.map(([k, v]) => link(k, v)))
    )
  );
  viewEl = $('#view');
  renderFilter();
  updateSync();
}

function renderFilter() {
  const present = Object.keys(SPORTS).filter((s) => state.all.some((a) => a.sport === s));
  const opts = [['all', 'Tout'], ...present.filter((s) => ['run', 'ride', 'swim', 'walk'].includes(s)).map((s) => [s, SPORTS[s].label.split(' ')[0]])];
  $('#filter').replaceChildren(opts.length > 2 ? seg(opts, state.sport, (v) => { state.sport = v; render(); }) : '');
}

function updateSync() {
  const html = state.syncing ? `<span class="spin">${icon('refresh', 16)}</span> ${state.syncLabel}` : '';
  $$('#sync, #sync-top').forEach((el) => (el.innerHTML = html));
}

// ---------- Routage ----------
function parse() {
  const m = location.hash.replace(/^#\/?/, '').split('/');
  return { name: m[0], arg: m[1] };
}

function render() {
  if (!viewEl) return;
  const name = baseRoute;
  const def = ROUTES[name] || ROUTES[''];
  const key = ROUTES[name] ? name : '';
  $('#title').textContent = def[0];
  document.title = `${def[0]} — Stride`;
  $$('[data-r]').forEach((a) => (a.dataset.r === key ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  renderFilter();
  viewEl.replaceChildren();
  if (!state.all.length && state.syncing) {
    viewEl.append(h('div', { class: 'loading' }, h('span', { class: 'spin', html: icon('refresh', 28) }), state.syncLabel || 'Chargement…'));
    return;
  }
  try {
    def[2](viewEl, { resync, rerender: () => { prepare(state.all, state.settings); shell(); route(); } });
  } catch (e) {
    console.error(e);
    viewEl.append(h('div', { class: 'card empty' }, 'Une erreur est survenue lors de l’affichage de cette page.'));
  }
}

function route() {
  const { name, arg } = parse();
  closeModal?.();
  closeModal = null;
  if (name === 'activite' && arg) {
    if (!viewEl.childElementCount) render();
    closeModal = activityModal(arg, () => (location.hash = `#/${baseRoute}`));
    return;
  }
  baseRoute = ROUTES[name] ? name : '';
  render();
  window.scrollTo(0, 0);
}

// ---------- Données ----------
async function resync(full = false) {
  if (state.mode !== 'strava' || state.syncing) return;
  state.syncing = true;
  state.syncLabel = 'Synchronisation…';
  updateSync();
  try {
    state.all = prepare(await sync({ full, onProgress: (n) => { state.syncLabel = `Synchronisation… ${n} activités`; updateSync(); } }), state.settings);
    state.gear = await loadGear();
    if (full) toast('Synchronisation complète terminée.');
  } catch (e) {
    if (e instanceof AuthError) {
      toast('Session expirée : reconnecte-toi.');
      setTimeout(() => location.reload(), 1200);
      return;
    }
    toast(e.message || 'Échec de la synchronisation.');
  } finally {
    state.syncing = false;
    updateSync();
    renderFilter();
    if (!closeModal) render();
  }
}

async function start(mode, session) {
  state.mode = mode;
  if (mode === 'demo') {
    setMode('demo');
    state.athlete = demo.athlete;
    state.gear = demo.gear;
    state.all = prepare(demo.activities(), state.settings);
  } else {
    state.athlete = session.athlete;
    state.all = prepare(await loadCached(), state.settings);
    state.gear = await loadGear().catch(() => ({}));
  }
  shell();
  route();
  if (mode === 'strava') resync();
}

async function boot() {
  saveSettings({});
  const params = new URLSearchParams(location.search);
  const authError = params.get('auth');
  if (authError) history.replaceState(null, '', location.pathname + location.hash);

  window.addEventListener('hashchange', () => viewEl && route());
  const session = await getSession();
  if (session.authenticated) {
    setMode('');
    return start('strava', session);
  }
  if (getMode() === 'demo' && !authError) return start('demo');
  welcome(session, authError);
}

boot();
