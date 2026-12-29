// Santé et récupération : risque de surcharge, signaux d'alerte, ratio aigu/chronique et charge conseillée.
import { weekBuckets } from '../analytics.js';
import { barChart, lineChart, ring } from '../charts.js';
import * as F from '../format.js';
import { healthReport } from '../health.js';
import { profile, state } from '../state.js';
import { card, empty, labelWithHelp } from '../ui.js';
import { fmtDate, h, put } from '../util.js';

const TONE = { good: '#1f9d6b', warn: '#f2a516', bad: '#e5484d' };
const f1 = (v) => F.num(v, 1);

export function healthView(root) {
  if (state.all.length < 5) return put(root, card('Health and recovery', null, empty('A few weeks of activities are needed to assess your load.')));
  const r = healthReport(state.all, { hrMax: profile().hrMax });
  const m = r.metrics;
  const tone = r.level.tone;

  const hero = h('section', { class: 'card lv-hero' },
    h('div', { class: 'lv-ring', role: 'img', 'aria-label': `Overload risk: ${r.level.name}` }, ring({ value: Math.min(1, Math.max(0.08, r.score / 6)), color: TONE[tone], center: [r.level.name, 'risque'] })),
    h('div', { class: 'lv-hero-text' },
      h('div', { class: 'eyebrow' }, 'Overload risk'),
      h('h2', { class: 'hello' }, r.level.name),
      h('p', { class: 'hero-sub' }, r.flags.filter((x) => x.points > 0).length
        ? `${r.flags.filter((x) => x.points > 0).length} signal${r.flags.filter((x) => x.points > 0).length > 1 ? 's' : ''} to watch over your last 7 training days.`
        : 'No warning sign: your load is rising in a controlled way.')));

  const flags = card('Signals', 'What your last 7 to 35 days show',
    r.flags.length
      ? h('div', { class: 'stack' }, r.flags.map((x) => h('div', { class: `callout ${x.tone === 'ok' ? '' : x.tone}` }, h('b', null, x.title), h('span', { style: 'font-size:13.5px' }, x.text))))
      : h('div', { class: 'callout good' }, h('b', null, 'All clear'), h('span', { style: 'font-size:13.5px' }, 'Gradual load increase, rest days present, intensity spread out: keep going.')));

  const stat = (k, v, s) => h('div', { class: 'stat' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v), h('div', { class: 'muted', style: 'font-size:12px' }, s));
  const stats = h('div', { class: 'stats stats-4' },
    stat(labelWithHelp('Acute/chronic ratio', 'acwr'), m.acwr != null ? F.num(m.acwr, 2) : '—', 'target zone 0.8 to 1.3'),
    stat(labelWithHelp('Load ramp', 'ramp'), m.ramp != null ? `×${f1(m.ramp)}` : '—', '7 days vs 4 weeks'),
    stat(labelWithHelp('Monotony', 'monotony'), m.monotony != null ? f1(m.monotony) : '—', 'guide: under 2'),
    stat('Rest days', `${m.restDays14} / 14`, m.streak > 1 ? `${m.streak} active days in a row` : 'at least 2 advised'));

  const acwrBox = h('div');
  const loadBox = h('div');
  const weeks = weekBuckets(state.all, 8);
  const top = Math.max(2, ...r.acwrSeries.map((p) => p.y));
  requestAnimationFrame(() => {
    lineChart(acwrBox, {
      height: 200, yMin: 0, yMax: Math.ceil(top * 4) / 4, smooth: true,
      series: [{ name: 'Ratio', color: '#fc4c02', points: r.acwrSeries, width: 2.4 }],
      bands: [{ from: 0.8, to: 1.3, color: '#1f9d6b' }, { from: 1.5, to: 4, color: '#e5484d' }],
      xFormat: (t) => fmtDate(new Date(t), 'short'), yFormat: (v) => F.num(v, 2),
    });
    barChart(loadBox, {
      height: 190, format: (v) => `${Math.round(v)} pts`, tickFormat: (v) => Math.round(v),
      data: weeks.map((w) => ({ label: fmtDate(w.start, 'short'), value: w.load, tip: `<b>Week of ${fmtDate(w.start, 'short')}</b><br>Load ${Math.round(w.load)} pts · ${w.count} session${w.count > 1 ? 's' : ''}` })),
    });
  });

  const n = r.next;
  const next = card('Next week', 'Advised load from your risk level and recent average',
    n
      ? h('div', { class: 'callout good' },
        h('b', null, `${n.lo} to ${n.hi} load points`),
        h('span', { style: 'font-size:13.5px' }, `${n.hoursLo ? `That is about ${f1(n.hoursLo)} to ${f1(n.hoursHi)} h of training at your recent pace. ` : ''}This week: ${Math.round(m.L7)} points.${r.level.name === 'High' ? ' Recovery first: short, easy sessions.' : r.level.name === 'Moderate' ? ' Keep volume steady, with no extra session.' : ' You can increase by 5 to 10 % if you feel good.'}`))
      : empty('Not enough recent data.'),
    h('ul', { class: 'lv-tips' },
      h('li', null, '10 % rule: do not increase volume or longest outing by more than 10 % per week.'),
      h('li', null, 'One full rest day per week, two if you are over 45 or returning.'),
      h('li', null, 'About 80 % of your time in easy endurance, 20 % in hard sessions 48 h apart.'),
      h('li', null, 'Pain lasting more than 3 days: cut back, then see a health professional.')));

  put(root,
    hero, flags, stats,
    h('div', { class: 'grid cols-2' },
      card('Acute/chronic ratio', 'Last 16 weeks: green = controlled progress (0.8 to 1.3), red = higher risk (above 1.5)', acwrBox),
      card('Weekly load', 'Last 8 weeks, all disciplines', loadBox)),
    next,
    h('p', { class: 'muted', style: 'font-size:12.5px' }, 'These guides (acute/chronic ratio, Foster monotony, 10 % rule) are statistical indicators from sports literature, computed from your estimated load: they replace neither how you feel nor medical advice.'));
}
