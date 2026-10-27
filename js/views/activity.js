import { activityDetail } from '../api.js';
import { decoupling, timeInZones, zoneBounds } from '../analytics.js';
import { lineChart } from '../charts.js';
import * as F from '../format.js';
import { createMap } from '../maps.js';
import { EFFORTS } from '../running.js';
import { decode } from '../polyline.js';
import { SPORTS, typeLabel } from '../sports.js';
import { profile, state, visible } from '../state.js';
import { dot, empty } from '../ui.js';
import { fmtDate, h, icon } from '../util.js';

const smooth = (arr, n = 5) => arr.map((_, i) => {
  const s = arr.slice(Math.max(0, i - n), i + n + 1).filter(Number.isFinite);
  return s.length ? s.reduce((a, b) => a + b, 0) / s.length : NaN;
});

export function activityModal(id, close) {
  const a = state.all.find((x) => String(x.id) === String(id));
  const back = h('div', { class: 'modal-back', onclick: (e) => e.target === back && close() });
  const modal = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': a ? a.name : 'Activité' });
  back.append(modal);
  const onKey = (e) => e.key === 'Escape' && close();
  document.addEventListener('keydown', onKey);
  document.body.style.overflow = 'hidden';
  const dispose = () => {
    document.removeEventListener('keydown', onKey);
    document.body.style.overflow = '';
    back.remove();
  };

  if (!a) {
    modal.append(h('button', { class: 'btn sm close', onclick: close, 'aria-label': 'Fermer', html: icon('close', 16) }), empty('Activité introuvable.'));
    document.body.append(back);
    return dispose;
  }

  const stat = (k, v) => v && h('div', { class: 'stat' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v));
  const sp = a.sport;
  const d = new Date(a.ts);
  const mapEl = a.poly ? h('div', { class: 'map sm' }) : null;
  const extra = h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'Chargement des détails…'));

  const list = visible();
  const idx = list.findIndex((x) => x.id === a.id);
  const go = (i) => list[i] && (location.hash = `#/activite/${list[i].id}`);
  const onArrow = (e) => {
    if (e.target.closest('input,select,textarea')) return;
    if (e.key === 'ArrowLeft') go(idx + 1);
    if (e.key === 'ArrowRight') go(idx - 1);
  };
  document.addEventListener('keydown', onArrow);
  const baseDispose = dispose;
  const dispose2 = () => {
    document.removeEventListener('keydown', onArrow);
    baseDispose();
  };

  modal.append(
    h('button', { class: 'btn sm close', onclick: close, 'aria-label': 'Fermer', html: icon('close', 16) }),
    h('div', { class: 'nav-arrows', style: 'margin-bottom:12px' },
      h('button', { class: 'btn sm', disabled: idx >= list.length - 1, onclick: () => go(idx + 1), 'aria-label': 'Activité précédente' }, '← Précédente'),
      h('button', { class: 'btn sm', disabled: idx <= 0, onclick: () => go(idx - 1), 'aria-label': 'Activité suivante' }, 'Suivante →')),
    h('div', { style: 'margin-bottom:16px' },
      h('h2', null, a.name),
      h('p', { class: 'muted' }, dot(sp), `${typeLabel(a.type)} · ${fmtDate(d, 'full')} à ${fmtDate(d, 'time')}`),
      h('a', { class: 'btn sm', style: 'margin-top:10px', href: `https://www.strava.com/activities/${a.id}`, target: '_blank', rel: 'noopener' }, 'Voir sur Strava ', h('span', { html: icon('ext', 14) }))
    ),
    h('div', { class: 'stats' },
      stat('Distance', a.dist ? F.dist(a.dist, 2) : null),
      stat('Durée', F.clock(a.moving)),
      a.elapsed - a.moving > 60 && stat('Temps total', F.clock(a.elapsed)),
      stat(F.speedLabel(sp) + ' moy.', a.dist ? F.speed(a.speed, sp) : null),
      a.maxSpeed > 0 && a.dist && stat(sp === 'run' || sp === 'walk' ? 'Allure max' : 'Vitesse max', F.speed(a.maxSpeed, sp)),
      a.elev > 0 && stat('Dénivelé +', F.elev(a.elev)),
      a.hr > 0 && stat('FC moyenne', `${Math.round(a.hr)} bpm`),
      a.maxHr > 0 && stat('FC max', `${Math.round(a.maxHr)} bpm`),
      a.watts > 0 && stat('Puissance moy.', `${Math.round(a.watts)} W`),
      a.np > 0 && stat('Puissance norm.', `${Math.round(a.np)} W`),
      stat('Charge estimée', `${Math.round(a.load || 0)} pts`),
      a.kudos > 0 && stat('Kudos', a.kudos)
    ),
    mapEl && h('div', { style: 'margin-top:16px' }, mapEl),
    h('div', { style: 'margin-top:16px' }, extra)
  );
  document.body.append(back);
  modal.focus?.();

  let map = null;
  if (mapEl) {
    createMap(mapEl, { scrollWheelZoom: false })
      .then(({ L, map: m }) => {
        map = { L, m };
        drawRoute(a.poly);
      })
      .catch(() => mapEl.remove());
  }
  function drawRoute(poly) {
    if (!map || !poly) return;
    const pts = decode(poly);
    if (pts.length < 2) return;
    const { L, m } = map;
    const line = L.polyline(pts, { color: SPORTS[sp].color, weight: 4, opacity: 0.95 }).addTo(m);
    L.circleMarker(pts[0], { radius: 6, color: '#fff', weight: 2, fillColor: '#1f9d6b', fillOpacity: 1 }).addTo(m);
    L.circleMarker(pts[pts.length - 1], { radius: 6, color: '#fff', weight: 2, fillColor: '#d93a3f', fillOpacity: 1 }).addTo(m);
    m.fitBounds(line.getBounds(), { padding: [24, 24] });
  }

  activityDetail(a)
    .then((det) => {
      if (!document.body.contains(back)) return;
      drawRoute(det.map && det.map.polyline && det.map.polyline !== a.poly ? det.map.polyline : null);
      extra.replaceChildren(...detailBlocks(a, det));
      requestAnimationFrame(() => drawStreams(a, det, extra));
    })
    .catch(() => extra.replaceChildren(h('p', { class: 'muted' }, 'Détails indisponibles pour le moment (limite de requêtes Strava ou activité sans flux).')));

  return dispose2;
}

