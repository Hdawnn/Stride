// Comparer : deux périodes (courbes cumulées et indicateurs) ou deux activités côte à côte.
import { lineChart } from '../charts.js';
import { compareActivities, cumulative, presets, summarize } from '../compare.js';
import * as F from '../format.js';
import { visible } from '../state.js';
import { card, delta, empty, seg } from '../ui.js';
import { fmtDate, h, put } from '../util.js';

const COLOR = { a: '#fc4c02', b: '#2f80ed' };
let mode = 'periods';

const tag = (c, text) => h('span', { style: 'display:inline-flex;align-items:center;gap:6px' }, h('span', { class: 'dot', style: `background:${c}` }), text);
const pct = (a, b) => (b > 0 ? ((a - b) / b) * 100 : null);
const sign = (v) => `${v >= 0 ? '+' : '−'}${F.num(Math.abs(v), 0)} %`;

export function compare(root) {
  const acts = visible();
  if (acts.length < 2) return put(root, card('Compare', null, empty('You need at least two activities to compare.')));
  const pre = location.hash.split('/')[2];
  if (pre) mode = 'acts';
  const holder = h('div', { class: 'stack' });
  const draw = () => holder.replaceChildren(...[mode === 'periods' ? periods(acts) : activitiesMode(acts, pre)].flat());
  put(root, h('div', { class: 'toolbar' }, seg([['periods', 'Two periods'], ['acts', 'Two activities']], mode, (v) => { mode = v; draw(); })), holder);
  draw();
}

// ---------- Périodes ----------
function periods(acts) {
  const list = presets(new Date());
  let key = 'month';
  const custom = { a: [null, null], b: [null, null] };
  const out = h('div', { class: 'stack' });
  const sel = h('select', { 'aria-label': 'Comparison', onchange: (e) => { key = e.target.value; paintCustom(); show(); } },
    [...list.map(([k, l]) => h('option', { value: k }, l)), h('option', { value: 'custom' }, 'Custom…')]);
  sel.value = key;
  const inputs = ['a', 'b'].map((w) => [0, 1].map((i) => h('input', { type: 'date', 'aria-label': `${w === 'a' ? 'Period A' : 'Period B'} ${i ? 'fin' : 'start'}`, onchange: (e) => { custom[w][i] = e.target.value; show(); } })));
  const customBox = h('div', { class: 'grid cols-2', style: 'margin-top:12px' },
    h('div', { class: 'field' }, tag(COLOR.a, 'Period A'), h('div', { class: 'toolbar' }, inputs[0][0], '→', inputs[0][1])),
    h('div', { class: 'field' }, tag(COLOR.b, 'Period B'), h('div', { class: 'toolbar' }, inputs[1][0], '→', inputs[1][1])));
  const paintCustom = () => { customBox.style.display = key === 'custom' ? '' : 'none'; };
  paintCustom();

  const range = () => {
    if (key !== 'custom') {
      const [, , a, b] = list.find(([k]) => k === key);
      return { a, b };
    }
    const mk = ([f, t], label) => (f && t && f <= t ? { from: new Date(`${f}T00:00:00`), to: new Date(new Date(`${t}T00:00:00`).getTime() + 864e5), label: `${fmtDate(new Date(`${f}T00:00:00`), 'med')} → ${fmtDate(new Date(`${t}T00:00:00`), 'med')}` } : null);
    return { a: mk(custom.a), b: mk(custom.b) };
  };

  const show = () => {
    const { a, b } = range();
    if (!a || !b) return out.replaceChildren(empty('Choose the start and end of both periods.'));
    const A = summarize(acts, a.from, a.to), B = summarize(acts, b.from, b.to);
    const rows = [
      ['Sessions', A.count, B.count, (v) => String(v)],
      ['Active days', A.days, B.days, (v) => String(v)],
      ['Distance', A.dist, B.dist, (v) => F.dist(v, 1)],
      ['Time', A.moving, B.moving, (v) => F.hm(v)],
      ['Elevation', A.elev, B.elev, (v) => F.elev(v)],
      ['Estimated load', A.load, B.load, (v) => `${Math.round(v)} pts`],
      ['Longest outing', A.longest, B.longest, (v) => (v ? F.dist(v, 1) : '—')],
      ['Average HR', A.hr, B.hr, (v) => (v ? `${Math.round(v)} bpm` : '—')],
    ];
    const box = h('div');
    const ca = cumulative(acts, a.from, a.to), cb = cumulative(acts, b.from, b.to);
    const verdict = A.dist || B.dist
      ? `${a.label} : ${F.dist(A.dist, 0)} against ${F.dist(B.dist, 0)} for ${b.label.toLowerCase()}${pct(A.dist, B.dist) != null ? ` (${sign(pct(A.dist, B.dist))})` : ''}.`
      : 'No distance recorded over these periods.';
    out.replaceChildren(
      card('Result', verdict,
        h('div', { class: 'scroll-x', tabindex: '0', role: 'region', 'aria-label': 'Comparison table (scrollable)' },
          h('table', { class: 'laps cmp' },
            h('thead', null, h('tr', null, h('th', null, 'Indicator'), h('th', null, tag(COLOR.a, a.label)), h('th', null, tag(COLOR.b, b.label)), h('th', null, 'Gap'))),
            h('tbody', null, rows.map(([k, x, y, fmt]) => h('tr', null, h('td', null, k), h('td', null, x ? fmt(x) : '—'), h('td', null, y ? fmt(y) : '—'), h('td', null, y > 0 ? delta(x, y, '') : '—'))))))),
      card('Cumulative distance', 'Day by day from the start of each period', box,
        h('div', { class: 'legend', style: 'margin-top:8px' }, h('span', null, h('span', { class: 'dot', style: `background:${COLOR.a}` }), a.label), h('span', null, h('span', { class: 'dot', style: `background:${COLOR.b}` }), b.label))));
    requestAnimationFrame(() =>
      lineChart(box, {
        height: 220, yMin: 0, smooth: false,
        series: [{ name: 'A', color: COLOR.a, points: ca.map((p) => ({ x: p.x, y: F.distVal(p.y) })), width: 2.6 }, { name: 'B', color: COLOR.b, points: cb.map((p) => ({ x: p.x, y: F.distVal(p.y) })), width: 2.2 }],
        xFormat: (d) => `Day ${Math.round(d)}`, yFormat: (v) => `${F.num(v, 0)} ${F.distUnit()}`,
      }));
  };
  show();
  return [card('Two periods', 'Compare the same length so the gap is meaningful', h('label', { class: 'field' }, 'Comparison', sel), customBox), out];
}

