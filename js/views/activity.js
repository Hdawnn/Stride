import { activityDetail } from '../api.js';
import { decoupling, gapFactor, gapSpeed, similarRoutes, timeInZones, zoneBounds } from '../analytics.js';
import { lineChart } from '../charts.js';
import * as F from '../format.js';
import { addExpand, createMap } from '../maps.js';
import { decode } from '../polyline.js';
import { EFFORTS } from '../running.js';
import { SPORTS, typeLabel } from '../sports.js';
import { stepsOf } from '../steps.js';
import { profile, state, visible } from '../state.js';
import { setPref } from '../prefs.js';
import { journalCard } from '../journal-ui.js';
import { dot, empty, help, labelWithHelp, stravaLink } from '../ui.js';
import { fmtDate, h, icon, typo } from '../util.js';

const smooth = (arr, n = 5) =>
  arr.map((_, i) => {
    const s = arr.slice(Math.max(0, i - n), i + n + 1).filter(Number.isFinite);
    return s.length ? s.reduce((a, b) => a + b, 0) / s.length : NaN;
  });

const FOCUSABLE = 'a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])';

function nearest(xs, v) {
  let lo = 0, hi = xs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] < v) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && Math.abs(xs[lo - 1] - v) < Math.abs(xs[lo] - v) ? lo - 1 : lo;
}

