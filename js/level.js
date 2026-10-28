// « Mon niveau » : indice 0–100 par discipline, conseils et projections.
// Indice interne de Stride (pas un classement officiel) : 50 ≈ pratiquant régulier, 80 ≈ très bon amateur.
// Chaque indice combine performance (55 %), volume récent (30 %) et régularité (15 %).
import { intensityBins } from './analytics.js';
import * as F from './format.js';
import { trainingPaces } from './running.js';
import { clamp } from './util.js';

const DAY = 864e5;
const WEEKS = 12;

export const LEVELS = ['Débutant', 'Initié', 'Intermédiaire', 'Avancé', 'Expert'];
export const levelName = (score) => LEVELS[Math.min(4, Math.floor(clamp(score, 0, 99.99) / 20))];
export const nextLevel = (score) => (score >= 80 ? null : { name: LEVELS[Math.floor(score / 20) + 1], at: (Math.floor(score / 20) + 1) * 20 });

// Interpolation linéaire par morceaux (points [x, y] triés par x) et son inverse.
export function interp(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i][0]) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return pts[pts.length - 1][1];
}
export const invert = (pts, y) => interp(pts.map(([x, v]) => [v, x]), y);

// Barèmes : valeur mesurée → score.
export const SCALES = {
  runPerf: [[25, 0], [35, 25], [45, 50], [55, 75], [65, 90], [75, 100]], // VDOT
  runVol: [[0, 0], [15, 25], [30, 50], [50, 75], [80, 95], [110, 100]], // km / semaine
  ridePerfWkg: [[1, 5], [2, 25], [3, 50], [4, 75], [5, 92], [6, 100]], // FTP en W/kg
  ridePerfSpeed: [[15, 5], [20, 30], [25, 55], [30, 78], [35, 95], [40, 100]], // km/h moyens sur sorties ≥ 30 km
  rideVol: [[0, 0], [2, 25], [5, 55], [9, 80], [14, 100]], // h / semaine
  swimPerf: [[0.55, 10], [0.67, 30], [0.83, 55], [1.0, 75], [1.18, 90], [1.43, 100]], // m/s (3:00 → 1:10 /100 m)
  swimVol: [[0, 0], [1, 25], [3, 55], [6, 85], [10, 100]], // km / semaine
  walkPerf: [[0, 0], [1, 15], [3, 40], [6, 65], [9, 85], [12, 100]], // plus longue sortie (h)
  walkVol: [[0, 0], [2, 25], [5, 55], [9, 85], [14, 100]], // h / semaine
};

// Correction âge et sexe, façon « age grading » : les performances sont ramenées à celles d'un adulte de 18–35 ans.
export const ageFactor = (age) => (age <= 35 ? (age < 18 ? 0.95 : 1) : Math.max(0.6, 1 - 0.0085 * (age - 35)));
export const gradeOf = ({ age = 35, sex } = {}) => ageFactor(age) * (sex === 'f' ? 0.9 : 1);

const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};
const DISCIPLINES = ['run', 'ride', 'swim', 'walk'];
const NEED = { run: 2, ride: 1, swim: 1, walk: 1 };
// Vitesses moyennes impossibles (erreur GPS) : l'activité est ignorée.
const MAX_V = { run: 8, ride: 25, swim: 2.5, walk: 3.5 };

// Rythme d'amélioration mensuel (part de l'écart restant jusqu'à 100) selon le profil.
export function monthlyRate(a = {}, regularity = 50) {
  const years = a.years ?? 2;
  const exp = years < 1 ? 1.4 : years < 3 ? 1 : years < 7 ? 0.7 : 0.45;
  const cons = 0.5 + 0.5 * (clamp(regularity, 0, 100) / 100);
  const age = (a.age ?? 35) <= 35 ? 1 : Math.max(0.6, 1 - 0.01 * (a.age - 35));
  const inj = a.injury === 'yes' ? 0.3 : a.injury === 'light' ? 0.7 : 1;
  const time = (a.sessions ?? 3) >= 4 ? 1.1 : (a.sessions ?? 3) <= 2 ? 0.8 : 1;
  const goal = a.goal === 'health' ? 0.6 : 1;
  return 0.025 * exp * cons * age * inj * time * goal;
}
export const projectScore = (score, rate, months) => score + (100 - score) * (1 - (1 - rate) ** months);
export function monthsTo(score, rate, target) {
  if (score >= target) return 0;
  if (target >= 100 || rate <= 0) return Infinity;
  return Math.log(1 - (target - score) / (100 - score)) / Math.log(1 - rate);
}

