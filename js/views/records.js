import { RUN_WINDOWS, records } from '../analytics.js';
import { lineChart } from '../charts.js';
import * as F from '../format.js';
import { EFFORTS, bestEfforts, currentVdot, timeForVdot, trainingPaces, vdotOf, vdotTimeline } from '../running.js';
import { state, visible } from '../state.js';
import { card, empty, labelWithHelp, seg } from '../ui.js';
import { fmtDate, h, put } from '../util.js';

let chartEffort = '5k';

function rec(label, value, a, extra) {
  if (!a) return h('div', { class: 'rec empty' }, h('span', { class: 'k' }, label), h('span', { class: 'v' }, '—'));
  return h('button', { class: 'rec', type: 'button', onclick: () => (location.hash = `#/activite/${a.id}`) },
    h('span', { class: 'k' }, label), h('span', { class: 'v' }, value), h('span', { class: 'w' }, extra || `${a.name} · ${fmtDate(a.ts, 'med')}`));
}

export function recordsView(root) {
  const acts = visible();
  const sport = state.sport;
  const r = records(acts, sport);
  const runs = state.all.filter((a) => a.sport === 'run');
  const showRun = sport === 'all' || sport === 'run';

  if (runs.length && showRun) {
    const be = bestEfforts(state.all, state.details);
    const analysed = runs.filter((a) => (state.details.get(a.id) || {}).full).length;
    put(root, levelCard(), timelineCard(), racesCard(runs), effortsCard(be, analysed, runs.length));
  } else if (acts.some((a) => a.race)) {
    put(root, racesCard(acts));
  }

  put(root, 
    card('Records personnels', 'Calculés sur tes activités complètes',
      h('div', { class: 'grid cols-3' },
        rec('Plus longue distance', r.longest ? F.dist(r.longest.dist, 2) : '', r.longest),
        rec('Plus longue durée', r.longestTime ? F.hm(r.longestTime.moving) : '', r.longestTime),
        rec('Plus gros dénivelé', r.climb ? F.elev(r.climb.elev) : '', r.climb),
        rec(sport === 'ride' || (r.fastest && r.fastest.sport === 'ride') ? 'Vitesse moyenne max. (≥ 20 km)' : 'Meilleure allure (≥ 5 km)', r.fastest ? F.speed(r.fastest.speed, r.fastest.sport) : '', r.fastest),
        rec('Semaine la plus chargée', r.bestWeek ? F.dist(r.bestWeek.dist, 1) : '', r.bestWeek && r.bestWeek.dist ? r.bestWeek.items[0] : null, r.bestWeek ? `Semaine du ${fmtDate(r.bestWeek.start, 'med')} · ${r.bestWeek.count} séances` : ''),
        rec('Mois le plus chargé', r.bestMonth ? F.dist(r.bestMonth.dist, 0) : '', r.bestMonth && r.bestMonth.dist ? r.bestMonth.items[0] : null, r.bestMonth ? new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(r.bestMonth.start) : '')
      )
    )
  );
}

function levelCard() {
  const v = currentVdot(state.all, state.details);
  if (!v) return null;
  const paces = trainingPaces(v.v);
  const rows = [
    ['Facile', 'Footing, récupération, sortie longue', paces.easy],
    ['Marathon', 'Allure spécifique marathon', paces.marathon],
    ['Seuil', 'Tempo, blocs de 8–20 min', paces.threshold],
    ['Intervalles (VMA)', 'Répétitions de 2–5 min', paces.interval],
    ['Répétitions', 'Courtes accélérations, 200–400 m', paces.repetition],
  ];
  const range = (p) => `${F.speed(p.slow, 'run', false)} – ${F.speed(p.fast, 'run', false)} /${F.distUnit()}`;
  const targets = [['5 km', 5000], ['10 km', 10000], ['Semi-marathon', 21097.5], ['Marathon', 42195]];
  const source = v.source === 'effort'
    ? `D’après ton meilleur effort récent : ${EFFORTS.find((e) => e.name === v.effort.name)?.label || v.effort.name} en ${F.clock(v.effort.elapsed_time)} le ${fmtDate(v.from.ts, 'med')}`
    : v.source === 'race'
      ? `D’après ta compétition « ${v.from.name} » le ${fmtDate(v.from.ts, 'med')}`
      : 'Estimation d’après tes sorties entières (l’analyse approfondie affinera ce chiffre)';
  return h('div', { class: 'grid cols-2' },
    card(labelWithHelp('Niveau de course (VDOT)', 'vdot'), source,
      h('div', { style: 'display:flex;align-items:baseline;gap:10px;margin-bottom:14px' }, h('span', { style: 'font-size:44px;font-weight:850;letter-spacing:-.03em' }, F.num(v.v, 1)), h('span', { class: 'muted' }, 'VDOT')),
      h('h3', { class: 'card-h' }, 'Temps équivalents'),
      h('div', { class: 'grid cols-2', style: 'margin-top:6px' }, targets.map(([l, d]) => {
        const t = timeForVdot(v.v, d);
        return h('div', { class: 'rec' }, h('span', { class: 'k' }, l), h('span', { class: 'v' }, F.clock(t)), h('span', { class: 'w' }, F.speed(d / t, 'run')));
      })),
      h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:10px' }, 'Modèle de Jack Daniels. Les équivalences supposent un entraînement adapté à la distance : confiance bonne du 5 km au semi, plus faible au marathon.')
    ),
    card('Allures d’entraînement', 'Calculées pour ton VDOT',
      h('table', { class: 'pace-table' }, h('tbody', null, rows.map(([n, d, p]) => h('tr', null, h('td', null, n, h('small', null, d)), h('td', null, range(p)))))),
      h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:10px' }, 'À ajuster selon le terrain, la chaleur, la fatigue. Le ressenti prime sur l’allure en côte ou par vent fort.')
    )
  );
}