export function activityModal(id, close) {
  const a = state.all.find((x) => String(x.id) === String(id));
  const prevFocus = document.activeElement;
  setPref('seenActivity', true);
  const back = h('div', { class: 'modal-back', onclick: (e) => e.target === back && close() });
  const modal = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'modal-title', tabindex: '-1' });
  back.append(modal);

  const list = visible();
  const idx = a ? list.findIndex((x) => x.id === a.id) : -1;
  const go = (i) => list[i] && (location.hash = `#/activite/${list[i].id}`);
  const onKey = (e) => {
    if (e.key === 'Escape') return close();
    if (e.key === 'Tab') {
      const f = [...modal.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === modal)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
      return;
    }
    if (e.target.closest('input,select,textarea')) return;
    if (e.key === 'ArrowLeft') go(idx + 1);
    if (e.key === 'ArrowRight') go(idx - 1);
  };
  document.addEventListener('keydown', onKey);
  document.body.style.overflow = 'hidden';
  const dispose = () => {
    document.removeEventListener('keydown', onKey);
    document.body.style.overflow = '';
    back.remove();
    if (prevFocus && prevFocus.isConnected) prevFocus.focus();
  };
  const closeBtn = h('button', { class: 'btn sm close', onclick: close, 'aria-label': 'Fermer', html: icon('close', 16) });

  if (!a) {
    modal.append(closeBtn, h('h2', { id: 'modal-title' }, 'Activité'), empty('Activité introuvable.'));
    document.body.append(back);
    modal.focus({ preventScroll: true });
    return dispose;
  }

  const sp = a.sport;
  const d = new Date(a.ts);
  const stat = (k, v) => v && h('div', { class: 'stat' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v));
  const big = (k, v, unit) => h('div', { class: 'big-stat' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v, unit && h('small', null, unit)));
  const bigStats = h('div', { class: 'big-stats' },
    ...(a.dist
      ? [big('Distance', F.num(F.distVal(a.dist), 2), F.distUnit()), big('Durée', F.clock(a.moving)), big(`${F.speedLabel(sp)} moy.`, F.speed(a.speed, sp, false), F.speedUnit(sp))]
      : [big('Durée', F.clock(a.moving)), a.hr > 0 ? big('FC moyenne', Math.round(a.hr), 'bpm') : big('Dénivelé +', F.num(F.elevVal(a.elev)), F.elevUnit()), big('Charge estimée', Math.round(a.load || 0), 'pts')]));
  const steps = stepsOf(a);
  const statsEl = h('div', { class: 'stats' },
    a.elapsed - a.moving > 60 && stat('Temps total', F.clock(a.elapsed)),
    a.maxSpeed > 0 && a.dist && stat(sp === 'run' || sp === 'walk' ? 'Allure max' : 'Vitesse max', F.speed(a.maxSpeed, sp)),
    a.elev > 0 && a.dist && stat('Dénivelé +', F.elev(a.elev)),
    a.hr > 0 && a.dist && stat('FC moyenne', `${Math.round(a.hr)} bpm`),
    a.maxHr > 0 && stat('FC max', `${Math.round(a.maxHr)} bpm`),
    a.cadence > 0 && stat('Cadence', `${Math.round(a.cadence)} ${sp === 'run' ? 'pas/min' : 'tr/min'}`),
    steps && stat(labelWithHelp('Pas', 'steps'), `${F.num(steps.steps, 0)}${steps.measured ? '' : ' (estimés)'}`),
    a.watts > 0 && stat('Puissance moy.', `${Math.round(a.watts)} W`),
    a.np > 0 && stat('Puissance norm.', `${Math.round(a.np)} W`),
    a.dist > 0 && stat('Charge estimée', `${Math.round(a.load || 0)} pts`),
    a.kudos > 0 && stat('Kudos', a.kudos)
  );
  const mapEl = a.poly ? h('div', { class: 'map sm' }) : null;
  const metaEl = h('p', { class: 'muted' }, dot(sp), `${typeLabel(a.type)} · ${fmtDate(d, 'full')} à ${fmtDate(d, 'time')}`);
  const extra = h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'Chargement des détails…'));

  modal.append(
    h('div', { class: 'modal-bar' },
      h('div', { class: 'nav-arrows' },
        h('button', { class: 'btn sm', disabled: idx < 0 || idx >= list.length - 1, onclick: () => go(idx + 1), 'aria-label': 'Activité précédente' }, '← Précédente'),
        h('button', { class: 'btn sm', disabled: idx <= 0, onclick: () => go(idx - 1), 'aria-label': 'Activité suivante' }, 'Suivante →')),
      closeBtn),
    h('div', { style: 'margin-top:6px' },
      h('h2', { id: 'modal-title' }, a.name),
      metaEl,
      h('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px' },
        a.race && h('span', { class: 'pill good', html: `${icon('flag', 12)} Compétition` }),
        a.prs > 0 && h('span', { class: 'pill warn', html: `${icon('medal', 12)} ${a.prs} record${a.prs > 1 ? 's' : ''} Strava` }),
        stravaLink(a.id),
        h('a', { class: 'strava-link', href: `#/comparer/${a.id}` }, 'Comparer avec une autre sortie'))
    ),
    h('div', { class: 'act-hero' }, h('div', null, bigStats, statsEl), mapEl),
    h('div', { style: 'margin-top:18px' }, journalCard(a.id)),
    h('div', { style: 'margin-top:18px' }, extra)
  );
  document.body.append(back);
  modal.focus({ preventScroll: true });

  // Balayage horizontal (tactile) : sortie suivante ou précédente, hors graphiques, carte et tableaux défilables.
  let swipe = null;
  modal.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    swipe = e.touches.length === 1 && !e.target.closest('svg.chart,.leaflet-container,.scroll-x,input,select') ? { x: t.clientX, y: t.clientY, at: Date.now() } : null;
  }, { passive: true });
  modal.addEventListener('touchend', (e) => {
    if (!swipe) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - swipe.x, dy = t.clientY - swipe.y;
    if (Math.abs(dx) > 90 && Math.abs(dx) > Math.abs(dy) * 2 && Date.now() - swipe.at < 600) go(dx < 0 ? idx - 1 : idx + 1);
    swipe = null;
  }, { passive: true });

  // ----- carte & marqueur synchronisé avec les graphiques -----
  let map = null;
  let marker = null;
  let latlng = null;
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
  if (mapEl) {
    createMap(mapEl, { scrollWheelZoom: false })
      .then(({ L, map: m }) => {
        map = { L, m };
        addExpand(L, m, mapEl, 'tall');
        drawRoute(a.poly);
      })
      .catch(() => mapEl.remove());
  }
  const moveMarker = (p) => {
    if (!map) return;
    if (!p) {
      marker?.remove();
      marker = null;
      return;
    }
    if (!marker) marker = map.L.circleMarker(p, { radius: 7, color: '#fff', weight: 2.5, fillColor: '#fc4c02', fillOpacity: 1, interactive: false }).addTo(map.m);
    else marker.setLatLng(p);
  };

  (state.imported ? Promise.reject(new Error('import')) : activityDetail(a))
    .then((det) => {
      if (!back.isConnected) return;
      drawRoute(det.poly && det.poly !== a.poly ? det.poly : null);
      latlng = det.streams && det.streams.latlng && det.streams.latlng.length ? det.streams.latlng : null;
      const g = det.gear || (a.gear && state.gear[a.gear] && state.gear[a.gear].name);
      const bits = [g, det.device, det.calories ? `${Math.round(det.calories)} kcal` : ''].filter(Boolean);
      if (bits.length) metaEl.append(` · ${bits.join(' · ')}`);
      if ((sp === 'run' || sp === 'walk') && det.streams) {
        const gs = gapSpeed(det.streams);
        if (gs && Math.abs(gs - a.speed) / a.speed > 0.01) statsEl.append(stat(labelWithHelp('Allure ajustée (GAP)', 'gap'), F.speed(gs, sp)));
      }
      extra.replaceChildren(...detailBlocks(a, det));
      typo(extra);
      requestAnimationFrame(() => drawStreams(a, det, extra, (xv, xs) => (latlng ? moveMarker(xv == null ? null : latlng[nearest(xs, xv)]) : null)));
    })
    .catch(() => extra.replaceChildren(h('p', { class: 'muted' }, state.imported ? 'Carte, zones et graphiques ne sont pas disponibles avec une archive importée : connecte Strava pour les obtenir.' : 'Détails indisponibles pour le moment (limite de requêtes Strava ou activité sans flux).')));

  return dispose;
}

