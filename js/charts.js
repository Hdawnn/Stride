// Graphiques SVG légers : barres (empilées), courbes multi-séries, calendrier, anneau.
const NS = 'http://www.w3.org/2000/svg';

function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  for (const k of kids.flat()) if (k != null) el.append(k.nodeType ? k : document.createTextNode(k));
  return el;
}

const tipEl = () => document.getElementById('tooltip');
export const tip = {
  show(html, x, y) {
    const t = tipEl();
    t.innerHTML = html;
    t.hidden = false;
    const w = t.offsetWidth, hh = t.offsetHeight;
    t.style.left = `${Math.min(Math.max(8, x + 14), window.innerWidth - w - 8)}px`;
    t.style.top = `${y - hh - 12 < 8 ? y + 18 : y - hh - 12}px`;
  },
  hide() {
    tipEl().hidden = true;
  },
};

function mount(container, render) {
  let last = 0;
  const draw = () => {
    if (!container.isConnected) return container._ro?.disconnect();
    const w = Math.floor(container.clientWidth);
    if (!w || w === last) return;
    last = w;
    const el = render(w);
    if (el.setAttribute && !el.getAttribute('aria-label')) {
      const t = container.closest('.card')?.querySelector('h2, .card-h');
      el.setAttribute('aria-label', (t && t.textContent) || 'Graphique');
    }
    container.replaceChildren(el);
  };
  container._ro?.disconnect();
  draw();
  const ro = new ResizeObserver(draw);
  ro.observe(container);
  container._ro = ro;
}

