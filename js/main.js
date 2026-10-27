import { AuthError, getSession, loadCached, loadDetails, loadGear, loadZones, sync } from './api.js';
import { prepare } from './analytics.js';
import { enrich } from './enrich.js';
import { SPORTS } from './sports.js';
import { estimateHrMax, profile, saveSettings, state } from './state.js';
import { seg } from './ui.js';
import { $, $$, h, icon, toast } from './util.js';
import { activities } from './views/activities.js';
import { activityModal } from './views/activity.js';
import { dashboard } from './views/dashboard.js';
import { goals } from './views/goals.js';
import { insights } from './views/insights.js';
import { load } from './views/load.js';
import { mapView } from './views/map.js';
import { recap } from './views/recap.js';
import { recordsView } from './views/records.js';
import { settings } from './views/settings.js';

const ROUTES = {
  '': ['Tableau de bord', 'home', dashboard],
  activites: ['Activités', 'list', activities],
  bilans: ['Bilans', 'cal', recap],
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

const seenKey = 'stride.seen';
const wasConnected = () => {
  try { return localStorage.getItem(seenKey) === '1'; } catch { return false; }
};
const markConnected = (v) => {
  try { v ? localStorage.setItem(seenKey, '1') : localStorage.removeItem(seenKey); } catch {}
};

// ---------- Écrans d'accueil ----------
const AUTH_MESSAGES = {
  denied: 'Connexion Strava annulée.',
  scope: 'Autorise l’accès « Voir les données de toutes tes activités » : sans lui Stride ne peut pas lire tes sorties.',
  state: 'La vérification de sécurité a échoué, réessaie.',
  error: 'Erreur lors de la connexion à Strava, réessaie.',
};

function landing(authError) {
  const feat = (t, d) => h('div', { class: 'card' }, h('h3', null, t), h('p', null, d));
  app.replaceChildren(
    h('div', { class: 'welcome' },
      h('div', { class: 'welcome-in' },
        h('div', { class: 'hero' },
          h('div', { class: 'brand' }, h('img', { src: 'assets/icon.svg', alt: '' }), 'Stride'),
          h('h1', null, 'Comprends enfin ', h('em', null, 'ton entraînement'), '.'),
          h('p', null, 'Connecte Strava : forme et fatigue, vrais records par distance, niveau de course et allures d’entraînement, séance conseillée, heatmap, bilans et objectifs.'),
          authError && h('div', { class: 'callout bad', style: 'max-width:560px' }, AUTH_MESSAGES[authError] || AUTH_MESSAGES.error),
          h('div', { class: 'cta' }, h('a', { class: 'btn primary', href: '/api/login' }, 'Se connecter avec Strava')),
          h('p', { class: 'muted', style: 'font-size:12.5px' }, 'Lecture seule · tes données restent dans ton navigateur')
        ),
        h('div', { class: 'feat' },
          feat('Forme & séance conseillée', 'Fitness, fatigue, fraîcheur, et ce qu’il vaut mieux faire aujourd’hui avec les allures cibles.'),
          feat('Records réels & VDOT', 'Tes meilleurs temps sur 400 m → marathon, leur progression, et ton niveau de course.'),
          feat('Analyse de chaque sortie', 'Carte, allure, FC, zones, dérive cardiaque, kilomètre par kilomètre.'),
          feat('Bilans & objectifs', 'Résumé de semaine, mois ou année, et suivi de tes kilomètres.')
        )
      )
    )
  );
}

function setupScreen() {
  const code = (t) => h('code', null, t);
  app.replaceChildren(
    h('div', { class: 'welcome' },
      h('div', { class: 'welcome-in', style: 'max-width:680px' },
        h('div', { class: 'hero' }, h('div', { class: 'brand' }, h('img', { src: 'assets/icon.svg', alt: '' }), 'Stride'), h('h1', null, 'Dernière ', h('em', null, 'étape'), '.'), h('p', null, 'Le serveur n’a pas encore les clés Strava. Cela prend deux minutes.')),
        h('div', { class: 'card' },
          h('ol', { class: 'steps' },
            h('li', null, 'Ouvre ', h('a', { href: 'https://www.strava.com/settings/api', target: '_blank', rel: 'noopener' }, 'strava.com/settings/api'), ' et crée une application. « Authorization Callback Domain » : ', code(location.hostname), '.'),
            h('li', null, 'Ajoute ces variables d’environnement (fichier ', code('.env'), ' en local, ou réglages du projet sur Vercel) : ', code('STRAVA_CLIENT_ID'), ', ', code('STRAVA_CLIENT_SECRET'), ' et ', code('SESSION_SECRET'), ' (une chaîne aléatoire de 16 caractères minimum, par ex. ', code('openssl rand -hex 32'), ').'),
            h('li', null, 'Redémarre / redéploie, puis recharge cette page.')
          ),
          h('div', { class: 'cta', style: 'margin-top:16px' }, h('button', { class: 'btn primary', onclick: () => location.reload() }, 'Recharger'))
        )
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
          h('div', { class: 'who' }, h('div', { class: 'avatar' }, a && a.profile && a.profile.startsWith('http') ? h('img', { src: a.profile, alt: '', referrerpolicy: 'no-referrer' }) : (name || 'S')[0]), h('div', { style: 'font-weight:650' }, name || 'Athlète')),
          h('div', { class: 'sync', id: 'sync' }),
          h('div', { id: 'enrich' })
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
  updateStatus();
}

function renderFilter() {
  const present = ['run', 'ride', 'swim', 'walk'].filter((s) => state.all.some((a) => a.sport === s));
  const opts = [['all', 'Tout'], ...present.map((s) => [s, SPORTS[s].label.split(' ')[0]])];
  $('#filter').replaceChildren(opts.length > 2 ? seg(opts, state.sport, (v) => { state.sport = v; render(); }) : '');
}

function updateStatus() {
  const html = state.syncing ? `<span class="spin">${icon('refresh', 16)}</span> ${state.syncLabel}` : '';
  $$('#sync, #sync-top').forEach((el) => (el.innerHTML = html));
  const e = state.enrichment;
  const box = $('#enrich');
  if (!box) return;
  if (!e || !e.total || e.state === 'done' || !state.settings.enrich) return box.replaceChildren();
  const pct = Math.round((e.done / e.total) * 100);
  const label = e.state === 'waiting' ? 'Pause quota Strava…' : e.state === 'daily' ? 'Reprise demain (quota)' : e.state === 'paused' ? 'En pause' : 'Analyse approfondie';
  box.replaceChildren(
    h('div', { class: 'muted', style: 'font-size:12px;margin-bottom:4px' }, `${label} · ${e.done}/${e.total}`),
    h('div', { class: 'bar-track', style: 'height:6px' }, h('div', { class: 'bar-fill', style: `width:${pct}%` }))
  );
}

// ---------- Routage ----------
function render() {
  if (!viewEl) return;
  const def = ROUTES[baseRoute] || ROUTES[''];
  $('#title').textContent = def[0];
  document.title = `${def[0]} — Stride`;
  $$('[data-r]').forEach((a) => (a.dataset.r === baseRoute ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  renderFilter();
  viewEl.replaceChildren();
  if (!state.all.length) {
    viewEl.append(
      state.syncing
        ? h('div', { class: 'loading' }, h('span', { class: 'spin', html: icon('refresh', 28) }), state.syncLabel || 'Chargement…')
        : h('div', { class: 'card empty' }, 'Aucune activité trouvée sur ce compte Strava. Enregistre une sortie puis recharge.')
    );
    return;
  }
  try {
    def[2](viewEl, { resync, rerender: refresh });
  } catch (e) {
    console.error(e);
    viewEl.append(h('div', { class: 'card empty' }, 'Une erreur est survenue lors de l’affichage de cette page.'));
  }
}

function route() {
  const m = location.hash.replace(/^#\/?/, '').split('/');
  closeModal?.();
  closeModal = null;
  if (m[0] === 'activite' && m[1]) {
    if (!viewEl.childElementCount) render();
    closeModal = activityModal(m[1], () => (location.hash = `#/${baseRoute}`));
    return;
  }
  baseRoute = ROUTES[m[0]] ? m[0] : '';
  render();
  window.scrollTo(0, 0);
}

function refresh() {
  state.hrMaxAuto = estimateHrMax(state.all);
  prepare(state.all, profile());
  const hash = location.hash;
  shell();
  if (hash.startsWith('#/activite')) route();
  else render();
}

// ---------- Données ----------
async function resync(full = false) {
  if (state.syncing) return;
  state.syncing = true;
  state.syncLabel = 'Synchronisation…';
  updateStatus();
  try {
    if (full) {
      state.details = new Map();
      state.enrichment = null;
    }
    const rows = await sync({ full, onProgress: (n) => { state.syncLabel = `Synchronisation… ${n} activités`; updateStatus(); } });
    state.hrMaxAuto = estimateHrMax(rows);
    state.all = prepare(rows, profile());
    [state.gear, state.zones] = await Promise.all([loadGear(), loadZones()]);
    if (full) toast('Synchronisation complète terminée.');
  } catch (e) {
    if (e instanceof AuthError) {
      toast('Session expirée : reconnexion…');
      markConnected(true);
      setTimeout(() => location.replace('/api/login'), 900);
      return;
    }
    toast(e.message || 'Échec de la synchronisation.');
  } finally {
    state.syncing = false;
  }
  updateStatus();
  renderFilter();
  if (!closeModal) render();
  enrich(() => {
    updateStatus();
  }).then(() => {
    updateStatus();
    if (!closeModal && ['records', ''].includes(baseRoute)) render();
  });
}

async function start(session) {
  state.athlete = session.athlete;
  markConnected(true);
  const [rows, det] = await Promise.all([loadCached(), loadDetails()]);
  state.details = new Map(det.map((d) => [d.id, d]));
  state.hrMaxAuto = estimateHrMax(rows);
  state.all = prepare(rows, profile());
  shell();
  route();
  if (session.offline) return;
  resync();
}

async function boot() {
  saveSettings({});
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('/sw.js').catch(() => {});
  const params = new URLSearchParams(location.search);
  const authError = params.get('auth');
  if (authError) history.replaceState(null, '', location.pathname + location.hash);

  window.addEventListener('hashchange', () => viewEl && route());
  const session = await getSession();
  if (session.authenticated) return start(session);
  if (session.offline) {
    const rows = await loadCached();
    if (rows.length) return start({ athlete: null, offline: true });
    return landing('error');
  }
  if (!session.configured) return setupScreen();
  if (wasConnected() && !authError) {
    app.replaceChildren(h('div', { class: 'loading', style: 'height:100vh' }, h('span', { class: 'spin', html: icon('refresh', 28) }), 'Connexion à Strava…'));
    return location.replace('/api/login');
  }
  landing(authError);
}

boot();
