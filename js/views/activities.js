import { exportCsv } from '../export.js';
import * as F from '../format.js';
import { pref, setPref } from '../prefs.js';
import { TYPE_LABELS, typeLabel } from '../sports.js';
import { visible } from '../state.js';
import { feelBadge } from '../journal-ui.js';
import { activityItem, card, dot, empty, thumb } from '../ui.js';
import { fmtDate, fold, h, icon, put } from '../util.js';

const PAGE = 50;
const q = { text: '', type: '', period: pref('actPeriod', 'all'), sort: pref('actSort', 'date'), dir: pref('actDir', 'desc') };

const PERIODS = [['all', 'Toute la période'], ['30', '30 derniers jours'], ['90', '90 derniers jours'], ['365', '12 derniers mois'], ['y0', 'Cette année'], ['y1', 'Année dernière']];
const SORTS = {
  date: ['Date', (a) => a.ts],
  dist: ['Distance', (a) => a.dist],
  time: ['Durée', (a) => a.moving],
  speed: ['Allure / vitesse', (a) => a.speed],
  elev: ['Dénivelé', (a) => a.elev],
  hr: ['FC moyenne', (a) => a.hr],
  load: ['Charge', (a) => a.load || 0],
};

function bounds() {
  const now = new Date();
  if (q.period === 'all') return [0, Infinity];
  if (q.period === 'y0') return [new Date(now.getFullYear(), 0, 1).getTime(), Infinity];
  if (q.period === 'y1') return [new Date(now.getFullYear() - 1, 0, 1).getTime(), new Date(now.getFullYear(), 0, 1).getTime()];
  return [Date.now() - Number(q.period) * 864e5, Infinity];
}

// Met en évidence la partie du nom qui correspond à la recherche.
function highlight(name) {
  const t = fold(q.text.trim());
  if (!t) return name;
  const f = fold(name);
  const i = f.length === name.length ? f.indexOf(t) : -1;
  return i < 0 ? name : [name.slice(0, i), h('mark', null, name.slice(i, i + t.length)), name.slice(i + t.length)];
}

