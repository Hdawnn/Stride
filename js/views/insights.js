import { cumulativeByYear, efficiencySeries, fitnessSeries, intensityBins, monthBuckets, totals, weekBuckets } from '../analytics.js';
import { feelByForm } from '../journal.js';
import { totalSteps } from '../steps.js';
import { barChart, calendarChart, donut, lineChart } from '../charts.js';
import * as F from '../format.js';
import { SPORTS } from '../sports.js';
import { profile, state, visible } from '../state.js';
import { card, empty, legend, labelWithHelp } from '../ui.js';
import { addDays, dayKey, fmtDate, h, put, startOfWeek } from '../util.js';

const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const YEAR_COLORS = ['#fc4c02', '#2f80ed', '#a7a39b', '#7c9a2d'];

export function insights(root) {
  const acts = visible();
  if (!acts.length) return put(root, card('Insights', null, empty('No activity.')));

  // Calendrier : 53 semaines
  const calBox = h('div');
  const start = addDays(startOfWeek(new Date()), -52 * 7);
  const values = new Map();
  for (const a of acts) values.set(dayKey(a.ts), (values.get(dayKey(a.ts)) || 0) + a.moving);

  // Jour de semaine / heure
  const wd = WD.map((l, i) => ({ label: l, items: acts.filter((a) => (new Date(a.ts).getDay() + 6) % 7 === i) }));
  const wdBox = h('div');
  const hrs = Array.from({ length: 24 }, (_, i) => ({ label: `${i} h`, value: acts.filter((a) => new Date(a.ts).getHours() === i).length }));
  const hourBox = h('div');

  // Mensuel
  const months = monthBuckets(acts, 12);
  const monthBox = h('div');

  // Cumul annuel
  const nowY = new Date().getFullYear();
  const years = [nowY, nowY - 1, nowY - 2].filter((y) => acts.some((a) => new Date(a.ts).getFullYear() === y));
  const cum = cumulativeByYear(acts, years);
  const cumBox = h('div');

  // Répartition
  const bySport = Object.keys(SPORTS).map((s) => ({ label: SPORTS[s].label, color: SPORTS[s].color, value: acts.filter((a) => a.sport === s).reduce((t, a) => t + a.moving, 0) })).filter((x) => x.value > 0);
  const sportBox = h('div', { class: 'donut-row' });
  const bins = intensityBins(acts, profile().hrMax);
  const binTot = bins.reduce((t, b) => t + b.sec, 0);
  const binBox = h('div', { class: 'donut-row' });

  // Efficacité
  const eff = efficiencySeries(acts);
  const effBox = h('div');

  // Course à pied : répartition des distances et plus longue sortie par mois
  const runs = acts.filter((a) => a.sport === 'run');
  const distBox = h('div');
  const longBox = h('div');
  const BINS = [['< 5 km', 0, 5], ['5–8', 5, 8], ['8–12', 8, 12], ['12–16', 12, 16], ['16–21', 16, 21], ['21–30', 21, 30], ['30+', 30, Infinity]];
  const distBins = BINS.map(([label, lo, hi]) => ({ label, value: runs.filter((a) => a.dist / 1000 >= lo && a.dist / 1000 < hi).length }));
  const longest = monthBuckets(runs, 12).map((m) => ({ label: new Intl.DateTimeFormat('en-GB', { month: 'short' }).format(m.start), value: Math.max(0, ...m.items.map((a) => a.dist)), tip: m.items.length ? `<b>${new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(m.start)}</b><br>Longest: ${F.dist(Math.max(...m.items.map((a) => a.dist)), 1)}` : '' }));

  put(root, 
    card('Consistency', 'Activity time per day over the last 12 months · click a day to open the outing', h('div', { class: 'scroll-x', tabindex: '0', role: 'region', 'aria-label': 'Activity calendar (scrollable)' }, calBox)),
    h('div', { class: 'grid cols-2' },
      card('Monthly volume', 'Last 12 months', monthBox),
      card(`Yearly cumulative (${F.distUnit()})`, 'Compare this year with previous ones', cumBox, legend(cum.map((c, i) => [String(c.year), YEAR_COLORS[i]])))
    ),
    h('div', { class: 'grid cols-2' },
      card('Days of the week', 'Number of sessions per day', wdBox),
      card('Time of day', 'Number of sessions by start hour', hourBox)
    ),
    h('div', { class: 'grid cols-2' },
      card('By discipline', 'By activity time', sportBox),
      card('Intensity split', `From each outing’s average HR (max HR ${profile().hrMax}), approximate`, binTot ? binBox : empty('No heart rate data.'))
    ),
    eff.length > 2 && card(labelWithHelp('Aerobic efficiency (running)', 'efficiency'), 'Speed (m/min) per heartbeat, monthly average. A rise means you run faster at the same HR.', effBox),
    runs.length > 4 && h('div', { class: 'grid cols-2' },
      card('Running distances', 'Number of runs per distance band (km)', distBox),
      card('Longest outing per month', 'Running, last 12 months', longBox)),
    stepsCard(acts),
    feelCard()
  );

  requestAnimationFrame(() => {
    calendarChart(calBox, {
      values, start, weeks: 53, keyOf: dayKey, format: (v) => `${F.hm(v)} of activity`,
      // un clic sur un jour ouvre la première sortie de la journée
      onSelect: (k) => {
        const a = acts.find((x) => dayKey(x.ts) === k);
        if (a) location.hash = `#/activite/${a.id}`;
      },
    });
    barChart(monthBox, {
      height: 200, format: (v) => `${F.num(F.distVal(v), 0)} ${F.distUnit()}`, tickFormat: (v) => F.num(F.distVal(v)),
      data: months.map((m) => ({ label: new Intl.DateTimeFormat('en-GB', { month: 'short' }).format(m.start), value: m.dist, tip: `<b>${new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(m.start)}</b><br>${F.dist(m.dist, 0)} · ${F.hm(m.moving)} · ${m.count} sessions` })),
    });
    lineChart(cumBox, {
      height: 200, yMin: 0,
      series: cum.map((c, i) => ({ name: String(c.year), color: YEAR_COLORS[i], points: c.points.map((p) => ({ x: p.x, y: F.distVal(p.y) })), width: i ? 1.6 : 2.4 })),
      xFormat: (d) => fmtDate(new Date(nowY, 0, Math.round(d)), 'short'),
      yFormat: (v) => F.num(v),
    });
    barChart(wdBox, { height: 180, format: (v) => `${v} sessions`, tickFormat: (v) => v, data: wd.map((d) => ({ label: d.label, value: d.items.length, tip: `<b>${d.label}</b><br>${d.items.length} sessions · ${F.dist(totals(d.items).dist, 0)}` })) });
    barChart(hourBox, { height: 180, format: (v) => `${v} sessions`, tickFormat: (v) => v, labelEvery: 3, data: hrs });
    donut(sportBox, { slices: bySport, format: F.hm, center: F.hm(bySport.reduce((t, x) => t + x.value, 0)) });
    sportBox.append(h('ul', null, bySport.map((x) => h('li', null, h('span', { class: 'dot', style: `background:${x.color}` }), x.label, h('b', null, F.hm(x.value))))));
    if (binTot) {
      donut(binBox, { slices: bins.map((b) => ({ label: b.label, color: b.color, value: b.sec })), format: F.hm, center: [`${Math.round(((bins[0].sec + bins[1].sec) / binTot) * 100)} %`, 'under 80 % max HR'] });
      binBox.append(h('ul', null, bins.map((b) => h('li', null, h('span', { class: 'dot', style: `background:${b.color}` }), `${b.label} `, h('span', { class: 'muted' }, b.hint), h('b', null, `${Math.round((b.sec / binTot) * 100)} %`)))));
    }
    if (runs.length > 4) {
      barChart(distBox, { height: 180, format: (v) => `${v} outings`, tickFormat: (v) => v, data: distBins });
      barChart(longBox, { height: 180, format: (v) => `${F.num(F.distVal(v), 1)} ${F.distUnit()}`, tickFormat: (v) => F.num(F.distVal(v)), data: longest });
    }
    if (eff.length > 2) {
      lineChart(effBox, { height: 200, series: [{ name: 'Efficiency', color: '#2f80ed', points: eff, area: true }], xFormat: (t) => new Intl.DateTimeFormat('en-GB', { month: 'short', year: '2-digit' }).format(new Date(t)), yFormat: (v) => v.toFixed(2) });
    }
  });
}