function detailBlocks(a, det) {
  const out = [];
  if (det.description) out.push(h('p', { style: 'white-space:pre-wrap' }, det.description));
  const st = det.streams || {};
  if (st.altitude || st.velocity_smooth || st.heartrate) {
    out.push(h('div', { class: 'card' }, h('h2', null, 'Profil de la sortie'), h('div', { id: 'streams', class: 'stack' })));
  }
  if (st.heartrate && st.time) {
    const bounds = zoneBounds(state.zones, profile().hrMax);
    const secs = timeInZones(st.heartrate, st.time, bounds);
    const tot = secs.reduce((x, y) => x + y, 0);
    if (tot > 60) {
      const colors = ['#9aa7b5', '#10b0a0', '#7c9a2d', '#f2a516', '#e5484d'];
      const names = ['Z1 Récupération', 'Z2 Endurance', 'Z3 Tempo', 'Z4 Seuil', 'Z5 Maximale'];
      const dec = a.sport === 'swim' ? null : decoupling(st);
      out.push(h('div', { class: 'card' }, h('h2', null, 'Zones de fréquence cardiaque'),
        h('div', { class: 'zone-bar', style: 'margin:10px 0 12px' }, secs.map((x, i) => h('span', { style: `width:${(x / tot) * 100}%;background:${colors[i]}`, title: names[i] }))),
        secs.map((x, i) => h('div', { class: 'item', style: 'cursor:default;padding:6px 0' }, h('span', { class: 'dot', style: `background:${colors[i]}` }), h('div', { class: 't', style: 'font-weight:600;font-size:13.5px' }, names[i], h('span', { class: 'muted', style: 'font-weight:400' }, ` ${Math.round(bounds[i].min)}–${bounds[i].max === Infinity ? '+' : Math.round(bounds[i].max)} bpm`)), h('div', { class: 'r' }, F.clock(x), h('small', null, `${Math.round((x / tot) * 100)} %`)))),
        dec && h('div', { class: `callout ${dec.pct < 5 ? 'good' : dec.pct < 10 ? 'warn' : 'bad'}`, style: 'margin-top:12px' },
          h('b', null, `Dérive cardiaque : ${dec.pct > 0 ? '+' : ''}${dec.pct.toFixed(1).replace('.', ',')} %`),
          h('span', { style: 'font-size:13.5px' }, dec.pct < 5 ? 'Moins de 5 % : très bonne endurance aérobie sur cet effort.' : dec.pct < 10 ? 'Entre 5 et 10 % : légère dérive, endurance en construction ou effort un peu chaud.' : 'Plus de 10 % : forte dérive (fatigue, chaleur, déshydratation ou allure trop rapide).'))));
    }
  }
  const sp = det.splits_metric || [];
  if (sp.length > 1 && !F.isImperial()) {
    const fast = Math.max(...sp.map((s) => s.average_speed));
    const slow = Math.min(...sp.map((s) => s.average_speed));
    out.push(h('div', { class: 'card' }, h('h2', null, 'Kilomètre par kilomètre'),
      h('div', { style: 'margin-top:8px' }, sp.map((s) =>
        h('div', { class: `split ${s.average_speed === fast ? 'best' : ''}` },
          h('span', { class: 'muted' }, s.split),
          h('b', null, F.speed(s.average_speed, a.sport, false)),
          h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill', style: `width:${20 + ((s.average_speed - slow) / (fast - slow || 1)) * 80}%` })),
          h('span', { class: 'muted' }, s.average_heartrate ? Math.round(s.average_heartrate) : ''),
          h('span', { class: 'muted' }, `${s.elevation_difference > 0 ? '+' : ''}${Math.round(s.elevation_difference || 0)} m`)
        )))));
  }
  const be = (det.best_efforts || []).filter((b) => b.elapsed_time);
  if (be.length) {
    out.push(h('div', { class: 'card' }, h('h2', null, 'Meilleurs efforts'), h('p', { class: 'card-sub' }, 'Records sur segment au sein de cette sortie'),
      h('div', { class: 'grid cols-4' }, be.map((b) => h('div', { class: 'rec' }, h('span', { class: 'k' }, (EFFORTS.find((e) => e.name === b.name) || { label: b.name }).label), h('span', { class: 'v' }, F.clock(b.elapsed_time)), h('span', { class: 'w' }, F.speed(b.distance / b.elapsed_time, a.sport)), b.pr_rank && h('span', { class: 'w' }, b.pr_rank === 1 ? '🏅 Record perso' : `PR #${b.pr_rank}`))))));
  }
  if (det.calories) out.push(h('p', { class: 'muted' }, `Dépense estimée : ${Math.round(det.calories)} kcal`));
  return out;
}

