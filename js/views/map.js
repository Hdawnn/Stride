import * as F from '../format.js';
import { addExpand, createMap } from '../maps.js';
import { pref, setPref } from '../prefs.js';
import { decode } from '../polyline.js';
import { SPORTS } from '../sports.js';
import { visible } from '../state.js';
import { card, empty, seg } from '../ui.js';
import { h, put } from '../util.js';

let period = pref('mapPeriod', 365);
let colorBySport = pref('mapColor', false);

export function mapView(root) {
  const base = visible().filter((a) => a.poly);
  if (!base.length) return put(root, card('Carte', null, empty('Aucun tracé GPS disponible.')));
  const info = h('span', { class: 'muted' });
  const dark = document.documentElement.dataset.theme === 'dark' || (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  const el = h('div', { class: `map heat${dark ? ' dark' : ''}` });
  let handle = null;
  let layer = null;

  const draw = () => {
    if (!handle) return;
    const { L, map } = handle;
    layer?.remove();
    const since = period ? Date.now() - period * 864e5 : 0;
    const rows = base.filter((a) => a.ts >= since);
    layer = L.layerGroup().addTo(map);
    const bounds = [];
    for (const a of rows) {
      let pts = decode(a.poly);
      if (pts.length < 2) continue;
      // beaucoup de tracés : on allège chaque ligne pour garder une carte fluide
      if (rows.length > 400) {
        const step = Math.ceil(pts.length / 120);
        if (step > 1) pts = pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
      }
      L.polyline(pts, { color: colorBySport ? SPORTS[a.sport].color : '#fc4c02', weight: 2.5, opacity: rows.length > 80 ? 0.32 : 0.55, interactive: false }).addTo(layer);
      bounds.push(...pts);
    }
    info.textContent = `${rows.length} tracé${rows.length > 1 ? 's' : ''} · ${F.dist(rows.reduce((s, a) => s + a.dist, 0), 0)}`;
    if (bounds.length) map.fitBounds(L.latLngBounds(bounds), { padding: [20, 20] });
  };

  put(root, 
    card(null, null,
      h('div', { class: 'card-head', style: 'margin-bottom:12px' },
        h('div', null, h('b', null, 'Heatmap personnelle'), h('div', { style: 'font-size:13px' }, info)),
        h('div', { class: 'toolbar' },
          seg([[30, '30 j'], [90, '90 j'], [365, '12 mois'], [0, 'Tout']], period, (v) => { period = v; setPref('mapPeriod', v); draw(); }),
          seg([[false, 'Orange'], [true, 'Par sport']], colorBySport, (v) => { colorBySport = v; setPref('mapColor', v); draw(); })
        )
      ),
      el,
      h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:10px' }, 'Plus un chemin est parcouru, plus le trait est marqué. Utile pour repérer tes parcours favoris et les zones à explorer.')
    )
  );
  createMap(el)
    .then((m) => {
      handle = m;
      addExpand(m.L, m.map, el, 'full');
      m.map.setView([46.6, 2.4], 6);
      draw();
    })
    .catch((e) => el.replaceChildren(empty(e.message)));
}