// ---------- Activités ----------
function activitiesMode(acts, pre) {
  const recent = acts.slice(0, 300);
  const byId = new Map(acts.map((a) => [String(a.id), a]));
  let A = byId.get(String(pre)) || recent[0];
  let B = recent.find((x) => x.id !== A.id && x.sport === A.sport) || recent.find((x) => x.id !== A.id);
  const out = h('div', { class: 'stack' });
  const label = (a) => `${fmtDate(a.ts, 'short')} · ${a.name.slice(0, 40)} · ${a.dist ? F.dist(a.dist, 1) : F.hm(a.moving)}`;
  const opts = (cur) => {
    const list = recent.includes(cur) ? recent : [cur, ...recent];
    return list.map((a) => h('option', { value: a.id, selected: a.id === cur.id }, label(a)));
  };
  const selA = h('select', { 'aria-label': 'Activity A', onchange: (e) => { A = byId.get(e.target.value); show(); } }, opts(A));
  const selB = h('select', { 'aria-label': 'Activity B', onchange: (e) => { B = byId.get(e.target.value); show(); } }, opts(B));
  const fmtRow = (key, v, sp) => (!v ? '—' : key === 'dist' ? F.dist(v, 2) : key === 'time' ? F.clock(v) : key === 'speed' ? F.speed(v, sp) : key === 'elev' ? F.elev(v) : key === 'hr' ? `${Math.round(v)} bpm` : key === 'load' ? `${Math.round(v)} pts` : `${Math.round(v)}`);
  const show = () => {
    if (!A || !B || A.id === B.id) return out.replaceChildren(empty('Choose two different activities.'));
    const rows = compareActivities(A, B);
    const sp = A.sport;
    const sd = rows.find((r) => r.key === 'speed');
    const verdict = sd.better ? `${sd.better === 'a' ? 'A' : 'B'} is faster by ${F.num(Math.abs(pct(sd.better === 'a' ? A.speed : B.speed, sd.better === 'a' ? B.speed : A.speed)), 1)} %${A.sport !== B.sport ? ' (different disciplines: read with caution)' : ''}.` : 'Comparable speeds.';
    const head = (x, c, l) => h('th', null, tag(c, l), h('div', { class: 'muted', style: 'font-weight:400;text-transform:none;letter-spacing:0' }, `${x.name.slice(0, 30)} · ${fmtDate(x.ts, 'short')}`));
    out.replaceChildren(card('Result', verdict,
      h('div', { class: 'scroll-x', tabindex: '0', role: 'region', 'aria-label': 'Activity comparison (scrollable)' },
        h('table', { class: 'laps cmp' },
          h('thead', null, h('tr', null, h('th', null, 'Indicator'), head(A, COLOR.a, 'A'), head(B, COLOR.b, 'B'), h('th', null, 'A / B gap'))),
          h('tbody', null, rows.map((r) => h('tr', null,
            h('td', null, r.label),
            h('td', { class: r.better === 'a' ? 'win' : '' }, fmtRow(r.key, r.a, sp)),
            h('td', { class: r.better === 'b' ? 'win' : '' }, fmtRow(r.key, r.b, B.sport)),
            h('td', null, r.a > 0 && r.b > 0 ? delta(r.a, r.b, '') : '—')))))),
      h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:10px' }, 'Highlight: better side (higher speed, lower HR at comparable effort). Open each outing to see its details.'),
      h('div', { class: 'toolbar', style: 'margin-top:8px' }, h('a', { class: 'btn sm', href: `#/activite/${A.id}` }, 'Open A'), h('a', { class: 'btn sm', href: `#/activite/${B.id}` }, 'Open B'))));
  };
  show();
  return [card('Two activities', 'The list offers your 300 most recent outings (following the discipline filter)',
    h('div', { class: 'grid cols-2' }, h('label', { class: 'field' }, tag(COLOR.a, 'Activity A'), selA), h('label', { class: 'field' }, tag(COLOR.b, 'Activity B'), selB)),
    h('div', { class: 'toolbar', style: 'margin-top:12px' })), out];
}