function stats(all, sport, now) {
  const acts = all.filter((x) => !(x.speed > MAX_V[x.sport]));
  const since = now - WEEKS * 7 * DAY;
  const recent = acts.filter((x) => x.sport === sport && x.ts >= since && x.ts <= now);
  const perWeek = Array(WEEKS).fill(0);
  for (const x of recent) perWeek[Math.min(WEEKS - 1, Math.floor((now - x.ts) / (7 * DAY)))]++;
  const regular = perWeek.filter((n) => n >= NEED[sport]).length;
  const year = acts.filter((x) => x.sport === sport && x.ts >= now - 365 * DAY && x.ts <= now);
  return {
    recent,
    year,
    km: recent.reduce((s, x) => s + x.dist, 0) / 1000 / WEEKS,
    hours: recent.reduce((s, x) => s + x.moving, 0) / 3600 / WEEKS,
    regular,
    regularity: (regular / WEEKS) * 100,
    sessions: recent.length / WEEKS,
    yearHours: year.reduce((s, x) => s + x.moving, 0) / 3600,
  };
}

function performance(sport, st, a, ctx, g) {
  if (sport === 'run') {
    if (!ctx.vdot) return null;
    const adj = ctx.vdot.v / g;
    return { score: interp(SCALES.runPerf, adj), fact: `VDOT ${F.num(ctx.vdot.v, 1)}${g < 1 ? ` (équivalent adulte ${F.num(adj, 1)} après correction âge et sexe)` : ''}`, confidence: ctx.vdot.source === 'activity' ? 'moyenne' : 'haute' };
  }
  if (sport === 'ride') {
    if (ctx.ftp > 0 && a.weight > 0) {
      const wkg = ctx.ftp / a.weight;
      return { score: interp(SCALES.ridePerfWkg, wkg / g), fact: `FTP ${ctx.ftp} W soit ${F.num(wkg, 2)} W/kg`, confidence: 'haute' };
    }
    const long = st.year.filter((x) => x.dist >= 30000 && x.ts >= ctx.now - 180 * DAY && x.speed > 0);
    if (long.length < 3) return null;
    const v = median(long.map((x) => x.speed)) * 3.6;
    return { score: interp(SCALES.ridePerfSpeed, v / g), fact: `Vitesse médiane ${F.num(v, 1)} km/h sur ${long.length} sorties de 30 km et plus (dépend du relief)`, confidence: 'faible' };
  }
  if (sport === 'swim') {
    const long = st.year.filter((x) => x.dist >= 400 && x.speed > 0);
    if (long.length < 3) return null;
    const v = median(long.map((x) => x.speed));
    return { score: interp(SCALES.swimPerf, v / g), fact: `Allure médiane ${F.clock(100 / v)} /100 m sur ${long.length} séances`, confidence: 'moyenne' };
  }
  const longest = Math.max(0, ...st.year.map((x) => x.moving)) / 3600;
  if (!longest) return null;
  return { score: interp(SCALES.walkPerf, longest), fact: `Plus longue sortie : ${F.hm(longest * 3600)}`, confidence: 'moyenne' };
}

function volumeScore(sport, st) {
  if (sport === 'run') return { score: interp(SCALES.runVol, st.km), fact: `${F.num(st.km, 0)} km par semaine en moyenne sur ${WEEKS} semaines` };
  if (sport === 'ride') return { score: interp(SCALES.rideVol, st.hours), fact: `${F.num(st.hours, 1)} h par semaine en moyenne` };
  if (sport === 'swim') return { score: interp(SCALES.swimVol, st.km), fact: `${F.num(st.km, 1)} km par semaine en moyenne` };
  return { score: interp(SCALES.walkVol, st.hours), fact: `${F.num(st.hours, 1)} h par semaine en moyenne` };
}

