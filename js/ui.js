import * as F from './format.js';
import { SPORTS, typeLabel } from './sports.js';
import { decode } from './polyline.js';
import { fmtDate, h } from './util.js';

export const dot = (sport) => h('span', { class: 'dot', style: `background:${SPORTS[sport]?.color || '#999'}` });

export function card(title, sub, ...body) {
  return h('section', { class: 'card' }, title && h('h2', null, title), sub && h('p', { class: 'card-sub' }, sub), ...body);
}

// Variation en % ; invert = true quand une baisse est favorable.
export function delta(cur, prev, label = 'vs sem. précédente') {
  if (!prev) return h('span', { class: 'delta flat' }, '—');
  const p = ((cur - prev) / prev) * 100;
  const cls = Math.abs(p) < 1 ? 'flat' : p > 0 ? 'up' : 'down';
  return h('span', { class: `delta ${cls}` }, `${p > 0 ? '▲' : p < 0 ? '▼' : '•'} ${Math.abs(p).toFixed(0)} % `, h('span', { class: 'muted', style: 'font-weight:500' }, label));
}

export function kpi({ label, value, unit, sub, spark }) {
  return h('div', { class: 'card kpi' }, spark, h('span', { class: 'label' }, label), h('span', { class: 'value' }, value, unit && h('small', null, unit)), sub);
}

export function mainStat(a) {
  return a.sport === 'swim' || a.dist > 0 ? F.dist(a.dist, a.sport === 'swim' ? 2 : 1) : F.hm(a.moving);
}

export function sub(a) {
  return `${fmtDate(a.ts, 'short')} · ${typeLabel(a.type)}`;
}

const thumbCache = new Map();

// Vignette du tracé (SVG) à partir de la polyligne résumée de Strava.
export function thumb(a, w = 54, hh = 40) {
  if (!a.poly) return null;
  let d = thumbCache.get(a.id);
  if (d === undefined) {
    const pts = decode(a.poly);
    d = '';
    if (pts.length > 1) {
      const k = Math.cos((pts[0][0] * Math.PI) / 180);
      const xy = pts.map(([la, ln]) => [ln * k, -la]);
      const xs = xy.map((p) => p[0]), ys = xy.map((p) => p[1]);
      const x0 = Math.min(...xs), y0 = Math.min(...ys);
      const sc = Math.min((w - 6) / (Math.max(...xs) - x0 || 1), (hh - 6) / (Math.max(...ys) - y0 || 1));
      const ox = (w - (Math.max(...xs) - x0) * sc) / 2, oy = (hh - (Math.max(...ys) - y0) * sc) / 2;
      const step = Math.max(1, Math.floor(xy.length / 60));
      d = xy.filter((_, i) => i % step === 0 || i === xy.length - 1).map(([x, y], i) => `${i ? 'L' : 'M'}${(ox + (x - x0) * sc).toFixed(1)},${(oy + (y - y0) * sc).toFixed(1)}`).join('');
    }
    thumbCache.set(a.id, d);
  }
  if (!d) return null;
  const el = h('span', { class: 'thumb', html: `<svg viewBox="0 0 ${w} ${hh}" width="${w}" height="${hh}" aria-hidden="true"><path d="${d}" fill="none" stroke="${SPORTS[a.sport]?.color || '#999'}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>` });
  return el;
}

export const stravaLink = (id) =>
  h('a', { class: 'strava-link', href: `https://www.strava.com/activities/${id}`, target: '_blank', rel: 'noopener' }, 'Voir sur Strava ↗');

export function activityItem(a) {
  return h(
    'a',
    { class: 'item', href: `#/activite/${a.id}` },
    thumb(a) || h('span', { class: 'thumb' }, dot(a.sport)),
    h('div', null, h('div', { class: 't' }, a.name), h('div', { class: 's' }, sub(a))),
    h('div', { class: 'r' }, a.dist > 0 ? F.dist(a.dist, a.sport === 'swim' ? 2 : 1) : F.hm(a.moving), h('small', null, a.dist > 0 ? `${F.clock(a.moving)} · ${F.speed(a.speed, a.sport)}` : `${a.hr ? Math.round(a.hr) + ' bpm' : ''}`))
  );
}

export function legend(items) {
  return h('div', { class: 'legend' }, items.map(([label, color]) => h('span', null, h('span', { class: 'dot', style: `background:${color}` }), label)));
}

export function empty(msg) {
  return h('div', { class: 'empty' }, msg);
}

export function progress(pct, expectedPct) {
  return h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill', style: `width:${Math.min(100, pct * 100)}%` }), expectedPct != null && h('div', { class: 'bar-mark', style: `left:${Math.min(100, expectedPct * 100)}%` }));
}

export function seg(options, current, onChange) {
  const wrap = h('div', { class: 'seg', role: 'group' });
  const draw = (cur) => {
    wrap.replaceChildren(
      ...options.map(([v, label]) =>
        h('button', { type: 'button', 'aria-pressed': String(v === cur), onclick: () => { onChange(v); draw(v); } }, label)
      )
    );
  };
  draw(current);
  return wrap;
}
