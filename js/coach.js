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
    return { kind: 'ok', title: 'Reprise douce', detail: '30 à 40 minutes très faciles, sans objectif de chrono.', why: ['Aucune activité sur les 28 derniers jours : on reconstruit la routine avant la charge.'] };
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
  const why = [`Fraîcheur (TSB) ${last.tsb > 0 ? '+' : ''}${Math.round(last.tsb)}`, `${sinceAny === 0 ? 'Déjà actif aujourd’hui' : `${sinceAny} jour${sinceAny > 1 ? 's' : ''} depuis la dernière sortie`}`, `${hard7.length} séance${hard7.length > 1 ? 's' : ''} intense${hard7.length > 1 ? 's' : ''} sur 7 jours`];

  if (last.tsb < -25 || acwr > 1.5) {
    return { kind: 'bad', title: 'Récupération', detail: `Repos, ou 30 min très faciles${paces ? ` (${range(paces.easy, 'run')})` : ''}. Garde les séances intenses pour plus tard.`, why: [...why, acwr > 1.5 ? `Ratio aigu/chronique ${acwr.toFixed(2).replace('.', ',')}` : ''].filter(Boolean) };
  }
  if (sinceHard < 2) {
    return { kind: 'good', title: 'Endurance facile', detail: `${dur(avg * 0.9)} à intensité conversationnelle${paces ? `, ${range(paces.easy, 'run')}` : ''}.`, why };
  }
  if (sinceAny >= 3) {
    return { kind: 'good', title: 'Reprise en endurance', detail: `${dur(avg * 0.85)} faciles pour relancer la machine${paces ? `, ${range(paces.easy, 'run')}` : ''}.`, why };
  }
  if (planWeek && sport === 'run' && longSince >= 5 && wd >= 4 && !planWeek.race) {
    return { kind: 'good', title: 'Sortie longue du plan', detail: `≈ ${planWeek.long} km à allure facile${paces ? ` (${range(paces.easy, 'run')})` : ''}, comme prévu cette semaine.`, why: [...why, `Phase du plan : ${planWeek.phase.toLowerCase()}`] };
  }
  if (longSince >= 8 && wd >= 4) {
    return { kind: 'good', title: 'Sortie longue', detail: `${dur(Math.min(longest * 1.1, avg * 1.9))} à allure facile, sans forcer${paces ? ` (${range(paces.easy, 'run')})` : ''}.`, why: [...why, `Dernière sortie longue il y a ${longSince >= 99 ? 'longtemps' : longSince + ' jours'}`] };
  }
  if (planWeek && planWeek.recovery) {
    return { kind: 'good', title: 'Endurance facile', detail: `Semaine allégée du plan : ${dur(avg * 0.85)} faciles${paces ? ` (${range(paces.easy, 'run')})` : ''}.`, why };
  }
  if (planWeek && sport === 'run' && hard7.length === 0 && last.tsb >= -15) {
    return { kind: 'good', title: 'Séance clé du plan', detail: planWeek.key, why: [...why, `Phase : ${planWeek.phase.toLowerCase()}`] };
  }
  if (hard7.length === 0 && last.tsb >= -15) {
    const threshold = isoWeek(now) % 2 === 0;
    let detail;
    if (paces) {
      detail = threshold
        ? `Seuil : 15 min d’échauffement, 3 × 8 min à ${range(paces.threshold, 'run')} (récup 2 min trot), 10 min de retour au calme.`
        : `VMA : 15 min d’échauffement, 6 × 3 min à ${range(paces.interval, 'run')} (récup 2 min trot), 10 min de retour au calme.`;
    } else {
      detail = threshold ? 'Seuil : échauffement, 3 × 8 min effort soutenu mais contrôlé (récup 2 min), retour au calme.' : 'Fractionné : échauffement, 6 × 3 min effort dur (récup 2 min), retour au calme.';
    }
    return { kind: 'good', title: 'Séance de qualité', detail, why };
  }
  if (hard7.length >= 2) {
    return { kind: 'good', title: 'Endurance facile', detail: `${dur(avg)} faciles : tu as déjà ${hard7.length} séances intenses cette semaine${paces ? ` (${range(paces.easy, 'run')})` : ''}.`, why };
  }
  return { kind: 'good', title: 'Endurance', detail: `${dur(avg)} à allure modérée${paces ? `, ${range(paces.easy, 'run')}` : ''}.`, why };
}
