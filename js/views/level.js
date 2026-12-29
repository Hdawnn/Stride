// Mon niveau : questionnaire en trois étapes, puis indice sur 100 par discipline, projections et conseils.
import { lineChart } from '../charts.js';
import * as F from '../format.js';
import { LEVELS, analyseLevel, gradeOf, invert, levelHistory, projectScore, SCALES } from '../level.js';
import { currentVdot, timeForVdot, vdotOf } from '../running.js';
import { SPORTS } from '../sports.js';
import { profile, saveSettings, state } from '../state.js';
import { card, dot, progress, ring, seg } from '../ui.js';
import { h, icon, put } from '../util.js';

const YEARS = [[0.5, 'Less than a year'], [2, '1 to 3 years'], [5, '3 to 7 years'], [10, 'More than 7 years']];
const GOALS = [
  ['health', 'Health and enjoyment', 'Stay active, with no performance pressure'],
  ['progress', 'Improve', 'Gain endurance and speed at my own pace'],
  ['compete', 'Compete', 'Chase times and races'],
];
const INJURY = [
  ['none', 'None', 'I train without pain'],
  ['light', 'Slight niggle', 'Pain that comes back now and then'],
  ['yes', 'Current injury', 'I am returning or being treated'],
];
const SEX = { f: 'Female', m: 'Male', x: 'Not specified' };
const DEFAULTS = { sex: undefined, years: 2, sessions: 3, focus: '', injury: 'none', goal: 'progress' };
const label = (list, v) => (list.find(([k]) => k === v) || [])[1] || '';
let picked = null;