const card = (title, sub, ...body) => h('div', { class: 'card' }, h('h2', null, title), sub && h('p', { class: 'card-sub' }, sub), ...body);

function detailBlocks(a, det) {
  const out = [];
  if (det.description) out.push(h('p', { style: 'white-space:pre-wrap' }, det.description));
  const st = det.streams || {};
  if (st.altitude || st.velocity_smooth || st.heartrate || st.watts) out.push(card('Profil de la sortie', st.latlng ? 'Survole un graphique : la position s’affiche sur la carte.' : null, h('div', { id: 'streams', class: 'stack' })));

  if (st.heartrate && st.time) {
    const bounds = zoneBounds(state.zones, profile().hrMax);
    const secs = timeInZones(st.heartrate, st.time, bounds);
    const tot = secs.reduce((x, y) => x + y, 0);
    if (tot > 60) {
      const colors = ['#9aa7b5', '#10b0a0', '#7c9a2d', '#f2a516', '#e5484d'];
      const names = ['Z1 Récupération', 'Z2 Endurance', 'Z3 Tempo', 'Z4 Seuil', 'Z5 Maximale'];
      const dec = a.sport === 'swim' ? null : decoupling(st);
      out.push(card(labelWithHelp('Zones de fréquence cardiaque', 'zones'), null,
        h('div', { class: 'zone-bar', style: 'margin:10px 0 12px' }, secs.map((x, i) => h('span', { style: `width:${(x / tot) * 100}%;background:${colors[i]}`, title: names[i] }))),
        secs.map((x, i) => h('div', { class: 'item', style: 'cursor:default;padding:6px 0' },
          h('span', { class: 'dot', style: `background:${colors[i]}` }),
          h('div', { class: 't', style: 'font-weight:600;font-size:13.5px' }, names[i], h('span', { class: 'muted', style: 'font-weight:400' }, ` ${Math.round(bounds[i].min)}–${bounds[i].max === Infinity ? '+' : Math.round(bounds[i].max)} bpm`)),
          h('div', { class: 'r' }, F.clock(x), h('small', null, `${Math.round((x / tot) * 100)} %`)))),
        dec && h('div', { class: `callout ${dec.pct < 5 ? 'good' : dec.pct < 10 ? 'warn' : 'bad'}`, style: 'margin-top:12px' },
          h('b', null, `Dérive cardiaque : ${dec.pct > 0 ? '+' : ''}${F.num(dec.pct, 1)} %`, help('drift')),
          h('span', { style: 'font-size:13.5px' }, dec.pct < 5 ? 'Moins de 5 % : très bonne endurance aérobie sur cet effort.' : dec.pct < 10 ? 'Entre 5 et 10 % : légère dérive, endurance en construction ou effort un peu chaud.' : 'Plus de 10 % : forte dérive (fatigue, chaleur, déshydratation ou allure trop rapide).'))));
    }
  }

  // Tours : seulement s'ils ne sont pas de simples tours automatiques (distance identique).
  const laps = (det.laps || []).filter((l) => l.d > 0 && l.t > 0);
  const body = laps.slice(0, -1).map((l) => l.d);
  const auto = laps.length > 2 && Math.max(...body) - Math.min(...body) < Math.max(...body) * 0.03;
  if (laps.length > 1 && (!auto || a.workout)) {
    const speeds = laps.map((l) => l.d / l.t);
    const med = [...speeds].sort((x, y) => x - y)[Math.floor(speeds.length / 2)];
    const showHr = laps.some((l) => l.hr);
    out.push(card('Tours', 'Les tours nettement plus rapides que la médiane sont en orange',
      h('div', { class: 'scroll-x', tabindex: '0', role: 'region', 'aria-label': 'Tableau des tours (défilable)' }, h('table', { class: 'laps' },
        h('thead', null, h('tr', null, h('th', null, '#'), h('th', null, 'Distance'), h('th', null, 'Temps'), h('th', null, F.speedLabel(a.sport)), showHr && h('th', null, 'FC moy.'), h('th', null, 'D+'))),
        h('tbody', null, laps.map((l, i) => h('tr', { class: speeds[i] >= med * 1.12 ? 'fast' : '' },
          h('td', null, i + 1), h('td', null, F.dist(l.d, l.d >= 1000 ? 2 : 3)), h('td', null, F.clock(l.t)), h('td', null, F.speed(l.d / l.t, a.sport)),
          showHr && h('td', null, l.hr ? Math.round(l.hr) : '—'), h('td', null, l.elev ? F.elev(l.elev) : '—'))))))));
  }

  const sp = det.splits_metric || [];
  if (sp.length > 1 && !F.isImperial() && ((auto && !a.workout) || laps.length <= 1)) {
    const fast = Math.max(...sp.map((s) => s.average_speed));
    const slow = Math.min(...sp.map((s) => s.average_speed));
    out.push(card('Kilomètre par kilomètre', null,
      h('div', { style: 'margin-top:8px' }, sp.map((s) =>
        h('div', { class: `split ${s.average_speed === fast ? 'best' : ''}` },
          h('span', { class: 'muted' }, s.split),
          h('b', null, F.speed(s.average_speed, a.sport, false)),
          h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill', style: `width:${20 + ((s.average_speed - slow) / (fast - slow || 1)) * 80}%` })),
          h('span', { class: 'muted' }, s.average_heartrate ? Math.round(s.average_heartrate) : ''),
          h('span', { class: 'muted' }, `${s.elevation_difference > 0 ? '+' : ''}${Math.round(s.elevation_difference || 0)} m`))))));
  }

  const be = (det.best_efforts || []).filter((b) => b.elapsed_time);
  if (be.length) {
    out.push(card('Meilleurs efforts', 'Records sur segment au sein de cette sortie',
      h('div', { class: 'grid cols-4' }, be.map((b) => h('div', { class: 'rec' },
        h('span', { class: 'k' }, (EFFORTS.find((e) => e.name === b.name) || { label: b.name }).label),
        h('span', { class: 'v' }, F.clock(b.elapsed_time)),
        b.pr_rank === 1 ? h('span', { class: 'w', style: 'color:var(--warn-text);font-weight:650', html: `${icon('medal', 12)} Record perso` }) : h('span', { class: 'w' }, b.pr_rank ? `PR n°${b.pr_rank}` : F.speed(b.distance / b.elapsed_time, a.sport)))))));
  }

  const sim = similarRoutes(a, state.all);
  if (sim.length >= 2) out.push(similarCard(a, sim));
  return out;
}