// Conseils : au plus quatre, les plus utiles d'abord.
function advise(sport, d, a, ctx) {
  const out = [];
  const add = (tone, title, text) => out.push({ tone, title, text });
  const { parts, stats: st } = d;
  const wanted = a.sessions ?? 3;
  const km = (v) => `${F.num(F.distVal(v * 1000), 0)} ${F.distUnit()}`;

  if (a.injury === 'yes') add('warn', 'Priorité à la guérison', 'Une blessure en cours passe avant tout objectif : consulte un professionnel de santé, reprends sans douleur et limite la progression à 5 % par semaine. Les projections ci-dessous sont volontairement très prudentes.');
  else if (a.injury === 'light') add('warn', 'Gêne à surveiller', 'Une gêne qui revient est un signal : réduis l’intensité 1 à 2 semaines, ajoute du renforcement et ne dépasse pas 7 % de hausse par semaine.');

  if (parts.regularity < 60) {
    const target = Math.max(NEED[sport] + 1, Math.min(wanted, Math.ceil(st.sessions) + 1));
    add('tip', 'Installe la régularité', `Tu as atteint ${st.regular} semaine${st.regular > 1 ? 's' : ''} sur ${WEEKS} avec au moins ${NEED[sport]} sortie${NEED[sport] > 1 ? 's' : ''}. Vise ${target} séances par semaine, faciles, aux mêmes jours : c’est le levier le plus rentable avant d’ajouter de l’intensité.`);
  } else if (parts.regularity >= 85) add('good', 'Régularité exemplaire', `${st.regular} semaines sur ${WEEKS} actives : c’est ton meilleur atout, il permet d’absorber plus de charge.`);

  if (sport === 'run') {
    const cur = st.km;
    if (parts.volume < 60 || (a.goal !== 'health' && parts.volume < parts.perf - 10)) {
      const target = Math.round(Math.min(cur * 1.3 + 3, cur + 15));
      add('tip', 'Augmente le volume par paliers', `Passe de ${km(cur)} à ${km(target)} par semaine en ajoutant 10 % au plus chaque semaine, avec une semaine allégée toutes les 4. Ajoute d’abord de la durée facile, pas de la vitesse.`);
    }
    if (ctx.vdot && parts.volume >= 45 && parts.perf != null && parts.perf < parts.volume - 8) {
      const p = trainingPaces(ctx.vdot.v);
      add('tip', 'Ajoute une séance de qualité', `Ton volume est en avance sur ta performance : une séance par semaine de seuil (3 × 8 min à ${F.speed(p.threshold.fast, 'run')}) ou de VMA (6 × 3 min à ${F.speed(p.interval.fast, 'run')}) fera progresser le chrono.`);
    }
    const bins = intensityBins(st.recent.filter((x) => x.ts >= ctx.now - 90 * DAY), ctx.hrMax);
    const tot = bins.reduce((s, b) => s + b.sec, 0);
    const hard = tot > 3600 ? (bins[2].sec + bins[3].sec) / tot : 0;
    if (hard > 0.3) add('warn', 'Trop d’intensité', `${Math.round(hard * 100)} % de ton temps de course est en zone soutenue ou intense. Vise environ 80 % de footings faciles (conversation possible) : tu récupéreras mieux et progresseras plus longtemps.`);
    const longest = Math.max(0, ...st.recent.map((x) => x.dist)) / 1000;
    if (cur >= 25 && longest < cur * 0.25) add('tip', 'Allonge la sortie longue', `Ta plus longue sortie récente (${km(longest)}) pèse moins de 25 % de ton volume hebdomadaire. Allonge-la de 10 minutes toutes les deux semaines.`);
  } else if (sport === 'ride') {
    if (!(ctx.ftp > 0)) add('tip', 'Renseigne ton FTP', 'Sans FTP, le niveau vélo s’appuie sur ta vitesse, très dépendante du relief. Saisis ton FTP (et ton poids) dans Réglages pour un indice précis en W/kg.');
    if (parts.volume < 60) add('tip', 'Ajoute du volume facile', `Tu roules ${F.num(st.hours, 1)} h par semaine : ajoute une sortie de 1 h 30 à allure facile ou prolonge la plus longue de 15 minutes chaque semaine.`);
    if (parts.perf != null && parts.volume >= 55 && parts.perf < parts.volume - 8) add('tip', 'Travaille la puissance', 'Une séance par semaine de 2 × 20 min juste sous le seuil (sweet spot) développe le plus la puissance durable.');
  } else if (sport === 'swim') {
    add('tip', 'Une séance de technique', 'En natation, la technique pèse plus que la forme : une séance par semaine d’éducatifs (battements, glisse, respiration bilatérale) fait gagner plus vite que des kilomètres supplémentaires.');
    if (parts.volume < 60) add('tip', 'Augmente le volume progressivement', `Tu nages ${F.num(st.km, 1)} km par semaine : ajoute 200 à 300 m par séance, en séries courtes (8 × 100 m avec 15 s de repos).`);
  } else {
    if (parts.volume < 60) add('tip', 'Allonge tes sorties', 'Ajoute 30 minutes à ta sortie hebdomadaire la plus longue et un peu de dénivelé : le corps s’adapte bien aux grandes durées faciles.');
    add('tip', 'Renforce chevilles et jambes', 'Deux séances de 15 minutes par semaine (squats, montées de marche, gainage) réduisent le risque de blessure sur les longues sorties.');
  }

  if ((a.age ?? 35) >= 45) add('tip', 'Soigne la récupération', 'Après 45 ans, un jour de repos complet par semaine et deux séances courtes de renforcement musculaire protègent les tendons et maintiennent la progression.');
  if (wanted > st.sessions + 1.5 && parts.regularity >= 60) add('tip', 'Tu peux ajouter une séance', `Tu souhaites ${wanted} séances par semaine mais en fais ${F.num(st.sessions, 1)} : ajoutes-en une courte et facile, puis laisse deux semaines à ton corps pour s’adapter.`);
  if (!out.length) add('good', 'Bonne dynamique', 'Continue sur ce rythme, c’est la base d’une progression durable.');
  const order = { warn: 0, tip: 1, good: 2 };
  return out.sort((x, y) => order[x.tone] - order[y.tone]).slice(0, 4);
}