function drawStreams(a, det, scope) {
  const box = scope.querySelector('#streams');
  if (!box) return;
  const st = det.streams;
  const x = (st.distance || st.time || []).map((v) => (st.distance ? F.distVal(v) : v / 60));
  if (!x.length) return box.closest('.card').remove();
  const common = (name, color, ys, extra = {}) => {
    const el = h('div');
    const label = h('div', { class: 'muted', style: 'font-size:12.5px;font-weight:650;margin-top:4px' }, name);
    box.append(label, el);
    lineChart(el, {
      height: 140, series: [{ name, color, points: ys.map((y, i) => ({ x: x[i], y })), area: extra.area }],
      xFormat: (v) => `${v.toFixed(1)} ${st.distance ? F.distUnit() : 'min'}`, yFormat: extra.fmt || ((v) => Math.round(v)), yInvert: extra.invert, yMin: extra.min,
    });
  };
  if (st.velocity_smooth) {
    const pace = a.sport === 'run' || a.sport === 'walk' || a.sport === 'swim';
    const v = smooth(st.velocity_smooth, 4);
    if (pace) common(a.sport === 'swim' ? 'Allure (/100 m)' : `Allure (/${F.distUnit()})`, SPORTS[a.sport].color, v.map((s) => (s > 0.8 ? (a.sport === 'swim' ? 100 : F.isImperial() ? F.MI : F.KM) / s : NaN)), { invert: true, fmt: (s) => F.clock(s) });
    else common(`Vitesse (${F.isImperial() ? 'mph' : 'km/h'})`, SPORTS[a.sport].color, v.map((s) => (F.isImperial() ? (s * 3.6) / 1.609344 : s * 3.6)), { fmt: (s) => s.toFixed(0), min: 0 });
  }
  if (st.heartrate) common('Fréquence cardiaque (bpm)', '#e5484d', smooth(st.heartrate, 3));
  if (st.altitude) common(`Altitude (${F.elevUnit()})`, '#7a766e', st.altitude.map(F.elevVal), { area: true, fmt: (v) => Math.round(v) });
  if (st.watts) common('Puissance (W)', '#8b7fd6', smooth(st.watts, 4), { min: 0 });
}