function similarCard(a, sim) {
  const ranked = [...sim, a].sort((x, y) => y.speed - x.speed);
  const rank = ranked.indexOf(a) + 1;
  const recent = [...sim].sort((x, y) => y.ts - x.ts).slice(0, 6);
  const best = ranked[0];
  const verdict = rank === 1 ? 'Ta meilleure sortie sur ce parcours.' : `${rank}ᵉ sur ${ranked.length} sorties similaires (meilleure : ${F.speed(best.speed, a.sport)} le ${fmtDate(best.ts, 'med')}).`;
  const pace = a.sport === 'run' || a.sport === 'walk';
  const pts = [...sim, a].sort((x, y) => x.ts - y.ts).map((s) => ({ x: s.ts, y: pace ? 1000 / s.speed : s.speed * 3.6 }));
  const chart = h('div');
  const box = card(labelWithHelp('Sorties similaires', 'similar'), 'Même point de départ (≤ 300 m), distance à ±12 %',
    h('p', { style: 'font-weight:650;margin-bottom:10px' }, verdict),
    pts.length >= 4 ? chart : null,
    h('div', { style: 'margin-top:10px' }, recent.map((s) => h('a', { class: 'item', href: `#/activite/${s.id}`, style: 'padding:8px 0' },
      h('div', null, h('div', { class: 't', style: 'font-size:13.5px' }, fmtDate(s.ts, 'med')), h('div', { class: 's' }, s.name)),
      h('div', { class: 'r' }, F.clock(s.moving), h('small', null, `${F.speed(s.speed, a.sport)}${s.hr ? ` · ${Math.round(s.hr)} bpm` : ''}`))))));
  if (pts.length >= 4) {
    requestAnimationFrame(() =>
      lineChart(chart, {
        height: 150, series: [{ name: pace ? 'Allure' : 'Vitesse', color: SPORTS[a.sport].color, points: pts, area: !pace }],
        yInvert: pace, yFormat: (v) => (pace ? F.clock(F.isImperial() ? v * 1.609344 : v) : F.num(F.isImperial() ? v / 1.609344 : v, 1)),
        xFormat: (t) => fmtDate(new Date(t), 'med'),
      })
    );
  }
  return box;
}

