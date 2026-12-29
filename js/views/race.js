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
    const sel = h('select', { 'aria-label': 'Distance' }, [...RACE_TYPES.map((t) => h('option', { value: t.d, selected: t.d === f.distance }, t.label)), h('option', { value: 'custom', selected: !RACE_TYPES.some((t) => t.d === f.distance) }, 'Other distance…')]);
    const date = h('input', { type: 'date', value: f.date, min: dayKey(new Date()), 'aria-label': 'Race date' });
    const name = h('input', { type: 'text', value: f.name, placeholder: 'E.g. Paris Half', maxlength: 60, 'aria-label': 'Race name' });
    const target = h('input', { type: 'text', value: f.target, placeholder: 'h:mm:ss (optional)', inputmode: 'numeric', 'aria-label': 'Target time' });
    const err = h('p', { class: 'muted', style: 'color:var(--bad-text);font-size:13px;min-height:18px' });
    const toggle = () => (custom.style.display = sel.value === 'custom' ? '' : 'none');
    sel.addEventListener('change', toggle);
    toggle();
    return card('Race goal', 'Enter your next race: Stride assesses how realistic your goal is and builds a week-by-week plan.',
      h('div', { class: 'grid cols-2' },
        h('label', { class: 'field' }, 'Name', name),
        h('label', { class: 'field' }, 'Date', date),
        h('label', { class: 'field' }, 'Distance', h('div', { class: 'toolbar' }, sel, custom)),
        h('label', { class: 'field' }, 'Target time', target)),
      err,
      h('div', { class: 'toolbar' },
        h('button', { class: 'btn primary', onclick: () => {
          const d = sel.value === 'custom' ? Number(custom.value) * 1000 : Number(sel.value);
          const t = target.value.trim() ? parseTime(target.value) : 0;
          if (!date.value || new Date(`${date.value}T00:00:00`) < startOfDay(new Date())) return (err.textContent = 'Choose a future date.');
          if (!(d >= 1000)) return (err.textContent = 'Invalid distance.');
          if (t === null) return (err.textContent = 'Invalid time (format h:mm:ss or mm:ss).');
          if (t && (d / t > 8 || d / t < 1)) return (err.textContent = 'This time looks unrealistic for this distance. Expected format: h:mm:ss (e.g. 1:30:00 for 1 h 30).');
          saveSettings({ race: { name: name.value.trim() || 'My race', date: date.value, distance: d, target: t } });
          editing = false;
          draw();
        } }, state.settings.race ? 'Update the plan' : 'Create my plan'),
        state.settings.race && h('button', { class: 'btn', onclick: () => { editing = false; draw(); } }, 'Cancel')));
  };

  const summary = (race) => {
    const vdot = currentVdot(state.all);
    const plan = buildPlan({ race, acts: state.all, vdot });
    if (plan.past) {
      return card(race.name, `Race on ${fmtDate(new Date(`${race.date}T00:00:00`), 'full')} done`,
        h('div', { class: 'toolbar' }, h('button', { class: 'btn primary', onclick: () => { saveSettings({ race: null }); editing = true; draw(); } }, 'New goal')));
    }
    const days = Math.round((new Date(`${race.date}T00:00:00`) - startOfDay(new Date())) / 864e5);
    const goal = assessGoal(race, vdot, plan.buildWeeks);
    const pred = vdot ? timeForVdot(vdot.v, race.distance) : null;
    const cell = (k, v, s) => h('div', { class: 'stat' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v), s && h('div', { class: 'muted', style: 'font-size:12px' }, s));
    const head = card(race.name, `${fmtDate(new Date(`${race.date}T00:00:00`), 'full')} · ${(RACE_TYPES.find((t) => t.d === race.distance) || { label: F.dist(race.distance, 1) }).label}`,
      h('div', { class: 'stats stats-4', style: 'margin-bottom:16px' },
        cell('Countdown', days === 0 ? 'Today!' : `D−${days}`, `${plan.totalWeeks} week${plan.totalWeeks > 1 ? 's' : ''}`),
        race.target ? cell('Goal', F.clock(race.target), F.speed(race.distance / race.target, 'run')) : null,
        pred ? cell('Current level', F.clock(pred), `VDOT ${F.num(vdot.v, 1)}`) : null,
        cell('Current volume', `${plan.v0} km`, `${plan.freq} sessions / wk`)),
      goal && goal.current != null && h('div', { class: `callout ${goal.verdict[0]}`, style: 'margin-bottom:14px' },
        h('b', null, goal.verdict[1]),
        h('span', { style: 'font-size:13.5px' }, goal.gap <= 0.3
          ? 'Your current level already gets close to this time: the plan is there to confirm it and arrive fresh.'
          : `You are short by ${F.num(goal.gap, 1)} point${goal.gap >= 2 ? 's' : ''} of VDOT. Over ${plan.buildWeeks} weeks of preparation, a gain of about ${F.num(goal.expected, 1)} is plausible: estimated realistic time ${F.clock(goal.realistic)}.`)),
      !race.target && h('p', { class: 'muted', style: 'font-size:13.5px;margin-bottom:12px' }, pred ? `With no target time, the plan relies on your current level (${F.clock(pred)}).` : 'Enter a target time to get the plan paces.'),
      plan.waitWeeks > 0 && h('p', { class: 'muted', style: 'font-size:13px;margin-bottom:12px' }, `The race is in ${plan.totalWeeks} weeks: the plan shown covers the ${plan.weeks.length} last weeks before the race. Until then, keep your current volume.`),
      plan.lowVolume && h('p', { class: 'muted', style: 'font-size:13px;margin-bottom:12px' }, 'Your recent volume is low: the plan starts at 12 km/week minimum. Start gentler if needed.'),
      h('div', { class: 'toolbar' },
        h('button', { class: 'btn', onclick: () => { editing = true; draw(); } }, 'Edit'),
        h('button', { class: 'btn danger', onclick: () => { const old = state.settings.race; saveSettings({ race: null }); draw(); toast('Race goal deleted', 9000, { label: 'Cancel', run: () => { saveSettings({ race: old }); draw(); } }); } }, 'Delete')));

    const now = startOfWeek(new Date()).getTime();
    const KIND = { long: 'long run', key: 'key session', easy: 'easy run', race: 'RACE' };
    const schedule = (w) => distributeWeek(w, state.all, plan.freq, w.race ? plan.raceDate : null).map((d) => `${d.name} ${d.kind === 'race' ? KIND.race : `${KIND[d.kind]} ${d.km} km`}`).join(' · ');
    const rows = plan.weeks.map((w, i) => {
      const done = state.all.filter((a) => a.sport === 'run' && a.ts >= w.start && a.ts < addDays(w.start, 7).getTime()).reduce((s, a) => s + a.dist, 0) / 1000;
      const past = w.start.getTime() < now, cur = w.start.getTime() === now;
      const ok = done >= w.km * 0.9;
      return h('div', { class: `plan-row ${cur ? 'now' : ''}` },
        h('div', { class: 'wk' }, `S${i + 1}`, h('br'), fmtDate(w.start, 'short')),
        h('div', null,
          h('div', { class: 't' }, h('span', { class: `pill ${w.race ? 'good' : w.recovery ? 'ok' : w.phase === 'Taper' ? 'warn' : 'ok'}`, style: 'margin-right:8px' }, w.phase), w.key),
          h('div', { class: 's' }, `Long run ≈ ${w.long} km`),
          (cur || w.start.getTime() === now + 7 * 864e5) && h('div', { class: 's', style: 'margin-top:4px;color:var(--text)' }, schedule(w))),
        h('div', { class: 'r' },
          past || cur ? [`${F.num(done, 0)} / ${w.km} km`, past && ok ? h('span', { style: 'color:var(--good-text);margin-left:4px', html: icon('check', 13) }) : ''] : `${w.km} km`,
          h('div', { style: 'margin-top:5px' }, progress(Math.min(1, done / w.km))))
      );
    });
    const planCard = card('Week-by-week plan', `Running volume, cautious build (+7 % per week at most), lighter week every 4 weeks, taper of ${plan.taperWeeks} week${plan.taperWeeks > 1 ? 's' : ''}`,
      rows,
      h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:12px' }, 'Indicative plan generated from your volume over the last 4 weeks and your VDOT: adapt it to how you feel, your schedule and any injury. If pain persists, see a health professional.'));
    return [head, planCard];
  };

  const draw = () => {
    const race = state.settings.race;
    holder.replaceChildren(...[!race || editing ? form() : summary(race)].flat());
  };
  draw();
  return holder;
}