export function level(root) {
  const holder = h('div', { class: 'stack' });
  let editing = !state.settings.profileQ;
  let step = 0;
  const draft = { ...DEFAULTS, ...(state.settings.profileQ || {}) };

  const draw = () => {
    holder.replaceChildren(...[editing ? wizard() : results()].flat());
    window.scrollTo({ top: 0 });
  };

  // ---------- Questionnaire ----------
  const present = () => ['run', 'ride', 'swim', 'walk'].filter((s) => state.all.some((a) => a.sport === s));

  function num(key, text, min, max, unit, hint) {
    return h('label', { class: 'field' }, text,
      h('input', { type: 'number', min, max, inputmode: 'decimal', step: key === 'weight' ? 0.5 : 1, value: draft[key] ?? '', placeholder: unit, 'aria-label': `${text} (${unit})`, oninput: (e) => { draft[key] = e.target.value === '' ? undefined : Number(e.target.value); } }),
      hint && h('small', null, hint));
  }

  function options(key, list) {
    const box = h('div', { class: 'lv-opts', role: 'group' });
    const paint = () => [...box.children].forEach((b, i) => b.setAttribute('aria-pressed', String(list[i][0] === draft[key])));
    list.forEach(([v, title, hint]) => box.append(h('button', { type: 'button', class: 'lv-opt', onclick: () => { draft[key] = v; paint(); } }, h('b', null, title), h('span', null, hint))));
    paint();
    return box;
  }

  const STEPS = [
    {
      title: 'You',
      sub: 'Age and sex are used to compare your performances with a reference adult; weight is used for cycling power-to-weight.',
      body: () => [
        h('div', { class: 'grid cols-2' }, num('age', 'Age', 12, 90, 'years'), num('weight', 'Weight', 30, 200, 'kg')),
        h('div', { class: 'field' }, 'Sex', seg(Object.entries(SEX), draft.sex, (v) => (draft.sex = v)), h('small', null, '“Not specified”: no sex-related correction.')),
      ],
      check: () => {
        if (!(draft.age >= 12 && draft.age <= 90)) return 'Enter your age (12 to 90).';
        if (!(draft.weight >= 30 && draft.weight <= 200)) return 'Enter your weight (30 to 200 kg).';
        if (!draft.sex) return 'Choose an option for sex.';
        return '';
      },
    },
    {
      title: 'Your training',
      sub: 'These answers set the estimated rate of progress and the advice.',
      body: () => [
        h('label', { class: 'field' }, 'How long have you been training regularly?',
          h('select', { onchange: (e) => (draft.years = Number(e.target.value)) }, YEARS.map(([v, l]) => h('option', { value: v, selected: v === draft.years }, l)))),
        h('div', { class: 'field' }, 'Sessions per week you want to do (all disciplines)', seg([[2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6 or more']], draft.sessions, (v) => (draft.sessions = v))),
        h('label', { class: 'field' }, 'Priority discipline',
          h('select', { onchange: (e) => (draft.focus = e.target.value) }, [h('option', { value: '' }, 'None in particular'), ...present().map((s) => h('option', { value: s, selected: s === draft.focus }, SPORTS[s].label))])),
        h('div', { class: 'field' }, 'Injury or niggle', options('injury', INJURY)),
      ],
      check: () => '',
    },
    {
      title: 'Your goal',
      sub: 'A health goal gives more cautious projections; a performance goal assumes faster progress.',
      body: () => [h('div', { class: 'field' }, 'What motivates you most?', options('goal', GOALS))],
      check: () => '',
    },
  ];

  function wizard() {
    const s = STEPS[step];
    const err = h('p', { class: 'lv-err', role: 'alert' });
    const last = step === STEPS.length - 1;
    const answered = Boolean(state.settings.profileQ);
    return card('My level', `Questionnaire · step ${step + 1} out of ${STEPS.length} : ${s.title}`,
      progress((step + 1) / STEPS.length),
      h('p', { class: 'muted', style: 'font-size:13.5px;margin:14px 0 16px' }, s.sub),
      h('div', { class: 'stack' }, ...s.body()),
      err,
      h('div', { class: 'toolbar', style: 'margin-top:8px' },
        step > 0 && h('button', { class: 'btn', type: 'button', onclick: () => { step--; draw(); } }, 'Back'),
        h('button', { class: 'btn primary', type: 'button', onclick: () => {
          const msg = s.check();
          if (msg) return (err.textContent = msg);
          if (!last) { step++; return draw(); }
          saveSettings({ profileQ: { ...draft } });
          editing = false;
          picked = draft.focus || null;
          draw();
        } }, last ? 'See my level' : 'Continue'),
        answered && h('button', { class: 'btn', type: 'button', onclick: () => { editing = false; draw(); } }, 'Cancel')));
  }

  // ---------- Résultats ----------
  function results() {
    const a = state.settings.profileQ;
    const vdot = currentVdot(state.all);
    const res = analyseLevel(state.all, a, { vdot, ftp: state.settings.ftp, hrMax: profile().hrMax });
    const ok = res.disciplines.filter((d) => d.status === 'ok');
    const hist = ok.length ? levelHistory(state.all, a, { ftp: state.settings.ftp, hrMax: profile().hrMax, vdotAt: (sub, end) => currentVdot(sub, end) }, 24) : [];
    const edit = h('button', { class: 'btn', type: 'button', onclick: () => { step = 0; editing = true; draw(); } }, 'Edit my answers');

    if (!ok.length) {
      return card('My level', null, h('div', { class: 'empty' }, 'At least 3 outings per discipline over the last 12 months are needed to estimate a level.'), h('div', { class: 'toolbar' }, edit));
    }
    if (!picked || !ok.some((d) => d.sport === picked)) picked = (ok.find((d) => d.sport === a.focus) || ok.slice().sort((x, y) => y.hours - x.hours)[0]).sport;

    const hero = h('section', { class: 'card lv-hero' },
      h('div', { class: 'lv-ring', role: 'img', 'aria-label': `Overall level: ${res.overall} out of 100, ${res.level}` }, ring({ value: res.overall / 100, color: 'var(--accent)', center: [String(res.overall), '/ 100'] })),
      h('div', { class: 'lv-hero-text' },
        h('div', { class: 'eyebrow' }, 'Overall level'),
        h('h2', { class: 'hello' }, res.level),
        h('p', { class: 'hero-sub' }, `Average score weighted by your training time over ${ok.length} discipline${ok.length > 1 ? 's' : ''}. 50 is a regular athlete, 80 a very good amateur.`),
        h('div', { class: 'lv-chips' }, [`${a.age} years`, SEX[a.sex], `${F.num(a.weight, 0)} kg`, label(YEARS, a.years), label(GOALS, a.goal)].filter(Boolean).map((t) => h('span', { class: 'pill ok' }, t))),
        h('div', { class: 'toolbar', style: 'margin-top:14px' }, edit)));

    const rows = res.disciplines.map((d) => (d.status === 'ok' ? gaugeRow(d) : h('div', { class: 'lv-row off' }, h('div', { class: 'lv-head' }, h('b', null, dot(d.sport), SPORTS[d.sport].label), h('span', { class: 'muted' }, 'Not enough data')), h('p', { class: 'muted', style: 'font-size:13px' }, `${d.count} outing${d.count > 1 ? 's' : ''} over 12 months (3 minimum).`))));
    const levels = card('Your level per discipline', 'Score out of 100: performance (55 %), recent volume (30 %), consistency (15 %)', h('div', { class: 'stack lv-rows' }, ...rows));

    const detail = h('div', { class: 'stack' });
    const drawDetail = () => detail.replaceChildren(detailCard(res, ok.find((d) => d.sport === picked), a, vdot, hist));
    const tabs = seg(ok.map((d) => [d.sport, SPORTS[d.sport].label.split(' ')[0]]), picked, (v) => { picked = v; drawDetail(); });
    drawDetail();

    return [
      hero,
      levels,
      historyCard(hist, ok),
      h('div', { class: 'toolbar' }, h('b', null, 'Projections and advice'), tabs),
      detail,
      h('p', { class: 'muted', style: 'font-size:12.5px' }, 'The score is a Stride estimate, not an official ranking or medical advice. Age and sex correction follows the principle of age-grading tables (approximate). Projections assume regular, injury-free training: they show a trend, not a promise.'),
    ];
  }

  function gaugeRow(d) {
    const color = SPORTS[d.sport].color;
    const fill = h('div', { class: 'lv-fill', style: `background:${color}` });
    const thumb = h('div', { class: 'lv-thumb', style: `border-color:${color}` }, h('span', null, String(d.score)));
    const track = h('div', { class: 'lv-track', role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': d.score, 'aria-label': `${SPORTS[d.sport].label} : ${d.score} out of 100, level ${d.level.toLowerCase()}` }, fill, thumb, [20, 40, 60, 80].map((t) => h('i', { class: 'lv-tick', style: `left:${t}%` })));
    requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = `${d.score}%`; thumb.style.left = `${d.score}%`; }));
    const part = (name, v) => h('div', { class: 'lv-part' }, h('span', null, name), progress((v ?? 0) / 100), h('b', null, v == null ? '—' : String(Math.round(v))));
    return h('div', { class: 'lv-row' },
      h('div', { class: 'lv-head' }, h('b', null, dot(d.sport), SPORTS[d.sport].label), h('span', { class: 'pill good' }, d.level)),
      track,
      h('div', { class: 'lv-scale', 'aria-hidden': 'true' }, LEVELS.map((n) => h('span', null, n))),
      h('div', { class: 'lv-parts' }, part('Performance', d.parts.perf), part('Volume', d.parts.volume), part('Consistency', d.parts.regularity)),
      h('details', { class: 'lv-facts' }, h('summary', null, 'How it is calculated'),
        h('ul', null, d.facts.map((f) => h('li', null, f))),
        h('p', { class: 'muted' }, `Performance reliability: ${d.confidence}.`)));
  }

  // Évolution de l'indice : toutes les disciplines sur 24 mois, reconstituée à partir de l'historique.
  function historyCard(hist, ok) {
    if (hist.length < 2) return null;
    const box = h('div', { class: 'lv-chart' });
    const fmt = new Intl.DateTimeFormat('en-GB', { month: 'short', year: '2-digit' });
    const all = hist.flatMap((p) => [p.overall, ...ok.map((d) => p[d.sport])]).filter(Number.isFinite);
    const series = [
      { name: 'Overall level', color: '#8b5cf6', points: hist.map((p) => ({ x: p.ts, y: p.overall })), width: 3 },
      ...ok.map((d) => ({ name: SPORTS[d.sport].label, color: SPORTS[d.sport].color, points: hist.filter((p) => Number.isFinite(p[d.sport])).map((p) => ({ x: p.ts, y: p[d.sport] })), width: 1.8 })),
    ];
    requestAnimationFrame(() =>
      lineChart(box, {
        height: 230, series, smooth: true,
        yMin: Math.max(0, Math.floor((Math.min(...all) - 6) / 10) * 10), yMax: Math.min(100, Math.ceil((Math.max(...all) + 6) / 10) * 10),
        xFormat: (t) => fmt.format(new Date(t)), yFormat: (v) => String(Math.round(v)),
      }));
    return card('Your level over time', 'Score computed at the end of each month, using only the activities known at that date',
      box,
      h('div', { class: 'legend', style: 'margin-top:8px' }, series.map((s) => h('span', null, h('span', { class: 'dot', style: `background:${s.color}` }), s.name))),
      h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:8px' }, 'Rebuilt from your history with your current answers (age, weight, FTP): indicative. Early months may be less reliable for lack of outings.'));
  }

  function detailCard(res, d, a, vdot, hist) {
    const color = SPORTS[d.sport].color;
    const delta = (v) => `${v - d.score >= 0 ? '+' : '−'}${Math.abs(v - d.score)}`;
    const stat = (k, v, s) => h('div', { class: 'stat' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v), s && h('div', { class: 'muted', style: 'font-size:12px' }, s));
    const box = h('div', { class: 'lv-chart' });
    const pts = (rate) => Array.from({ length: 13 }, (_, m) => ({ x: m, y: projectScore(d.score, rate, m) }));
    const DAYMS = 30.44 * 864e5;
    const past = hist.filter((p) => Number.isFinite(p[d.sport])).map((p) => ({ x: (p.ts - Date.now()) / DAYMS, y: p[d.sport] }));
    const showPast = past.length >= 2;
    const top = Math.min(100, Math.ceil((projectScore(d.score, d.rate * 1.5, 12) + 6) / 10) * 10);
    const bottom = Math.max(0, Math.floor((Math.min(d.score, ...past.map((p) => p.y)) - 8) / 10) * 10);
    const span = showPast ? Math.max(6, Math.ceil(-Math.min(...past.map((p) => p.x)) / (past.length > 12 ? 12 : 6)) * (past.length > 12 ? 12 : 6)) : 0;
    const step = span > 12 ? 12 : 6;
    const ticks = showPast ? Array.from({ length: (span + 12) / step + 1 }, (_, i) => -span + i * step) : [0, 3, 6, 9, 12];
    const narrow = window.innerWidth < 560;
    const tickList = narrow ? ticks.filter((t) => t === 0 || t === ticks[0] || t === 12) : ticks;
    requestAnimationFrame(() =>
      lineChart(box, {
        height: 230, yMin: bottom, yMax: top, smooth: true,
        series: [
          ...(showPast ? [{ name: 'History', color: '#6b7280', points: past, width: 2.2 }] : []),
          { name: 'Projection', color, points: pts(d.rate), width: 2.8 },
          { name: 'Cautious', color: '#7a766e', points: pts(d.rate * 0.5), dash: '4 3', width: 1.6 },
          { name: 'Optimistic', color: '#9aa7b5', points: pts(d.rate * 1.5), dash: '1 4', width: 1.8 },
        ],
        bands: LEVELS.map((n, i) => ({ from: i * 20, to: i * 20 + 20, color: i % 2 ? color : '#9aa7b5' })),
        xFormat: (m) => (Math.round(m) === 0 ? 'Today' : m < 0 ? `−${Math.abs(Math.round(m))} months` : `+${Math.round(m)} months`),
        yFormat: (v) => String(Math.round(v)),
        xTicks: tickList.map((m) => ({ x: m, label: m === 0 ? 'Today' : m < 0 ? `−${Math.abs(m)} months` : `+${m} months` })),
      })
    );

    const nextTxt = (() => {
      if (!d.next) return 'You are at the top of the scale: the aim is to consolidate and stay healthy.';
      const m = d.next.months;
      const when = !Number.isFinite(m) || m > 36 ? 'more than 3 years away at this rate: add consistency and volume to speed up' : m < 1 ? 'in less than a month' : `in about ${Math.round(m)} months`;
      return `Next tier: ${d.next.name} (${d.next.at}), ${when}.`;
    })();

    const run = d.sport === 'run' && vdot ? runTimes(d, a, vdot) : null;
    const cls = { warn: 'warn', good: 'good', tip: '' };
    return h('div', { class: 'stack' },
      card(`${SPORTS[d.sport].label}: projections`, 'Score over time: history (grey), projection (solid line), cautious and optimistic scenarios',
        h('div', { class: 'stats stats-4', style: 'margin-bottom:14px' },
          stat('Today', String(d.score), d.level),
          stat('In 3 months', String(d.projection.m3), delta(d.projection.m3)),
          stat('In 6 months', String(d.projection.m6), delta(d.projection.m6)),
          stat('In 12 months', String(d.projection.m12), delta(d.projection.m12))),
        box,
        h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:8px' }, `Background bands: ${LEVELS.map((n, i) => `${n} ${i * 20}–${i * 20 + 20}`).join(' · ')}.`),
        h('div', { class: 'callout', style: 'margin-top:14px' }, h('b', null, nextTxt), run && run.next && h('span', null, run.next)),
        run && run.table),
      card('Advice to improve', `${d.advice.length} lead${d.advice.length > 1 ? 's' : ''} from your data and answers`,
        h('div', { class: 'stack' }, d.advice.map((x) => h('div', { class: `callout ${cls[x.tone]}` }, h('b', null, x.title), h('span', { style: 'font-size:13.5px' }, x.text))))));
  }

  // Temps équivalents sur 5 km, 10 km et semi à partir de l'indice de course projeté (inverse du barème, puis ré-application de la correction âge/sexe).
  function runTimes(d, a, vdot) {
    const g = gradeOf(a);
    const at = (score) => invert(SCALES.runPerf, Math.min(100, score)) * g;
    const dist = [['5 km', 5000], ['10 km', 10000], ['Half marathon', 21097.5]];
    const cell = (v) => dist.map(([, m]) => F.clock(timeForVdot(v, m)));
    // la performance suit le score global avec un décalage constant : on projette le gain de performance du même rythme
    const gain = (m) => d.parts.perf != null ? projectScore(d.parts.perf, d.rate, m) : null;
    const rows = [['Today', vdot.v], ...(gain(6) != null ? [['In 6 months', at(gain(6))], ['In 12 months', at(gain(12))]] : [])];
    const nextPerf = d.next && d.parts.perf != null ? at(d.parts.perf + (d.next.at - d.score)) : null;
    const next = nextPerf ? `To gain these points through performance, aim for a 10 km in about ${F.clock(timeForVdot(nextPerf, 10000))} (VDOT ${F.num(nextPerf, 1)}).` : null;
    const raceLine = (() => {
      const r = state.settings.race;
      if (!r || !r.target || gain(12) == null) return null;
      const need = vdotOf(r.distance, r.target);
      const months = Math.max(0, (new Date(`${r.date}T00:00:00`) - Date.now()) / (30.44 * 864e5));
      const proj = at(gain(months));
      return h('p', { class: 'muted', style: 'font-size:13px;margin-top:10px' }, `Goal “${r.name}” (${F.clock(r.target)}): VDOT ${F.num(need, 1)} needed, ${F.num(proj, 1)} expected on race day on the projected path.`);
    })();
    const table = h('div', null,
      h('div', { class: 'scroll-x', tabindex: '0', role: 'region', 'aria-label': 'Projected equivalent times (scrollable)', style: 'margin-top:14px' },
        h('table', { class: 'laps' },
          h('thead', null, h('tr', null, h('th', null, 'Running level'), dist.map(([l]) => h('th', null, l)))),
          h('tbody', null, rows.map(([l, v]) => h('tr', null, h('td', null, l), cell(v).map((t) => h('td', null, t))))))),
      raceLine);
    return { next, table };
  }

  put(root, holder);
  draw();
}
