// Mon niveau : questionnaire en trois étapes, puis indice sur 100 par discipline, projections et conseils.
import { lineChart } from '../charts.js';
import * as F from '../format.js';
import { LEVELS, analyseLevel, gradeOf, invert, projectScore, SCALES } from '../level.js';
import { currentVdot, timeForVdot, vdotOf } from '../running.js';
import { SPORTS } from '../sports.js';
import { profile, saveSettings, state } from '../state.js';
import { card, dot, progress, ring, seg } from '../ui.js';
import { h, icon, put } from '../util.js';

const YEARS = [[0.5, 'Moins d’un an'], [2, '1 à 3 ans'], [5, '3 à 7 ans'], [10, 'Plus de 7 ans']];
const GOALS = [
  ['health', 'Santé et plaisir', 'Bouger régulièrement, sans pression de performance'],
  ['progress', 'Progresser', 'Gagner en endurance et en vitesse, à mon rythme'],
  ['compete', 'Performer', 'Viser des chronos et des compétitions'],
];
const INJURY = [
  ['none', 'Aucune', 'Je m’entraîne sans douleur'],
  ['light', 'Gêne légère', 'Une douleur qui revient de temps en temps'],
  ['yes', 'Blessure en cours', 'Je suis en reprise ou en soin'],
];
const SEX = { f: 'Femme', m: 'Homme', x: 'Non précisé' };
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
      title: 'Toi',
      sub: 'L’âge et le sexe servent à comparer tes performances à celles d’un adulte de référence ; le poids sert au rapport puissance/poids en vélo.',
      body: () => [
        h('div', { class: 'grid cols-2' }, num('age', 'Âge', 12, 90, 'ans'), num('weight', 'Poids', 30, 200, 'kg')),
        h('div', { class: 'field' }, 'Sexe', seg(Object.entries(SEX), draft.sex, (v) => (draft.sex = v)), h('small', null, '« Non précisé » : aucune correction liée au sexe.')),
      ],
      check: () => {
        if (!(draft.age >= 12 && draft.age <= 90)) return 'Indique ton âge (entre 12 et 90 ans).';
        if (!(draft.weight >= 30 && draft.weight <= 200)) return 'Indique ton poids (entre 30 et 200 kg).';
        if (!draft.sex) return 'Choisis une option pour le sexe.';
        return '';
      },
    },
    {
      title: 'Ta pratique',
      sub: 'Ces réponses règlent la vitesse de progression estimée et les conseils.',
      body: () => [
        h('label', { class: 'field' }, 'Depuis combien de temps t’entraînes-tu régulièrement ?',
          h('select', { onchange: (e) => (draft.years = Number(e.target.value)) }, YEARS.map(([v, l]) => h('option', { value: v, selected: v === draft.years }, l)))),
        h('div', { class: 'field' }, 'Séances par semaine que tu souhaites faire (toutes disciplines)', seg([[2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6 ou plus']], draft.sessions, (v) => (draft.sessions = v))),
        h('label', { class: 'field' }, 'Discipline prioritaire',
          h('select', { onchange: (e) => (draft.focus = e.target.value) }, [h('option', { value: '' }, 'Aucune en particulier'), ...present().map((s) => h('option', { value: s, selected: s === draft.focus }, SPORTS[s].label))])),
        h('div', { class: 'field' }, 'Blessure ou gêne', options('injury', INJURY)),
      ],
      check: () => '',
    },
    {
      title: 'Ton objectif',
      sub: 'Un objectif orienté santé donne des projections plus prudentes ; un objectif de performance suppose une progression plus soutenue.',
      body: () => [h('div', { class: 'field' }, 'Qu’est-ce qui te motive le plus ?', options('goal', GOALS))],
      check: () => '',
    },
  ];

  function wizard() {
    const s = STEPS[step];
    const err = h('p', { class: 'lv-err', role: 'alert' });
    const last = step === STEPS.length - 1;
    const answered = Boolean(state.settings.profileQ);
    return card('Mon niveau', `Questionnaire · étape ${step + 1} sur ${STEPS.length} : ${s.title}`,
      progress((step + 1) / STEPS.length),
      h('p', { class: 'muted', style: 'font-size:13.5px;margin:14px 0 16px' }, s.sub),
      h('div', { class: 'stack' }, ...s.body()),
      err,
      h('div', { class: 'toolbar', style: 'margin-top:8px' },
        step > 0 && h('button', { class: 'btn', type: 'button', onclick: () => { step--; draw(); } }, 'Retour'),
        h('button', { class: 'btn primary', type: 'button', onclick: () => {
          const msg = s.check();
          if (msg) return (err.textContent = msg);
          if (!last) { step++; return draw(); }
          saveSettings({ profileQ: { ...draft } });
          editing = false;
          picked = draft.focus || null;
          draw();
        } }, last ? 'Voir mon niveau' : 'Continuer'),
        answered && h('button', { class: 'btn', type: 'button', onclick: () => { editing = false; draw(); } }, 'Annuler')));
  }

  // ---------- Résultats ----------
  function results() {
    const a = state.settings.profileQ;
    const vdot = currentVdot(state.all, state.details);
    const res = analyseLevel(state.all, a, { vdot, ftp: state.settings.ftp, hrMax: profile().hrMax });
    const ok = res.disciplines.filter((d) => d.status === 'ok');
    const edit = h('button', { class: 'btn', type: 'button', onclick: () => { step = 0; editing = true; draw(); } }, 'Modifier mes réponses');

    if (!ok.length) {
      return card('Mon niveau', null, h('div', { class: 'empty' }, 'Il faut au moins 3 sorties par discipline sur les 12 derniers mois pour estimer un niveau.'), h('div', { class: 'toolbar' }, edit));
    }
    if (!picked || !ok.some((d) => d.sport === picked)) picked = (ok.find((d) => d.sport === a.focus) || ok.slice().sort((x, y) => y.hours - x.hours)[0]).sport;

    const hero = h('section', { class: 'card lv-hero' },
      h('div', { class: 'lv-ring', role: 'img', 'aria-label': `Niveau général : ${res.overall} sur 100, ${res.level}` }, ring({ value: res.overall / 100, color: 'var(--accent)', center: [String(res.overall), '/ 100'] })),
      h('div', { class: 'lv-hero-text' },
        h('div', { class: 'eyebrow' }, 'Niveau général'),
        h('h2', { class: 'hello' }, res.level),
        h('p', { class: 'hero-sub' }, `Indice moyen pondéré par ton temps d’entraînement sur ${ok.length} discipline${ok.length > 1 ? 's' : ''}. 50 correspond à un pratiquant régulier, 80 à un très bon amateur.`),
        h('div', { class: 'lv-chips' }, [`${a.age} ans`, SEX[a.sex], `${F.num(a.weight, 0)} kg`, label(YEARS, a.years), label(GOALS, a.goal)].filter(Boolean).map((t) => h('span', { class: 'pill ok' }, t))),
        h('div', { class: 'toolbar', style: 'margin-top:14px' }, edit)));

    const rows = res.disciplines.map((d) => (d.status === 'ok' ? gaugeRow(d) : h('div', { class: 'lv-row off' }, h('div', { class: 'lv-head' }, h('b', null, dot(d.sport), SPORTS[d.sport].label), h('span', { class: 'muted' }, 'Pas assez de données')), h('p', { class: 'muted', style: 'font-size:13px' }, `${d.count} sortie${d.count > 1 ? 's' : ''} sur 12 mois (3 minimum).`))));
    const levels = card('Ton niveau par discipline', 'Indice sur 100 : performance (55 %), volume récent (30 %), régularité (15 %)', h('div', { class: 'stack lv-rows' }, ...rows));

    const detail = h('div', { class: 'stack' });
    const drawDetail = () => detail.replaceChildren(detailCard(res, ok.find((d) => d.sport === picked), a, vdot));
    const tabs = seg(ok.map((d) => [d.sport, SPORTS[d.sport].label.split(' ')[0]]), picked, (v) => { picked = v; drawDetail(); });
    drawDetail();

    return [
      hero,
      levels,
      h('div', { class: 'toolbar' }, h('b', null, 'Projections et conseils'), tabs),
      detail,
      h('p', { class: 'muted', style: 'font-size:12.5px' }, 'L’indice est une estimation interne à Stride, pas un classement officiel ni un avis médical. La correction d’âge et de sexe suit le principe des tables « age grading » (approximation). Les projections supposent un entraînement régulier et sans blessure : elles indiquent une tendance, pas une promesse.'),
    ];
  }

  function gaugeRow(d) {
    const color = SPORTS[d.sport].color;
    const fill = h('div', { class: 'lv-fill', style: `background:${color}` });
    const thumb = h('div', { class: 'lv-thumb', style: `border-color:${color}` }, h('span', null, String(d.score)));
    const track = h('div', { class: 'lv-track', role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': d.score, 'aria-label': `${SPORTS[d.sport].label} : ${d.score} sur 100, niveau ${d.level.toLowerCase()}` }, fill, thumb, [20, 40, 60, 80].map((t) => h('i', { class: 'lv-tick', style: `left:${t}%` })));
    requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = `${d.score}%`; thumb.style.left = `${d.score}%`; }));
    const part = (name, v) => h('div', { class: 'lv-part' }, h('span', null, name), progress((v ?? 0) / 100), h('b', null, v == null ? '—' : String(Math.round(v))));
    return h('div', { class: 'lv-row' },
      h('div', { class: 'lv-head' }, h('b', null, dot(d.sport), SPORTS[d.sport].label), h('span', { class: 'pill good' }, d.level)),
      track,
      h('div', { class: 'lv-scale', 'aria-hidden': 'true' }, LEVELS.map((n) => h('span', null, n))),
      h('div', { class: 'lv-parts' }, part('Performance', d.parts.perf), part('Volume', d.parts.volume), part('Régularité', d.parts.regularity)),
      h('details', { class: 'lv-facts' }, h('summary', null, 'Comment c’est calculé'),
        h('ul', null, d.facts.map((f) => h('li', null, f))),
        h('p', { class: 'muted' }, `Fiabilité de la performance : ${d.confidence}.`)));
  }

  function detailCard(res, d, a, vdot) {
    const color = SPORTS[d.sport].color;
    const delta = (v) => `${v - d.score >= 0 ? '+' : '−'}${Math.abs(v - d.score)}`;
    const stat = (k, v, s) => h('div', { class: 'stat' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v), s && h('div', { class: 'muted', style: 'font-size:12px' }, s));
    const box = h('div', { class: 'lv-chart' });
    const pts = (rate) => Array.from({ length: 13 }, (_, m) => ({ x: m, y: projectScore(d.score, rate, m) }));
    const top = Math.min(100, Math.ceil((projectScore(d.score, d.rate * 1.5, 12) + 6) / 10) * 10);
    const bottom = Math.max(0, Math.floor((d.score - 8) / 10) * 10);
    requestAnimationFrame(() =>
      lineChart(box, {
        height: 230, yMin: bottom, yMax: top, smooth: true,
        series: [
          { name: 'Projection', color, points: pts(d.rate), width: 2.8 },
          { name: 'Prudent', color: '#7a766e', points: pts(d.rate * 0.5), dash: '4 3', width: 1.6 },
          { name: 'Optimiste', color: '#9aa7b5', points: pts(d.rate * 1.5), dash: '1 4', width: 1.8 },
        ],
        bands: LEVELS.map((n, i) => ({ from: i * 20, to: i * 20 + 20, color: i % 2 ? color : '#9aa7b5' })),
        xFormat: (m) => (Math.round(m) === 0 ? 'Aujourd’hui' : `+${Math.round(m)} mois`),
        yFormat: (v) => String(Math.round(v)),
        xTicks: (window.innerWidth < 560 ? [0, 6, 12] : [0, 3, 6, 9, 12]).map((m) => ({ x: m, label: m === 0 ? 'Aujourd’hui' : `+${m} mois` })),
      })
    );

    const nextTxt = (() => {
      if (!d.next) return 'Tu es au niveau le plus haut de l’échelle : l’enjeu est de consolider et de rester en bonne santé.';
      const m = d.next.months;
      const when = !Number.isFinite(m) || m > 36 ? 'à plus de 3 ans à ce rythme : augmente régularité et volume pour accélérer' : m < 1 ? 'dans moins d’un mois' : `dans environ ${Math.round(m)} mois`;
      return `Prochain palier : ${d.next.name} (${d.next.at}), ${when}.`;
    })();

    const run = d.sport === 'run' && vdot ? runTimes(d, a, vdot) : null;
    const cls = { warn: 'warn', good: 'good', tip: '' };
    return h('div', { class: 'stack' },
      card(`${SPORTS[d.sport].label} : projections`, 'Évolution estimée de l’indice (trait plein), avec un scénario prudent et un scénario optimiste',
        h('div', { class: 'stats stats-4', style: 'margin-bottom:14px' },
          stat('Aujourd’hui', String(d.score), d.level),
          stat('Dans 3 mois', String(d.projection.m3), delta(d.projection.m3)),
          stat('Dans 6 mois', String(d.projection.m6), delta(d.projection.m6)),
          stat('Dans 12 mois', String(d.projection.m12), delta(d.projection.m12))),
        box,
        h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:8px' }, `Bandes de fond : ${LEVELS.map((n, i) => `${n} ${i * 20}–${i * 20 + 20}`).join(' · ')}.`),
        h('div', { class: 'callout', style: 'margin-top:14px' }, h('b', null, nextTxt), run && run.next && h('span', null, run.next)),
        run && run.table),
      card('Conseils pour progresser', `${d.advice.length} piste${d.advice.length > 1 ? 's' : ''} d’après tes données et tes réponses`,
        h('div', { class: 'stack' }, d.advice.map((x) => h('div', { class: `callout ${cls[x.tone]}` }, h('b', null, x.title), h('span', { style: 'font-size:13.5px' }, x.text))))));
  }

  // Temps équivalents sur 5 km, 10 km et semi à partir de l'indice de course projeté (inverse du barème, puis ré-application de la correction âge/sexe).
  function runTimes(d, a, vdot) {
    const g = gradeOf(a);
    const at = (score) => invert(SCALES.runPerf, Math.min(100, score)) * g;
    const dist = [['5 km', 5000], ['10 km', 10000], ['Semi-marathon', 21097.5]];
    const cell = (v) => dist.map(([, m]) => F.clock(timeForVdot(v, m)));
    // la performance suit le score global avec un décalage constant : on projette le gain de performance du même rythme
    const gain = (m) => d.parts.perf != null ? projectScore(d.parts.perf, d.rate, m) : null;
    const rows = [['Aujourd’hui', vdot.v], ...(gain(6) != null ? [['Dans 6 mois', at(gain(6))], ['Dans 12 mois', at(gain(12))]] : [])];
    const nextPerf = d.next && d.parts.perf != null ? at(d.parts.perf + (d.next.at - d.score)) : null;
    const next = nextPerf ? `Pour gagner ces points par la performance, vise environ un 10 km en ${F.clock(timeForVdot(nextPerf, 10000))} (VDOT ${F.num(nextPerf, 1)}).` : null;
    const raceLine = (() => {
      const r = state.settings.race;
      if (!r || !r.target || gain(12) == null) return null;
      const need = vdotOf(r.distance, r.target);
      const months = Math.max(0, (new Date(`${r.date}T00:00:00`) - Date.now()) / (30.44 * 864e5));
      const proj = at(gain(months));
      return h('p', { class: 'muted', style: 'font-size:13px;margin-top:10px' }, `Objectif « ${r.name} » (${F.clock(r.target)}) : VDOT ${F.num(need, 1)} nécessaire, ${F.num(proj, 1)} attendu le jour J sur la trajectoire projetée.`);
    })();
    const table = h('div', null,
      h('div', { class: 'scroll-x', tabindex: '0', role: 'region', 'aria-label': 'Temps équivalents projetés (défilable)', style: 'margin-top:14px' },
        h('table', { class: 'laps' },
          h('thead', null, h('tr', null, h('th', null, 'Niveau de course'), dist.map(([l]) => h('th', null, l)))),
          h('tbody', null, rows.map(([l, v]) => h('tr', null, h('td', null, l), cell(v).map((t) => h('td', null, t))))))),
      raceLine);
    return { next, table };
  }

  put(root, holder);
  draw();
}