// Pas calculés par semaine (course et marche), 12 dernières semaines.
function stepsCard(acts) {
  const weeks = weekBuckets(acts, 12).map((w) => ({ w, t: totalSteps(w.items) }));
  const all = totalSteps(acts.filter((a) => a.ts >= Date.now() - 84 * 864e5));
  if (!all.steps) return null;
  const box = h('div');
  requestAnimationFrame(() =>
    barChart(box, {
      height: 190, format: (v) => `${F.num(v, 0)} steps`, tickFormat: (v) => (v >= 1000 ? `${F.num(v / 1000, 0)} k` : v),
      data: weeks.map(({ w, t }) => ({ label: fmtDate(w.start, 'short'), value: t.steps, tip: `<b>Week of ${fmtDate(w.start, 'short')}</b><br>≈ ${F.num(t.steps, 0)} steps · ${t.count} outing${t.count > 1 ? 's' : ''}` })),
    }));
  return card(labelWithHelp('Steps per week', 'steps'), `Running and walking, last 12 weeks: ≈ ${F.num(Math.round(all.steps / 12), 0)} steps per week on average (${Math.round((all.measured / all.steps) * 100)} % from the cadence measured by your watch)`, box);
}

// Ressenti moyen selon la fraîcheur du jour : montre à quel état de forme tu te sens le mieux.
function feelCard() {
  const res = feelByForm(state.journal, state.all, fitnessSeries(state.all));
  const need = 8;
  if (res.total < need) {
    return card('Feeling and form', `${res.total} outing${res.total > 1 ? 's' : ''} rated out of ${need} needed`,
      h('p', { class: 'muted', style: 'font-size:13.5px' }, 'Open an activity and rate how it felt from 1 to 5: from 8 rated outings, Stride shows the form in which you feel best.'));
  }
  const box = h('div');
  const best = res.buckets.filter((b) => b.n >= 2).sort((x, y) => y.avg - x.avg)[0];
  requestAnimationFrame(() =>
    barChart(box, {
      height: 190, format: (v) => `${v.toFixed(1)} / 5`, tickFormat: (v) => v.toFixed(0),
      data: res.buckets.map((b) => ({ label: b.label, value: b.avg || 0, tip: `<b>${b.label}</b> (${b.hint})<br>${b.n ? `${b.avg.toFixed(1)} / 5 over ${b.n} outing${b.n > 1 ? 's' : ''}` : 'no rated outing'}` })),
    }));
  return card('Feeling and form', `Average feeling (1 to 5) by your form on the day, over ${res.total} rated outings`, box,
    best && h('p', { style: 'margin-top:10px;font-size:13.5px' }, `You feel best when you are “${best.label.toLowerCase()}” (${best.hint}): ${best.avg.toFixed(1)} / 5.`));
}