function drawStreams(a, det, scope, hover) {
  const box = scope.querySelector('#streams');
  if (!box) return;
  const st = det.streams;
  const useDist = Boolean(st.distance);
  const x = (st.distance || st.time || []).map((v) => (useDist ? F.distVal(v) : v / 60));
  if (!x.length) return box.closest('.card').remove();
  const common = (name, series, extra = {}) => {
    const el = h('div');
    box.append(h('div', { class: 'muted', style: 'font-size:12.5px;font-weight:650;margin-top:4px' }, name), el);
    lineChart(el, {
      height: 140,
      series: series.map((s) => ({ ...s, points: s.ys.map((y, i) => ({ x: x[i], y })) })),
      xFormat: (v) => `${F.num(v, 1)} ${useDist ? F.distUnit() : 'min'}`,
      yFormat: extra.fmt || ((v) => Math.round(v)), yInvert: extra.invert, yMin: extra.min,
      onHover: useDist ? (xv) => hover(xv, x) : undefined,
    });
  };
  const color = SPORTS[a.sport].color;
  if (st.velocity_smooth) {
    const paceSport = a.sport === 'run' || a.sport === 'walk' || a.sport === 'swim';
    const v = smooth(st.velocity_smooth, 4);
    if (paceSport) {
      const unit = a.sport === 'swim' ? 100 : F.isImperial() ? F.MI : F.KM;
      const toPace = (s) => (s > 0.8 ? unit / s : NaN);
      const series = [{ name: 'Allure', color, ys: v.map(toPace) }];
      if (st.grade_smooth && a.sport !== 'swim') {
        const gv = smooth(st.velocity_smooth.map((s, i) => s * gapFactor((st.grade_smooth[i] || 0) / 100)), 4);
        series.push({ name: 'Allure ajustée', color: '#9aa7b5', ys: gv.map(toPace), dash: '4 3', width: 1.6 });
      }
      common(a.sport === 'swim' ? 'Allure (/100 m)' : `Allure (/${F.distUnit()})`, series, { invert: true, fmt: (s) => F.clock(s) });
    } else {
      common(`Vitesse (${F.isImperial() ? 'mph' : 'km/h'})`, [{ name: 'Vitesse', color, ys: v.map((s) => (F.isImperial() ? (s * 3.6) / 1.609344 : s * 3.6)) }], { fmt: (s) => Math.round(s), min: 0 });
    }
  }
  if (st.heartrate) common('Fréquence cardiaque (bpm)', [{ name: 'FC', color: '#e5484d', ys: smooth(st.heartrate, 3) }]);
  if (st.altitude) common(`Altitude (${F.elevUnit()})`, [{ name: 'Altitude', color: '#7a766e', ys: st.altitude.map(F.elevVal), area: true }]);
  if (st.watts) common('Puissance (W)', [{ name: 'Puissance', color: '#8b7fd6', ys: smooth(st.watts, 4) }], { min: 0 });
}
