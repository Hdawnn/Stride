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
  if (state.all.length < 5) return put(root, card('Santé et récupération', null, empty('Il faut quelques semaines d’activités pour évaluer ta charge.')));
  const r = healthReport(state.all, { hrMax: profile().hrMax });
  const m = r.metrics;
  const tone = r.level.tone;

  const hero = h('section', { class: 'card lv-hero' },
    h('div', { class: 'lv-ring', role: 'img', 'aria-label': `Risque de surcharge : ${r.level.name}` }, ring({ value: Math.min(1, Math.max(0.08, r.score / 6)), color: TONE[tone], center: [r.level.name, 'risque'] })),
    h('div', { class: 'lv-hero-text' },
      h('div', { class: 'eyebrow' }, 'Risque de surcharge'),
      h('h2', { class: 'hello' }, r.level.name),
      h('p', { class: 'hero-sub' }, r.flags.filter((x) => x.points > 0).length
        ? `${r.flags.filter((x) => x.points > 0).length} signal${r.flags.filter((x) => x.points > 0).length > 1 ? 'aux' : ''} à surveiller sur tes 7 derniers jours d’entraînement.`
        : 'Aucun signal d’alerte : ta charge progresse de façon maîtrisée.')));

  const flags = card('Signaux', 'Ce que montrent tes 7 à 35 derniers jours',
    r.flags.length
      ? h('div', { class: 'stack' }, r.flags.map((x) => h('div', { class: `callout ${x.tone === 'ok' ? '' : x.tone}` }, h('b', null, x.title), h('span', { style: 'font-size:13.5px' }, x.text))))
      : h('div', { class: 'callout good' }, h('b', null, 'Tout est dans le vert'), h('span', { style: 'font-size:13.5px' }, 'Montée de charge progressive, jours de repos présents, intensité répartie : continue ainsi.')));

  const stat = (k, v, s) => h('div', { class: 'stat' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v), h('div', { class: 'muted', style: 'font-size:12px' }, s));
  const stats = h('div', { class: 'stats stats-4' },
    stat(labelWithHelp('Ratio aigu/chronique', 'acwr'), m.acwr != null ? F.num(m.acwr, 2) : '—', 'zone cible 0,8 à 1,3'),
    stat(labelWithHelp('Montée de charge', 'ramp'), m.ramp != null ? `×${f1(m.ramp)}` : '—', '7 jours vs 4 semaines'),
    stat(labelWithHelp('Monotonie', 'monotony'), m.monotony != null ? f1(m.monotony) : '—', 'repère : sous 2'),
    stat('Jours de repos', `${m.restDays14} / 14`, m.streak > 1 ? `${m.streak} jours d’activité d’affilée` : 'au moins 2 conseillés'));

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
      data: weeks.map((w) => ({ label: fmtDate(w.start, 'short'), value: w.load, tip: `<b>Semaine du ${fmtDate(w.start, 'short')}</b><br>Charge ${Math.round(w.load)} pts · ${w.count} séance${w.count > 1 ? 's' : ''}` })),
    });
  });

  const n = r.next;
  const next = card('Semaine prochaine', 'Charge conseillée d’après ton niveau de risque et ta moyenne récente',
    n
      ? h('div', { class: 'callout good' },
        h('b', null, `${n.lo} à ${n.hi} points de charge`),
        h('span', { style: 'font-size:13.5px' }, `${n.hoursLo ? `Soit environ ${f1(n.hoursLo)} à ${f1(n.hoursHi)} h d’entraînement au rythme de tes dernières semaines. ` : ''}Cette semaine : ${Math.round(m.L7)} points.${r.level.name === 'Élevé' ? ' Priorité à la récupération : séances courtes et faciles.' : r.level.name === 'Modéré' ? ' Garde le volume stable, sans séance supplémentaire.' : ' Tu peux progresser de 5 à 10 % si tu te sens bien.'}`))
      : empty('Pas assez de données récentes.'),
    h('ul', { class: 'lv-tips' },
      h('li', null, 'Règle des 10 % : n’augmente ni le volume ni la durée de la plus longue sortie de plus de 10 % par semaine.'),
      h('li', null, 'Un jour de repos complet par semaine, deux si tu as plus de 45 ans ou si tu reprends.'),
      h('li', null, 'Environ 80 % de ton temps en endurance facile, 20 % en séances dures espacées de 48 h.'),
      h('li', null, 'Une douleur qui persiste plus de 3 jours : réduis puis consulte un professionnel de santé.')));

  put(root,
    hero, flags, stats,
    h('div', { class: 'grid cols-2' },
      card('Ratio aigu/chronique', '16 dernières semaines : vert = progression maîtrisée (0,8 à 1,3), rouge = risque accru (au-dessus de 1,5)', acwrBox),
      card('Charge hebdomadaire', '8 dernières semaines, toutes disciplines', loadBox)),
    next,
    h('p', { class: 'muted', style: 'font-size:12.5px' }, 'Ces repères (ratio aigu/chronique, monotonie de Foster, règle des 10 %) sont des indicateurs statistiques issus de la littérature sportive, calculés d’après ta charge estimée : ils ne remplacent ni ton ressenti ni un avis médical.'));
}
