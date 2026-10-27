// Objectif course : date, distance, temps visé → réalisme, compte à rebours et plan semaine par semaine.
import * as F from '../format.js';
import { RACE_TYPES, assessGoal, buildPlan, distributeWeek } from '../plan.js';
import { currentVdot, timeForVdot } from '../running.js';
import { saveSettings, state } from '../state.js';
import { card, progress } from '../ui.js';
import { addDays, dayKey, fmtDate, h, icon, startOfDay, startOfWeek, toast } from '../util.js';

export function parseTime(str) {
  const p = String(str || '').trim().split(':').map((x) => Number(x.replace(',', '.')));
  if (!p.length || p.some((x) => !Number.isFinite(x) || x < 0)) return null;
  const sec = p.length === 1 ? p[0] * 60 : p.length === 2 ? p[0] * 60 + p[1] : p[0] * 3600 + p[1] * 60 + p[2];
  return sec > 0 ? sec : null;
}

export function raceSection() {
  const holder = h('div', { class: 'stack' });
  let editing = false;

  const form = () => {
    const r = state.settings.race || {};
    const f = { name: r.name || '', date: r.date || '', distance: r.distance || 10000, target: r.target ? F.clock(r.target) : '' };
    const custom = h('input', { type: 'number', min: 1, max: 200, step: 0.1, value: RACE_TYPES.some((t) => t.d === f.distance) ? '' : f.distance / 1000, placeholder: 'km', style: 'width:90px' });
    const sel = h('select', { 'aria-label': 'Distance' }, [...RACE_TYPES.map((t) => h('option', { value: t.d, selected: t.d === f.distance }, t.label)), h('option', { value: 'custom', selected: !RACE_TYPES.some((t) => t.d === f.distance) }, 'Autre distance…')]);
    const date = h('input', { type: 'date', value: f.date, min: dayKey(new Date()), 'aria-label': 'Date de la course' });
    const name = h('input', { type: 'text', value: f.name, placeholder: 'Ex. Semi de Paris', maxlength: 60, 'aria-label': 'Nom de la course' });
    const target = h('input', { type: 'text', value: f.target, placeholder: 'h:mm:ss (facultatif)', inputmode: 'numeric', 'aria-label': 'Temps visé' });
    const err = h('p', { class: 'muted', style: 'color:var(--bad-text);font-size:13px;min-height:18px' });
    const toggle = () => (custom.style.display = sel.value === 'custom' ? '' : 'none');
    sel.addEventListener('change', toggle);
    toggle();
    return card('Objectif course', 'Renseigne ta prochaine course : Stride calcule le réalisme de ton objectif et un plan semaine par semaine.',
      h('div', { class: 'grid cols-2' },
        h('label', { class: 'field' }, 'Nom', name),
        h('label', { class: 'field' }, 'Date', date),
        h('label', { class: 'field' }, 'Distance', h('div', { class: 'toolbar' }, sel, custom)),
        h('label', { class: 'field' }, 'Temps visé', target)),
      err,
      h('div', { class: 'toolbar' },
        h('button', { class: 'btn primary', onclick: () => {
          const d = sel.value === 'custom' ? Number(custom.value) * 1000 : Number(sel.value);
          const t = target.value.trim() ? parseTime(target.value) : 0;
          if (!date.value || new Date(`${date.value}T00:00:00`) < startOfDay(new Date())) return (err.textContent = 'Choisis une date à venir.');
          if (!(d >= 1000)) return (err.textContent = 'Distance invalide.');
          if (t === null) return (err.textContent = 'Temps invalide (format h:mm:ss ou mm:ss).');
          if (t && (d / t > 8 || d / t < 1)) return (err.textContent = 'Ce temps semble irréaliste pour cette distance. Format attendu : h:mm:ss (ex. 1:30:00 pour 1 h 30).');
          saveSettings({ race: { name: name.value.trim() || 'Ma course', date: date.value, distance: d, target: t } });
          editing = false;
          draw();
        } }, state.settings.race ? 'Mettre à jour le plan' : 'Créer mon plan'),
        state.settings.race && h('button', { class: 'btn', onclick: () => { editing = false; draw(); } }, 'Annuler')));
  };

  const summary = (race) => {
    const vdot = currentVdot(state.all, state.details);
    const plan = buildPlan({ race, acts: state.all, vdot });
    if (plan.past) {
      return card(race.name, `Course du ${fmtDate(new Date(`${race.date}T00:00:00`), 'full')} terminée`,
        h('div', { class: 'toolbar' }, h('button', { class: 'btn primary', onclick: () => { saveSettings({ race: null }); editing = true; draw(); } }, 'Nouvel objectif')));
    }
    const days = Math.round((new Date(`${race.date}T00:00:00`) - startOfDay(new Date())) / 864e5);
    const goal = assessGoal(race, vdot, plan.buildWeeks);
    const pred = vdot ? timeForVdot(vdot.v, race.distance) : null;
    const cell = (k, v, s) => h('div', { class: 'stat' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v), s && h('div', { class: 'muted', style: 'font-size:12px' }, s));
    const head = card(race.name, `${fmtDate(new Date(`${race.date}T00:00:00`), 'full')} · ${(RACE_TYPES.find((t) => t.d === race.distance) || { label: F.dist(race.distance, 1) }).label}`,
      h('div', { class: 'stats stats-4', style: 'margin-bottom:16px' },
        cell('Échéance', days === 0 ? 'Aujourd’hui !' : `J−${days}`, `${plan.totalWeeks} semaine${plan.totalWeeks > 1 ? 's' : ''}`),
        race.target ? cell('Objectif', F.clock(race.target), F.speed(race.distance / race.target, 'run')) : null,
        pred ? cell('Niveau actuel', F.clock(pred), `VDOT ${F.num(vdot.v, 1)}`) : null,
        cell('Volume actuel', `${plan.v0} km`, `${plan.freq} séances / sem.`)),
      goal && goal.current != null && h('div', { class: `callout ${goal.verdict[0]}`, style: 'margin-bottom:14px' },
        h('b', null, goal.verdict[1]),
        h('span', { style: 'font-size:13.5px' }, goal.gap <= 0.3
          ? 'Ton niveau actuel permet déjà d’approcher ce temps : le plan sert à le confirmer et à arriver frais.'
          : `Il manque ${F.num(goal.gap, 1)} point${goal.gap >= 2 ? 's' : ''} de VDOT. En ${plan.buildWeeks} semaines de préparation, un gain d’environ ${F.num(goal.expected, 1)} est plausible : temps réaliste estimé ${F.clock(goal.realistic)}.`)),
      !race.target && h('p', { class: 'muted', style: 'font-size:13.5px;margin-bottom:12px' }, pred ? `Sans temps visé, le plan s’appuie sur ton niveau actuel (${F.clock(pred)}).` : 'Renseigne un temps visé pour obtenir les allures du plan.'),
      plan.waitWeeks > 0 && h('p', { class: 'muted', style: 'font-size:13px;margin-bottom:12px' }, `La course est dans ${plan.totalWeeks} semaines : le plan affiché couvre les ${plan.weeks.length} dernières semaines avant la course. D’ici là, garde ton volume actuel.`),
      plan.lowVolume && h('p', { class: 'muted', style: 'font-size:13px;margin-bottom:12px' }, 'Ton volume récent est faible : le plan démarre à 12 km/semaine minimum. Si besoin, commence plus doucement.'),
      h('div', { class: 'toolbar' },
        h('button', { class: 'btn', onclick: () => { editing = true; draw(); } }, 'Modifier'),
        h('button', { class: 'btn danger', onclick: () => { const old = state.settings.race; saveSettings({ race: null }); draw(); toast('Objectif course supprimé', 9000, { label: 'Annuler', run: () => { saveSettings({ race: old }); draw(); } }); } }, 'Supprimer')));

    const now = startOfWeek(new Date()).getTime();
    const KIND = { long: 'sortie longue', key: 'séance clé', easy: 'footing', race: 'COURSE' };
    const schedule = (w) => distributeWeek(w, state.all, plan.freq, w.race ? plan.raceDate : null).map((d) => `${d.name} ${d.kind === 'race' ? KIND.race : `${KIND[d.kind]} ${d.km} km`}`).join(' · ');
    const rows = plan.weeks.map((w, i) => {
      const done = state.all.filter((a) => a.sport === 'run' && a.ts >= w.start && a.ts < addDays(w.start, 7).getTime()).reduce((s, a) => s + a.dist, 0) / 1000;
      const past = w.start.getTime() < now, cur = w.start.getTime() === now;
      const ok = done >= w.km * 0.9;
      return h('div', { class: `plan-row ${cur ? 'now' : ''}` },
        h('div', { class: 'wk' }, `S${i + 1}`, h('br'), fmtDate(w.start, 'short')),
        h('div', null,
          h('div', { class: 't' }, h('span', { class: `pill ${w.race ? 'good' : w.recovery ? 'ok' : w.phase === 'Affûtage' ? 'warn' : 'ok'}`, style: 'margin-right:8px' }, w.phase), w.key),
          h('div', { class: 's' }, `Sortie longue ≈ ${w.long} km`),
          (cur || w.start.getTime() === now + 7 * 864e5) && h('div', { class: 's', style: 'margin-top:4px;color:var(--text)' }, schedule(w))),
        h('div', { class: 'r' },
          past || cur ? [`${F.num(done, 0)} / ${w.km} km`, past && ok ? h('span', { style: 'color:var(--good-text);margin-left:4px', html: icon('check', 13) }) : ''] : `${w.km} km`,
          h('div', { style: 'margin-top:5px' }, progress(Math.min(1, done / w.km))))
      );
    });
    const planCard = card('Plan semaine par semaine', `Volume en course à pied, progression prudente (+7 % par semaine au plus), semaine allégée toutes les 4 semaines, affûtage de ${plan.taperWeeks} semaine${plan.taperWeeks > 1 ? 's' : ''}`,
      rows,
      h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:12px' }, 'Plan indicatif généré d’après ton volume des 4 dernières semaines et ton VDOT : adapte-le à ton ressenti, à ton emploi du temps et à tes blessures éventuelles. En cas de douleur persistante, consulte un professionnel de santé.'));
    return [head, planCard];
  };

  const draw = () => {
    const race = state.settings.race;
    holder.replaceChildren(...[!race || editing ? form() : summary(race)].flat());
  };
  draw();
  return holder;
}
