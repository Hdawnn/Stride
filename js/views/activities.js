import * as F from '../format.js';
import { TYPE_LABELS, typeLabel } from '../sports.js';
import { state, visible } from '../state.js';
import { activityItem, card, dot, empty, thumb } from '../ui.js';
import { fmtDate, h, icon } from '../util.js';

const PAGE = 50;
let q = { text: '', type: '', period: 'all', sort: 'date' };

const PERIODS = { all: 'Tout', 30: '30 jours', 90: '90 jours', 365: '12 mois' };
const SORTS = {
  date: ['Plus récentes', (a, b) => b.ts - a.ts],
  dist: ['Plus longues', (a, b) => b.dist - a.dist],
  time: ['Plus longues (durée)', (a, b) => b.moving - a.moving],
  elev: ['Plus de dénivelé', (a, b) => b.elev - a.elev],
  speed: ['Plus rapides', (a, b) => b.speed - a.speed],
  load: ['Plus intenses', (a, b) => (b.load || 0) - (a.load || 0)],
};

export function activities(root) {
  const acts = visible();
  const types = [...new Set(acts.map((a) => a.type))].sort();
  const list = h('div');
  const count = h('span', { class: 'muted' });

  const render = (limit = PAGE) => {
    const text = q.text.trim().toLowerCase();
    const since = q.period === 'all' ? 0 : Date.now() - Number(q.period) * 864e5;
    const rows = acts.filter((a) => a.ts >= since && (!q.type || (q.type === '__race' ? a.race : a.type === q.type)) && (!text || a.name.toLowerCase().includes(text))).sort(SORTS[q.sort][1]);
    const tot = rows.reduce((s, a) => s + a.dist, 0);
    count.textContent = `${rows.length} activité${rows.length > 1 ? 's' : ''} · ${F.dist(tot, 0)}`;
    if (!rows.length) return list.replaceChildren(empty('Aucune activité ne correspond aux filtres.'));
    const more = rows.length > limit && h('div', { class: 'more' }, h('button', { class: 'btn', onclick: () => render(limit + PAGE) }, `Afficher plus (${rows.length - limit})`));
    // Petit écran : liste à vignettes plutôt qu'un tableau trop large.
    if (narrow.matches) return list.replaceChildren(h('div', null, rows.slice(0, limit).map(activityItem)), more);
    const showHr = rows.some((a) => a.hr);
    const table = h('table', { class: 'acts' },
      h('thead', null, h('tr', null, h('th', null, 'Activité'), h('th', null, 'Distance'), h('th', null, 'Durée'), h('th', null, 'Allure / vitesse'), h('th', { class: 'hide-s' }, 'Dénivelé'), showHr && h('th', { class: 'hide-s' }, 'FC moy.'), h('th', { class: 'hide-s' }, 'Charge'))),
      h('tbody', null, rows.slice(0, limit).map((a) =>
        h('tr', { tabindex: 0, onclick: () => (location.hash = `#/activite/${a.id}`), onkeydown: (e) => e.key === 'Enter' && (location.hash = `#/activite/${a.id}`) },
          h('td', null, h('div', { style: 'display:flex;align-items:center;gap:12px;min-width:0' }, thumb(a) || h('span', { class: 'thumb' }, dot(a.sport)), h('div', { class: 'name' }, h('b', null, a.name, a.race && h('span', { class: 'pill good', style: 'margin-left:8px' }, 'Course')), h('span', null, `${fmtDate(a.ts, 'med')} · ${typeLabel(a.type)}`)))),
          h('td', null, a.dist ? F.dist(a.dist, 2) : '—'),
          h('td', null, F.clock(a.moving)),
          h('td', null, a.dist ? F.speed(a.speed, a.sport) : '—'),
          h('td', { class: 'hide-s' }, a.elev ? F.elev(a.elev) : '—'),
          showHr && h('td', { class: 'hide-s' }, a.hr ? `${Math.round(a.hr)} bpm` : '—'),
          h('td', { class: 'hide-s' }, Math.round(a.load || 0))
        )
      ))
    );
    list.replaceChildren(table, more);
  };
  const narrow = matchMedia('(max-width: 820px)');
  const onResize = () => (list.isConnected ? render() : narrow.removeEventListener('change', onResize));
  narrow.addEventListener('change', onResize);

  const sel = (opts, value, onChange, label) =>
    h('select', { 'aria-label': label, onchange: (e) => { onChange(e.target.value); render(); } }, opts.map(([v, l]) => h('option', { value: v, selected: v === value }, l)));

  root.append(
    card(null, null,
      h('div', { class: 'toolbar', style: 'margin-bottom:12px' },
        h('div', { class: 'grow', html: icon('search', 16) }, h('input', { type: 'search', placeholder: 'Rechercher une activité…', value: q.text, 'aria-label': 'Rechercher', oninput: (e) => { q.text = e.target.value; render(); } })),
        sel([['', 'Tous les types'], ...(acts.some((a) => a.race) ? [['__race', 'Compétitions']] : []), ...types.map((t) => [t, TYPE_LABELS[t] || t])], q.type, (v) => (q.type = v), 'Type'),
        sel(Object.entries(PERIODS), q.period, (v) => (q.period = v), 'Période'),
        sel(Object.entries(SORTS).map(([k, v]) => [k, v[0]]), q.sort, (v) => (q.sort = v), 'Tri')
      ),
      h('div', { style: 'margin-bottom:6px;font-size:13px' }, count),
      list
    )
  );
  render();
}