function niceStep(raw) {
  const p = 10 ** Math.floor(Math.log10(raw || 1));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

function niceRange(min, max, count = 4) {
  if (max === min) max = min + 1;
  const step = niceStep((max - min) / count);
  return { lo: Math.floor(min / step) * step, hi: Math.ceil(max / step) * step, step };
}

const ticksOf = ({ lo, hi, step }) => {
  const t = [];
  for (let v = lo; v <= hi + step * 1e-6; v += step) t.push(+v.toPrecision(12));
  return t;
};

const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- Barres ----------
// data: [{label, value, parts?: [{name,value,color}], tip?: html}]
export function barChart(container, { data, height = 200, format = (v) => v, tickFormat, color = 'var(--accent)', goal, labelEvery, onSelect }) {
  mount(container, (w) => {
    const m = { t: 10, r: 6, b: 24, l: 38 };
    const iw = w - m.l - m.r, ih = height - m.t - m.b;
    const max = Math.max(...data.map((d) => d.value), goal || 0, 1e-9);
    const rng = niceRange(0, max, 4);
    const y = (v) => m.t + ih - (v / rng.hi) * ih;
    const bw = iw / data.length;
    const barW = Math.min(bw * 0.7, 36);
    const svg = s('svg', { viewBox: `0 0 ${w} ${height}`, width: w, height, class: 'chart', role: 'img' });
    for (const t of ticksOf(rng)) {
      svg.append(s('line', { x1: m.l, x2: w - m.r, y1: y(t), y2: y(t), class: 'grid' }));
      svg.append(s('text', { x: m.l - 6, y: y(t) + 3.5, class: 'tick', 'text-anchor': 'end' }, (tickFormat || format)(t)));
    }
    const every = labelEvery || Math.max(1, Math.ceil(52 / bw));
    data.forEach((d, i) => {
      const cx = m.l + bw * i + bw / 2;
      const g = s('g', { class: 'bar' });
      let top = 0;
      const parts = d.parts && d.parts.some((p) => p.value > 0) ? d.parts : [{ value: d.value, color: d.color || color }];
      for (const p of parts) {
        if (p.value <= 0) continue;
        const y0 = y(top), y1 = y(top + p.value);
        g.append(s('rect', { x: cx - barW / 2, y: y1, width: barW, height: Math.max(0, y0 - y1), rx: 2.5, fill: p.color }));
        top += p.value;
      }
      if (i % every === 0 && (data.length - 1 - i >= every || i === data.length - 1 || every === 1)) g.append(s('text', { x: cx, y: height - 6, class: 'tick', 'text-anchor': 'middle' }, d.label));
      const hit = s('rect', { x: m.l + bw * i, y: m.t, width: bw, height: ih, fill: 'transparent' });
      const html = d.tip || `<b>${esc(d.label)}</b><br>${esc(format(d.value))}`;
      hit.addEventListener('mousemove', (e) => tip.show(html, e.clientX, e.clientY));
      hit.addEventListener('mouseleave', () => tip.hide());
      if (onSelect) {
        hit.style.cursor = 'pointer';
        hit.addEventListener('click', () => onSelect(d, i));
      }
      hit.addEventListener('mouseenter', () => g.classList.add('on'));
      hit.addEventListener('mouseleave', () => g.classList.remove('on'));
      g.append(hit);
      svg.append(g);
    });
    if (goal) {
      svg.append(s('line', { x1: m.l, x2: w - m.r, y1: y(goal), y2: y(goal), class: 'goal-line' }));
    }
    return svg;
  });
}

// ---------- Courbes ----------
// series: [{name,color,points:[{x,y}],area?,dash?,width?}]
export function lineChart(container, { series, height = 220, xFormat = (x) => x, yFormat = (v) => v, xTicks, yMin, yMax, zeroLine, tipX, yInvert, onHover }) {
  mount(container, (w) => {
    const m = { t: 10, r: 10, b: 24, l: 44 };
    const iw = w - m.l - m.r, ih = height - m.t - m.b;
    const pts = series.flatMap((x) => x.points).filter((p) => Number.isFinite(p.y));
    const svg = s('svg', { viewBox: `0 0 ${w} ${height}`, width: w, height, class: 'chart', role: 'img' });
    if (!pts.length) {
      svg.append(s('text', { x: w / 2, y: height / 2, class: 'tick', 'text-anchor': 'middle' }, 'Pas assez de données'));
      return svg;
    }
    const xs = pts.map((p) => p.x);
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    const rng = niceRange(yMin ?? Math.min(...pts.map((p) => p.y)), yMax ?? Math.max(...pts.map((p) => p.y)), 4);
    if (yMin != null) rng.lo = yMin;
    const X = (v) => m.l + (x1 === x0 ? iw / 2 : ((v - x0) / (x1 - x0)) * iw);
    const Y = (v) => (yInvert ? m.t + ((v - rng.lo) / (rng.hi - rng.lo)) * ih : m.t + ih - ((v - rng.lo) / (rng.hi - rng.lo)) * ih);
    for (const t of ticksOf(rng)) {
      svg.append(s('line', { x1: m.l, x2: w - m.r, y1: Y(t), y2: Y(t), class: 'grid' }));
      svg.append(s('text', { x: m.l - 6, y: Y(t) + 3.5, class: 'tick', 'text-anchor': 'end' }, yFormat(t)));
    }
    if (zeroLine && rng.lo < 0 && rng.hi > 0) svg.append(s('line', { x1: m.l, x2: w - m.r, y1: Y(0), y2: Y(0), class: 'zero' }));
    const nt = Math.max(2, Math.min(6, Math.floor(iw / 90)));
    const xt = xTicks || Array.from({ length: nt }, (_, i) => x0 + ((x1 - x0) * i) / (nt - 1));
    xt.forEach((t) => {
      const v = typeof t === 'object' ? t.x : t;
      const label = typeof t === 'object' ? t.label : xFormat(t);
      svg.append(s('text', { x: X(v), y: height - 6, class: 'tick', 'text-anchor': v === x0 ? 'start' : v === x1 ? 'end' : 'middle' }, label));
    });
    for (const sr of series) {
      const P = sr.points.filter((p) => Number.isFinite(p.y));
      if (!P.length) continue;
      let d = '';
      P.forEach((p, i) => {
        d += `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`;
      });
      if (sr.area) {
        const base = Y(Math.max(rng.lo, Math.min(0, rng.hi)));
        svg.append(s('path', { d: `${d}L${X(P[P.length - 1].x).toFixed(1)},${base}L${X(P[0].x).toFixed(1)},${base}Z`, fill: sr.color, 'fill-opacity': 0.12 }));
      }
      svg.append(s('path', { d, fill: 'none', stroke: sr.color, 'stroke-width': sr.width || 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': sr.dash || null }));
    }
    const cross = s('line', { y1: m.t, y2: m.t + ih, class: 'cross', visibility: 'hidden' });
    const dots = series.map((sr) => s('circle', { r: 4, fill: sr.color, stroke: 'var(--surface)', 'stroke-width': 2, visibility: 'hidden' }));
    svg.append(cross, ...dots);
    const hit = s('rect', { x: m.l, y: m.t, width: iw, height: ih, fill: 'transparent' });
    hit.addEventListener('mousemove', (e) => {
      const rect = svg.getBoundingClientRect();
      const xv = x0 + ((e.clientX - rect.left - m.l) / iw) * (x1 - x0);
      let html = `<b>${esc((tipX || xFormat)(xv))}</b>`;
      let cx = null;
      series.forEach((sr, i) => {
        let best = null;
        for (const p of sr.points) if (Number.isFinite(p.y) && (!best || Math.abs(p.x - xv) < Math.abs(best.x - xv))) best = p;
        if (!best) return;
        cx = X(best.x);
        dots[i].setAttribute('cx', cx);
        dots[i].setAttribute('cy', Y(best.y));
        dots[i].setAttribute('visibility', 'visible');
        html += `<br><span class="dot" style="background:${sr.color}"></span>${esc(sr.name)} <b>${esc(yFormat(best.y, true))}</b>`;
      });
      onHover?.(xv);
      if (cx != null) {
        cross.setAttribute('x1', cx);
        cross.setAttribute('x2', cx);
        cross.setAttribute('visibility', 'visible');
      }
      tip.show(html, e.clientX, e.clientY);
    });
    hit.addEventListener('mouseleave', () => {
      tip.hide();
      onHover?.(null);
      cross.setAttribute('visibility', 'hidden');
      dots.forEach((d) => d.setAttribute('visibility', 'hidden'));
    });
    svg.append(hit);
    return svg;
  });
}

// ---------- Calendrier (type contributions) ----------
// map: Map(dayKey -> valeur) ; start: lundi de la première colonne
export function calendarChart(container, { values, start, weeks, format, keyOf }) {
  mount(container, (w) => {
    const left = 26, top = 16;
    const cell = Math.max(10, Math.min(18, Math.floor((w - left) / weeks)));
    const gap = 3;
    const svg = s('svg', { viewBox: `0 0 ${left + weeks * cell} ${top + 7 * cell}`, width: left + weeks * cell, height: top + 7 * cell, class: 'chart', role: 'img' });
    const max = Math.max(...values.values(), 1);
    ['L', 'M', 'M', 'J', 'V', 'S', 'D'].forEach((l, i) => i % 2 === 0 && svg.append(s('text', { x: 0, y: top + i * cell + cell - 3, class: 'tick' }, l)));
    let lastMonth = -1, lastCol = -9;
    for (let c = 0; c < weeks; c++) {
      for (let r = 0; r < 7; r++) {
        const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + c * 7 + r);
        if (d > new Date()) continue;
        if (r === 0 && d.getMonth() !== lastMonth) {
          lastMonth = d.getMonth();
          if (c - lastCol >= 3) {
            lastCol = c;
            svg.append(s('text', { x: left + c * cell, y: 10, class: 'tick' }, new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(d)));
          }
        }
        const v = values.get(keyOf(d)) || 0;
        const lvl = v ? Math.ceil((v / max) * 4) : 0;
        const rect = s('rect', { x: left + c * cell, y: top + r * cell, width: cell - gap, height: cell - gap, rx: 3, class: `cal l${lvl}` });
        rect.addEventListener('mousemove', (e) => tip.show(`<b>${esc(new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(d))}</b><br>${v ? esc(format(v)) : 'Repos'}`, e.clientX, e.clientY));
        rect.addEventListener('mouseleave', tip.hide);
        svg.append(rect);
      }
    }
    return svg;
  });
}

// ---------- Anneau ----------
export function donut(container, { slices, size = 150, center, format = (v) => v }) {
  const total = slices.reduce((a, b) => a + b.value, 0);
  const svg = s('svg', { viewBox: '0 0 100 100', width: size, height: size, class: 'chart', role: 'img' });
  const heading = container.closest('.card')?.querySelector('h2, .card-h');
  svg.setAttribute('aria-label', `${(heading && heading.textContent) || 'Répartition'} : ${slices.filter((x) => x.value > 0).map((x) => `${x.label} ${Math.round((x.value / (total || 1)) * 100)} %`).join(', ') || 'aucune donnée'}`);
  if (!total) {
    svg.append(s('circle', { cx: 50, cy: 50, r: 38, fill: 'none', stroke: 'var(--surface-2)', 'stroke-width': 14 }));
  } else {
    let a0 = -Math.PI / 2;
    for (const sl of slices) {
      if (sl.value <= 0) continue;
      const frac = sl.value / total;
      const a1 = a0 + frac * Math.PI * 2 - (frac < 1 ? 0.025 : 0);
      const p = (a) => [50 + 38 * Math.cos(a), 50 + 38 * Math.sin(a)];
      const [x0, y0] = p(a0), [x1, y1] = p(a1);
      const path = frac > 0.9999
        ? s('circle', { cx: 50, cy: 50, r: 38, fill: 'none', stroke: sl.color, 'stroke-width': 14 })
        : s('path', { d: `M${x0},${y0}A38,38 0 ${frac > 0.5 ? 1 : 0} 1 ${x1},${y1}`, fill: 'none', stroke: sl.color, 'stroke-width': 14 });
      path.addEventListener('mousemove', (e) => tip.show(`<b>${esc(sl.label)}</b><br>${esc(format(sl.value))} · ${Math.round(frac * 100)} %`, e.clientX, e.clientY));
      path.addEventListener('mouseleave', tip.hide);
      svg.append(path);
      a0 += frac * Math.PI * 2;
    }
  }
  if (center) {
    const [big, small] = [].concat(center);
    svg.append(s('text', { x: 50, y: small ? 49 : 53, class: 'donut-c', 'text-anchor': 'middle' }, big));
    if (small) svg.append(s('text', { x: 50, y: 62, class: 'tick', 'text-anchor': 'middle' }, small));
  }
  container.replaceChildren(svg);
}

// ---------- Mini courbe (KPI) ----------
export function sparkline(values, color = 'var(--accent)') {
  const w = 100, hh = 28;
  const max = Math.max(...values, 1e-9);
  const step = w / Math.max(1, values.length - 1);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${(i * step).toFixed(1)},${(hh - 2 - (v / max) * (hh - 4)).toFixed(1)}`).join('');
  return s('svg', { viewBox: `0 0 ${w} ${hh}`, preserveAspectRatio: 'none', class: 'spark', 'aria-hidden': 'true' }, s('path', { d, fill: 'none', stroke: color, 'stroke-width': 1.8, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round' }));
}