function timelineCard() {
  const pts = vdotTimeline(state.all, state.details);
  if (pts.length < 3) return null;
  const box = h('div');
  requestAnimationFrame(() =>
    lineChart(box, {
      height: 200, series: [{ name: 'VDOT', color: '#fc4c02', points: pts, area: true }],
      xFormat: (t) => new Intl.DateTimeFormat('fr-FR', { month: 'short', year: '2-digit' }).format(new Date(t)),
      yFormat: (v) => F.num(v, 1),
    })
  );
  const first = pts[0].y, last = pts[pts.length - 1].y;
  return card('Évolution du niveau', `Meilleur VDOT glissant sur 90 jours : ${last >= first ? '+' : '−'}${F.num(Math.abs(last - first), 1)} point${Math.abs(last - first) >= 2 ? 's' : ''} sur la période${pts.estimated ? ' (estimation d’après tes sorties entières, affinée par l’analyse approfondie)' : ''}`, box);
}

function racesCard(list) {
  const races = list.filter((a) => a.race).sort((x, y) => y.ts - x.ts);
  if (!races.length) {
    return card('Compétitions', null, h('p', { class: 'muted', style: 'font-size:13.5px' }, 'Aucune course marquée « Compétition » dans Strava. Choisis ce type de course dans l’activité sur Strava pour la retrouver ici, avec ton niveau estimé.'));
  }
  const cls = (a) => RUN_WINDOWS.find((w) => a.dist >= w.min && a.dist <= w.max)?.label || null;
  const bestOf = {};
  for (const a of races) {
    const k = cls(a);
    if (k && (!bestOf[k] || a.speed > bestOf[k].speed)) bestOf[k] = a;
  }
  return card('Compétitions', `${races.length} course${races.length > 1 ? 's' : ''} marquée${races.length > 1 ? 's' : ''} « Compétition » sur Strava`,
    races.slice(0, 12).map((a) => h('a', { class: 'item', href: `#/activite/${a.id}` },
      h('div', null,
        h('div', { class: 't' }, a.name, bestOf[cls(a)] === a && h('span', { class: 'pill good', style: 'margin-left:8px' }, `Record ${cls(a)}`)),
        h('div', { class: 's' }, `${fmtDate(a.ts, 'med')} · ${F.dist(a.dist, 2)}${a.sport === 'run' ? ` · VDOT ${F.num(vdotOf(a.dist, a.moving), 1)}` : ''}`)),
      h('div', { class: 'r' }, F.clock(a.moving), h('small', null, F.speed(a.speed, a.sport))))));
}

function effortsCard(be, analysed, total) {
  const withBest = be.filter((e) => e.best);
  const note = analysed < total ? `Analyse en cours : ${analysed} course${analysed > 1 ? 's' : ''} sur ${total} (les plus récentes d’abord, dans la limite des quotas Strava).` : `${total} courses analysées.`;
  if (!withBest.length) {
    return card('Meilleurs efforts', note, empty('Les meilleurs efforts apparaissent dès que les premières courses sont analysées. Laisse la page ouverte quelques instants.'));
  }
  const chart = h('div');
  const pick = withBest.find((e) => e.name === chartEffort) || withBest[0];
  const draw = (name) => {
    chartEffort = name;
    const e = withBest.find((x) => x.name === name) || withBest[0];
    const pts = e.history.map((p) => ({ x: p.x, y: p.y }));
    if (pts.length === 1) pts.push({ x: Date.now(), y: pts[0].y });
    lineChart(chart, {
      height: 190, series: [{ name: e.label, color: '#fc4c02', points: pts, area: true }], yFormat: (v) => F.clock(v),
      xFormat: (t) => fmtDate(new Date(t), 'med'),
    });
  };
  const body = h('div', null,
    h('div', { class: 'grid cols-4' }, be.map((e) => e.best
      ? h('button', { class: 'rec', type: 'button', onclick: () => (location.hash = `#/activite/${e.best.act.id}`) }, h('span', { class: 'k' }, e.label), h('span', { class: 'v' }, F.clock(e.best.t)), h('span', { class: 'w' }, `${F.speed(e.d / e.best.t, 'run')} · ${fmtDate(e.best.act.ts, 'med')}`))
      : h('div', { class: 'rec empty' }, h('span', { class: 'k' }, e.label), h('span', { class: 'v' }, '—')))),
    h('h3', { class: 'card-h', style: 'margin-top:22px' }, 'Progression du record'),
    h('div', { style: 'margin:8px 0' }, seg(withBest.map((e) => [e.name, e.label]), pick.name, draw)),
    chart);
  requestAnimationFrame(() => draw(pick.name));
  return card('Meilleurs efforts', note, body);
}
