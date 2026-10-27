import { goalProgress } from '../analytics.js';
import * as F from '../format.js';
import { SPORTS } from '../sports.js';
import { saveSettings, state } from '../state.js';
import { card, progress } from '../ui.js';
import { raceSection } from './race.js';
import { h } from '../util.js';

const unitKm = (km) => (F.isImperial() ? km * 1.609344 : km);
const toKm = (v) => (F.isImperial() ? v / 1.609344 : v);

export function goals(root, { rerender } = {}) {
  const now = new Date();
  const y = now.getFullYear();
  const yStart = new Date(y, 0, 1), yEnd = new Date(y + 1, 0, 1);
  const mStart = new Date(y, now.getMonth(), 1), mEnd = new Date(y, now.getMonth() + 1, 1);

  const block = (sp) => {
    const g = state.settings.goals[sp] || { year: 0, month: 0 };
    const acts = state.all.filter((a) => a.sport === sp);
    const sumIn = (s, e) => acts.filter((a) => a.ts >= s && a.ts < e).reduce((t, a) => t + a.dist, 0);
    const out = h('div', { class: 'stack' });
    const rows = () => {
      const g2 = state.settings.goals[sp] || { year: 0, month: 0 };
      const mk = (label, goalKm, s, e, period) => {
        if (!goalKm) return h('p', { class: 'muted' }, `Pas d’objectif ${period}.`);
        const p = goalProgress(sumIn(s, e), goalKm * 1000, s, e, now);
        const status = p.done >= p.goal ? ['good', 'Objectif atteint 🎉'] : p.projected >= p.goal * 0.98 ? ['good', 'Dans les temps'] : p.projected >= p.goal * 0.85 ? ['warn', 'Légèrement en retard'] : ['bad', 'En retard'];
        return h('div', null,
          h('div', { style: 'display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px;gap:8px;flex-wrap:wrap' },
            h('b', null, label), h('span', { class: `pill ${status[0]}` }, status[1])),
          h('div', { style: 'display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:6px' },
            h('span', { class: 'num' }, `${F.num(F.distVal(p.done), 1)} ${F.distUnit()}`), h('span', { class: 'num muted' }, `${F.num(unitKm(goalKm))} ${F.distUnit()}`)),
          progress(p.pct, p.expected / p.goal),
          h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:6px' },
            p.done >= p.goal
              ? `Dépassé de ${F.num(F.distVal(p.done - p.goal), 1)} ${F.distUnit()}.`
              : `Il reste ${p.daysLeft} j : ${F.num(F.distVal(p.perDay * 7), 1)} ${F.distUnit()} par semaine pour y arriver. Rythme actuel : ${F.num(F.distVal(p.projected), 0)} ${F.distUnit()} projetés.`)
        );
      };
      out.replaceChildren(
        mk(`Année ${y}`, g2.year, yStart, yEnd, 'annuel'),
        mk(new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(now), g2.month, mStart, mEnd, 'mensuel')
      );
    };
    const lastYearKm = acts.filter((a) => new Date(a.ts).getFullYear() === y - 1).reduce((t, a) => t + a.dist, 0) / 1000;
    const suggest = Math.round((lastYearKm * 1.05) / 50) * 50;
    const input = (key, label) =>
      h('label', { class: 'field' }, label,
        h('input', {
          type: 'number', min: 0, step: 10, value: Math.round(unitKm(g[key] || 0)), inputmode: 'numeric',
          onchange: (e) => {
            const cur = state.settings.goals;
            saveSettings({ goals: { ...cur, [sp]: { ...(cur[sp] || {}), [key]: Math.max(0, Math.round(toKm(Number(e.target.value) || 0))) } } });
            rows();
          },
        }));
    rows();
    return card(SPORTS[sp].label, null,
      h('div', { class: 'grid cols-2', style: 'margin-bottom:16px' }, input('year', `Objectif annuel (${F.distUnit()})`), input('month', `Objectif mensuel (${F.distUnit()})`)),
      suggest > 0 && !g.year && h('p', { style: 'margin:-6px 0 14px;font-size:13px' },
        `L’an dernier : ${F.num(F.distVal(lastYearKm * 1000), 0)} ${F.distUnit()}. `,
        h('button', { class: 'btn sm', onclick: () => { saveSettings({ goals: { ...state.settings.goals, [sp]: { year: suggest, month: Math.round(suggest / 12 / 5) * 5 } } }); rerender && rerender(); } }, `Viser ${F.num(unitKm(suggest), 0)} ${F.distUnit()} (+5 %)`)),
      out
    );
  };

  root.append(
    raceSection(),
    h('p', { class: 'muted' }, 'Le trait vertical sur la barre indique où tu devrais en être aujourd’hui pour tenir l’objectif de façon régulière.'),
    h('div', { class: 'grid cols-3' }, ['run', 'ride', 'swim'].map(block))
  );
}