export function activities(root) {
  const acts = visible();
  const types = [...new Set(acts.map((a) => a.type))].sort();
  // un type choisi avant de changer de sport peut ne plus exister : sans cette remise à zéro, la liste serait vide
  if (q.type === '__race' ? !acts.some((a) => a.race) : q.type && !types.includes(q.type)) q.type = '';
  const list = h('div');
  const summary = h('div', { class: 'sum-line' });
  let selSort, dirBtn;

  const filtered = () => {
    const text = fold(q.text.trim());
    const [from, to] = bounds();
    const f = SORTS[q.sort][1];
    const sign = q.dir === 'desc' ? 1 : -1;
    return acts
      .filter((a) => a.ts >= from && a.ts < to && (!q.type || (q.type === '__race' ? a.race : a.type === q.type)) && (!text || fold(`${a.name} ${typeLabel(a.type)}`).includes(text)))
      .sort((a, b) => (f(b) - f(a)) * sign || b.ts - a.ts);
  };

  const sortBy = (key) => {
    if (q.sort === key) q.dir = q.dir === 'desc' ? 'asc' : 'desc';
    else {
      q.sort = key;
      q.dir = 'desc';
    }
    setPref('actSort', q.sort);
    setPref('actDir', q.dir);
    if (selSort) selSort.value = q.sort;
    paintDir();
    render();
  };
  const paintDir = () => {
    if (!dirBtn) return;
    const t = q.dir === 'desc' ? 'Tri décroissant (cliquer pour inverser)' : 'Tri croissant (cliquer pour inverser)';
    dirBtn.innerHTML = icon(q.dir === 'desc' ? 'down' : 'up', 16);
    dirBtn.title = t;
    dirBtn.setAttribute('aria-label', t);
  };

  const render = (limit = PAGE, focusAt = -1) => {
    const rows = filtered();
    const tot = rows.reduce((s, a) => ({ d: s.d + a.dist, t: s.t + a.moving, e: s.e + a.elev }), { d: 0, t: 0, e: 0 });
    summary.replaceChildren(h('span', null, h('b', null, rows.length), ` activité${rows.length > 1 ? 's' : ''}`), h('span', null, h('b', null, F.dist(tot.d, 0))), h('span', null, h('b', null, F.hm(tot.t))), h('span', null, h('b', null, F.elev(tot.e)), ' de dénivelé'));
    if (!rows.length) {
      return list.replaceChildren(h('div', { class: 'empty' }, h('p', null, 'Aucune activité ne correspond à ces filtres.'), h('p', { style: 'margin-top:12px' }, h('button', { class: 'btn sm', type: 'button', onclick: reset }, 'Réinitialiser les filtres'))));
    }
    const more = rows.length <= limit ? null : h('div', { class: 'more' }, h('button', { class: 'btn', onclick: () => render(limit + PAGE, limit) }, `Afficher plus (${rows.length - limit})`));
    // Petit écran : liste à vignettes plutôt qu'un tableau trop large.
    // après « Afficher plus », le focus passe à la première ligne ajoutée (sinon il se perd avec le bouton remplacé)
    const paint = (...kids) => {
      list.replaceChildren(...kids.filter(Boolean));
      if (focusAt >= 0) list.querySelectorAll('tbody tr, .item')[focusAt]?.focus();
    };
    if (narrow.matches) return paint(h('div', null, rows.slice(0, limit).map(activityItem)), more);
    const showHr = rows.some((a) => a.hr);
    const th = (label, key, cls) => h('th', { class: `sortable ${cls || ''}`, tabindex: '0', 'aria-sort': q.sort === key ? (q.dir === 'desc' ? 'descending' : 'ascending') : null, title: `Trier par ${label.toLowerCase()}`, onclick: () => sortBy(key), onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), sortBy(key)) }, label);
    const table = h('table', { class: 'acts' },
      h('thead', null, h('tr', null, th('Activité', 'date'), th('Distance', 'dist'), th('Durée', 'time'), th('Allure / vitesse', 'speed'), th('Dénivelé', 'elev', 'hide-s'), showHr && th('FC moy.', 'hr', 'hide-s'), th('Charge', 'load', 'hide-s'))),
      h('tbody', null, rows.slice(0, limit).map((a) =>
        h('tr', { tabindex: 0, onclick: () => (location.hash = `#/activite/${a.id}`), onkeydown: (e) => e.key === 'Enter' && (location.hash = `#/activite/${a.id}`) },
          h('td', null, h('div', { style: 'display:flex;align-items:center;gap:12px;min-width:0' }, thumb(a) || h('span', { class: 'thumb' }, dot(a.sport)), h('div', { class: 'name' }, h('b', null, highlight(a.name), a.race && h('span', { class: 'pill good', style: 'margin-left:8px' }, 'Course'), feelBadge(a.id)), h('span', null, `${fmtDate(a.ts, 'med')} · ${typeLabel(a.type)}`)))),
          h('td', null, a.dist ? F.dist(a.dist, 2) : '—'),
          h('td', null, F.clock(a.moving)),
          h('td', null, a.dist ? F.speed(a.speed, a.sport) : '—'),
          h('td', { class: 'hide-s' }, a.elev ? F.elev(a.elev) : '—'),
          showHr && h('td', { class: 'hide-s' }, a.hr ? `${Math.round(a.hr)} bpm` : '—'),
          h('td', { class: 'hide-s' }, Math.round(a.load || 0))
        )
      ))
    );
    paint(table, more);
  };
  const narrow = matchMedia('(max-width: 820px)');
  const onResize = () => (list.isConnected ? render() : narrow.removeEventListener('change', onResize));
  narrow.addEventListener('change', onResize);

  const sel = (opts, value, onChange, label) => {
    const el = h('select', { 'aria-label': label, onchange: (e) => { onChange(e.target.value); render(); } }, opts.map(([v, l]) => h('option', { value: v, selected: v === value }, l)));
    return el;
  };
  const search = h('input', { type: 'search', placeholder: 'Rechercher une activité…', value: q.text, 'aria-label': 'Rechercher une activité', oninput: (e) => { q.text = e.target.value; render(); } });
  const typeSel = sel([['', 'Tous les types'], ...(acts.some((a) => a.race) ? [['__race', 'Compétitions']] : []), ...types.map((t) => [t, TYPE_LABELS[t] || t])], q.type, (v) => (q.type = v), 'Type');
  const periodSel = sel(PERIODS, q.period, (v) => { q.period = v; setPref('actPeriod', v); }, 'Période');
  selSort = sel(Object.entries(SORTS).map(([k, v]) => [k, v[0]]), q.sort, (v) => { q.sort = v; setPref('actSort', v); }, 'Trier par');
  dirBtn = h('button', { type: 'button', class: 'icon-btn', onclick: () => { q.dir = q.dir === 'desc' ? 'asc' : 'desc'; setPref('actDir', q.dir); paintDir(); render(); } });
  paintDir();
  const reset = () => {
    Object.assign(q, { text: '', type: '', period: 'all', sort: 'date', dir: 'desc' });
    ['actPeriod', 'actSort', 'actDir'].forEach((k) => setPref(k, undefined));
    search.value = '';
    typeSel.value = '';
    periodSel.value = 'all';
    selSort.value = 'date';
    paintDir();
    render();
  };

  put(root,
    card(null, null,
      h('div', { class: 'toolbar', style: 'margin-bottom:14px' },
        h('div', { class: 'grow', html: icon('search', 16) }, search),
        typeSel, periodSel, selSort, dirBtn,
        h('button', { class: 'btn', type: 'button', title: 'Exporter la sélection en CSV', onclick: () => exportCsv(filtered(), 'stride-selection.csv'), html: `${icon('download', 16)}<span>Exporter</span>` })),
      summary,
      list
    )
  );
  render();
}
