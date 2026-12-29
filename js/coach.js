// Suggestion de la prochaine séance : règles simples et transparentes (pas de promesse médicale).
import { trainingPaces } from './running.js';
import * as F from './format.js';
import { between, fitnessSeries, isHard } from './analytics.js';
import { profile } from './state.js';

const median = (a) => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
};

const range = (p, sport) => `${F.speed(p.slow, sport, false)}–${F.speed(p.fast, sport, false)} /${F.distUnit()}`;
const isoWeek = (d) => Math.floor((d - new Date(d.getFullYear(), 0, 1)) / (7 * 864e5));

export function nextSession(acts, vdot, now = new Date(), planWeek = null) {
  if (!acts.length) return null;
  const day = 864e5;
  const { hrMax } = profile();
  const series = fitnessSeries(acts, now);
  const last = series[series.length - 1];
  if (!last) return null;
  const acwr = last.ctl > 5 ? last.atl / last.ctl : 0;
  const recent = between(acts, new Date(now - 28 * day), now);
  if (!recent.length) {
    return { kind: 'ok', title: 'Gentle return', detail: '30 to 40 very easy minutes, no time goal.', why: ['No activity in the last 28 days: rebuild the routine before the load.'] };
  }
  const load = {};
  recent.forEach((a) => (load[a.sport] = (load[a.sport] || 0) + a.load));
  const sport = Object.keys(load).sort((a, b) => load[b] - load[a])[0];
  const mine = recent.filter((a) => a.sport === sport);
  const avg = median(mine.map((a) => a.moving)) || 2700;
  const longest = Math.max(...mine.map((a) => a.moving));
  const hard = (a) => isHard(a, hrMax);
  const hard7 = acts.filter((a) => a.ts >= now - 7 * day && hard(a));
  const lastHard = acts.find(hard);
  const sinceHard = lastHard ? Math.max(0, Math.floor((now - lastHard.ts) / day)) : 99;
  const sinceAny = Math.max(0, Math.floor((now - acts[0].ts) / day));
  const longSince = (() => {
    const l = acts.find((a) => a.sport === sport && a.moving >= avg * 1.4);
    return l ? Math.floor((now - l.ts) / day) : 99;
  })();
  const wd = (now.getDay() + 6) % 7;
  const paces = sport === 'run' && vdot ? trainingPaces(vdot.v) : null;
  const dur = (s) => `${Math.round(Math.max(1800, Math.min(s, 10800)) / 300) * 5} min`;
  const why = [`Form (TSB) ${last.tsb > 0 ? '+' : ''}${Math.round(last.tsb)}`, `${sinceAny === 0 ? 'Already active today' : `${sinceAny} day${sinceAny > 1 ? 's' : ''} since your last outing`}`, `${hard7.length} session${hard7.length > 1 ? 's' : ''} hard${hard7.length > 1 ? 's' : ''} in 7 days`];

  if (last.tsb < -25 || acwr > 1.5) {
    return { kind: 'bad', title: 'Recovery', detail: `Rest, or 30 very easy minutes${paces ? ` (${range(paces.easy, 'run')})` : ''}. Keep hard sessions for later.`, why: [...why, acwr > 1.5 ? `Acute/chronic ratio ${acwr.toFixed(2)}` : ''].filter(Boolean) };
  }
  if (sinceHard < 2) {
    return { kind: 'good', title: 'Easy endurance', detail: `${dur(avg * 0.9)} at conversational effort${paces ? `, ${range(paces.easy, 'run')}` : ''}.`, why };
  }
  if (sinceAny >= 3) {
    return { kind: 'good', title: 'Back to endurance', detail: `${dur(avg * 0.85)} easy to get going again${paces ? `, ${range(paces.easy, 'run')}` : ''}.`, why };
  }
  if (planWeek && sport === 'run' && longSince >= 5 && wd >= 4 && !planWeek.race) {
    return { kind: 'good', title: 'Planned long run', detail: `≈ ${planWeek.long} km at an easy pace${paces ? ` (${range(paces.easy, 'run')})` : ''}, as planned this week.`, why: [...why, `Plan phase: ${planWeek.phase.toLowerCase()}`] };
  }
  if (longSince >= 8 && wd >= 4) {
    return { kind: 'good', title: 'Long run', detail: `${dur(Math.min(longest * 1.1, avg * 1.9))} at an easy pace, no pushing${paces ? ` (${range(paces.easy, 'run')})` : ''}.`, why: [...why, `Last long run was ${longSince >= 99 ? 'longtemps' : longSince + ' days ago'}`] };
  }
  if (planWeek && planWeek.recovery) {
    return { kind: 'good', title: 'Easy endurance', detail: `Lighter week in the plan: ${dur(avg * 0.85)} easy${paces ? ` (${range(paces.easy, 'run')})` : ''}.`, why };
  }
  if (planWeek && sport === 'run' && hard7.length === 0 && last.tsb >= -15) {
    return { kind: 'good', title: 'Key session of the plan', detail: planWeek.key, why: [...why, `Phase: ${planWeek.phase.toLowerCase()}`] };
  }
  if (hard7.length === 0 && last.tsb >= -15) {
    const threshold = isoWeek(now) % 2 === 0;
    let detail;
    if (paces) {
      detail = threshold
        ? `Threshold: 15 min warm-up, 3 × 8 min at ${range(paces.threshold, 'run')} (2 min jog recovery), 10 min cool-down.`
        : `VO2max: 15 min warm-up, 6 × 3 min at ${range(paces.interval, 'run')} (2 min jog recovery), 10 min cool-down.`;
    } else {
      detail = threshold ? 'Threshold: warm-up, 3 × 8 min strong but controlled (2 min recovery), cool-down.' : 'Intervals: warm-up, 6 × 3 min hard (2 min recovery), cool-down.';
    }
    return { kind: 'good', title: 'Quality session', detail, why };
  }
  if (hard7.length >= 2) {
    return { kind: 'good', title: 'Easy endurance', detail: `${dur(avg)} easy: you already have ${hard7.length} hard sessions this week${paces ? ` (${range(paces.easy, 'run')})` : ''}.`, why };
  }
  return { kind: 'good', title: 'Endurance', detail: `${dur(avg)} at a moderate pace${paces ? `, ${range(paces.easy, 'run')}` : ''}.`, why };
}
