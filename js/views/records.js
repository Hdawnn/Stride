import { RUN_WINDOWS, records } from '../analytics.js';
import { lineChart } from '../charts.js';
import * as F from '../format.js';
import { currentVdot, timeForVdot, trainingPaces, vdotOf, vdotTimeline } from '../running.js';
import { state, visible } from '../state.js';
import { card, empty, labelWithHelp } from '../ui.js';
import { fmtDate, h, put } from '../util.js';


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
    put(root, levelCard(), timelineCard(), racesCard(runs));
  } else if (acts.some((a) => a.race)) {
    put(root, racesCard(acts));
  }

  put(root, 
    card('Personal records', 'Computed on your whole activities',
      h('div', { class: 'grid cols-3' },
        rec('Longest distance', r.longest ? F.dist(r.longest.dist, 2) : '', r.longest),
        rec('Longest duration', r.longestTime ? F.hm(r.longestTime.moving) : '', r.longestTime),
        rec('Biggest elevation gain', r.climb ? F.elev(r.climb.elev) : '', r.climb),
        rec(sport === 'ride' || (r.fastest && r.fastest.sport === 'ride') ? 'Top average speed (≥ 20 km)' : 'Best pace (≥ 5 km)', r.fastest ? F.speed(r.fastest.speed, r.fastest.sport) : '', r.fastest),
        rec('Biggest week', r.bestWeek ? F.dist(r.bestWeek.dist, 1) : '', r.bestWeek && r.bestWeek.dist ? r.bestWeek.items[0] : null, r.bestWeek ? `Week of ${fmtDate(r.bestWeek.start, 'med')} · ${r.bestWeek.count} sessions` : ''),
        rec('Biggest month', r.bestMonth ? F.dist(r.bestMonth.dist, 0) : '', r.bestMonth && r.bestMonth.dist ? r.bestMonth.items[0] : null, r.bestMonth ? new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(r.bestMonth.start) : '')
      )
    )
  );
}

function levelCard() {
  const v = currentVdot(state.all);
  if (!v) return null;
  const paces = trainingPaces(v.v);
  const rows = [
    ['Easy', 'Easy runs, recovery, long run', paces.easy],
    ['Marathon', 'Marathon-specific pace', paces.marathon],
    ['Threshold', 'Tempo, 8–20 min blocks', paces.threshold],
    ['Intervals (VO2max)', '2–5 min repeats', paces.interval],
    ['Repetitions', 'Short surges, 200–400 m', paces.repetition],
  ];
  const range = (p) => `${F.speed(p.slow, 'run', false)} – ${F.speed(p.fast, 'run', false)} /${F.distUnit()}`;
  const targets = [['5 km', 5000], ['10 km', 10000], ['Half marathon', 21097.5], ['Marathon', 42195]];
  const source = v.source === 'race'
    ? `From your race “${v.from.name}” on ${fmtDate(v.from.ts, 'med')}`
    : 'Estimated from your whole outings';
  return h('div', { class: 'grid cols-2' },
    card(labelWithHelp('Running level (VDOT)', 'vdot'), source,
      h('div', { style: 'display:flex;align-items:baseline;gap:10px;margin-bottom:14px' }, h('span', { style: 'font-size:44px;font-weight:850;letter-spacing:-.03em' }, F.num(v.v, 1)), h('span', { class: 'muted' }, 'VDOT')),
      h('h3', { class: 'card-h' }, 'Equivalent times'),
      h('div', { class: 'grid cols-2', style: 'margin-top:6px' }, targets.map(([l, d]) => {
        const t = timeForVdot(v.v, d);
        return h('div', { class: 'rec' }, h('span', { class: 'k' }, l), h('span', { class: 'v' }, F.clock(t)), h('span', { class: 'w' }, F.speed(d / t, 'run')));
      })),
      h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:10px' }, 'Jack Daniels model. Equivalents assume training suited to the distance: good confidence from 5 km to the half, lower for the marathon.')
    ),
    card('Training paces', 'Computed for your VDOT',
      h('table', { class: 'pace-table' }, h('tbody', null, rows.map(([n, d, p]) => h('tr', null, h('td', null, n, h('small', null, d)), h('td', null, range(p)))))),
      h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:10px' }, 'Adjust for terrain, heat and fatigue. Feel comes before pace uphill or in strong wind.')
    )
  );
}

function timelineCard() {
  const pts = vdotTimeline(state.all);
  if (pts.length < 3) return null;
  const box = h('div');
  requestAnimationFrame(() =>
    lineChart(box, {
      height: 200, series: [{ name: 'VDOT', color: '#fc4c02', points: pts, area: true }],
      xFormat: (t) => new Intl.DateTimeFormat('en-GB', { month: 'short', year: '2-digit' }).format(new Date(t)),
      yFormat: (v) => F.num(v, 1),
    })
  );
  const first = pts[0].y, last = pts[pts.length - 1].y;
  return card('Level over time', `Best 90-day rolling VDOT: ${last >= first ? '+' : '−'}${F.num(Math.abs(last - first), 1)} point${Math.abs(last - first) >= 2 ? 's' : ''} over the period${pts.estimated ? ' (estimated from your whole outings)' : ''}`, box);
}

function racesCard(list) {
  const races = list.filter((a) => a.race).sort((x, y) => y.ts - x.ts);
  if (!races.length) {
    return card('Races', null, h('p', { class: 'muted', style: 'font-size:13.5px' }, 'No run marked as a race in Strava. Set that type on the activity in Strava and import a new archive to see it here with your estimated level.'));
  }
  const cls = (a) => RUN_WINDOWS.find((w) => a.dist >= w.min && a.dist <= w.max)?.label || null;
  const bestOf = {};
  for (const a of races) {
    const k = cls(a);
    if (k && (!bestOf[k] || a.speed > bestOf[k].speed)) bestOf[k] = a;
  }
  return card('Races', `${races.length} race${races.length > 1 ? 's' : ''} marked as race on Strava`,
    races.slice(0, 12).map((a) => h('a', { class: 'item', href: `#/activite/${a.id}` },
      h('div', null,
        h('div', { class: 't' }, a.name, bestOf[cls(a)] === a && h('span', { class: 'pill good', style: 'margin-left:8px' }, `Record ${cls(a)}`)),
        h('div', { class: 's' }, `${fmtDate(a.ts, 'med')} · ${F.dist(a.dist, 2)}${a.sport === 'run' ? ` · VDOT ${F.num(vdotOf(a.dist, a.moving), 1)}` : ''}`)),
      h('div', { class: 'r' }, F.clock(a.moving), h('small', null, F.speed(a.speed, a.sport))))));
}