// Historique mensuel de l'indice, reconstitué avec les seules activités connues à la fin de chaque mois (et les réponses actuelles).
// `ctx.vdotAt(activités, date)` fournit le niveau de course d'une époque. Renvoie [{ ts, overall, run?, ride?, swim?, walk? }].
export function levelHistory(acts, answers, ctx = {}, months = 24) {
  const now = ctx.now ?? Date.now();
  const d = new Date(now);
  const out = [];
  for (let i = months; i >= 0; i--) {
    const end = i === 0 ? now : new Date(d.getFullYear(), d.getMonth() - i + 1, 1).getTime() - 1;
    const sub = acts.filter((a) => a.ts <= end);
    if (!sub.length) continue;
    const r = analyseLevel(sub, answers, { ...ctx, vdot: ctx.vdotAt ? ctx.vdotAt(sub, end) : null, now: end, light: true });
    if (r.overall == null) continue;
    out.push({ ts: end, overall: r.overall, ...Object.fromEntries(r.disciplines.filter((x) => x.status === 'ok').map((x) => [x.sport, x.score])) });
  }
  return out;
}

// Analyse complète. `ctx` : { vdot, ftp, hrMax, now }.
export function analyseLevel(acts, answers = {}, ctx = {}) {
  const now = ctx.now ?? Date.now();
  const c = { vdot: null, ftp: 0, hrMax: 190, ...ctx, now };
  const g = gradeOf(answers);
  const list = DISCIPLINES.map((sport) => {
    const st = stats(acts, sport, now);
    if (st.year.length < 3) return { sport, status: 'insufficient', count: st.year.length };
    const perf = performance(sport, st, answers, c, g);
    const vol = volumeScore(sport, st);
    const parts = { perf: perf ? perf.score : null, volume: vol.score, regularity: st.regularity };
    const w = perf ? { perf: 0.55, volume: 0.3, regularity: 0.15 } : { perf: 0, volume: 0.65, regularity: 0.35 };
    const score = clamp(Math.round(parts.perf != null ? parts.perf * w.perf + parts.volume * w.volume + parts.regularity * w.regularity : parts.volume * w.volume + parts.regularity * w.regularity), 0, 100);
    const rate = monthlyRate(answers, st.regularity);
    const d = { sport, status: 'ok', score, level: levelName(score), parts, stats: st, rate, confidence: perf ? perf.confidence : 'faible' };
    if (c.light) {
      d.hours = st.yearHours;
      return d;
    }
    d.facts = [perf ? perf.fact : 'Performance non évaluée (pas assez de sorties exploitables) : l’indice repose sur le volume et la régularité', vol.fact, `${st.regular} semaine${st.regular > 1 ? 's' : ''} sur ${WEEKS} avec au moins ${NEED[sport]} sortie${NEED[sport] > 1 ? 's' : ''}`];
    d.projection = { m3: Math.round(projectScore(score, rate, 3)), m6: Math.round(projectScore(score, rate, 6)), m12: Math.round(projectScore(score, rate, 12)) };
    const nx = nextLevel(score);
    d.next = nx && { ...nx, months: monthsTo(score, rate, nx.at) };
    d.advice = advise(sport, d, answers, c);
    d.hours = st.yearHours;
    return d;
  });
  const ok = list.filter((d) => d.status === 'ok');
  const total = ok.reduce((s, d) => s + d.hours, 0);
  const overall = ok.length ? Math.round(ok.reduce((s, d) => s + d.score * (total ? d.hours / total : 1 / ok.length), 0)) : null;
  return { overall, level: overall == null ? null : levelName(overall), disciplines: list, grade: g };
}
