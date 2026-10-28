// Nombre de pas calculé. Strava ne fournit pas les pas : on les déduit de la cadence moyenne enregistrée par la montre
// (cadence × temps en mouvement) ou, à défaut, d'une cadence estimée d'après la vitesse. Seuls la course et la marche
// (randonnée comprise) sont comptées ; les pas de la vie quotidienne n'apparaissent pas dans Strava.
import { clamp } from './util.js';

// Cadence estimée (pas/min) : course 150–190 selon l'allure, marche 90–130 selon la vitesse.
export const estimatedCadence = (sport, v) => (sport === 'run' ? clamp(160 + 5 * (v - 2.5), 150, 190) : clamp(90 + 18 * v, 90, 130));

export function stepsOf(a) {
  if ((a.sport !== 'run' && a.sport !== 'walk') || !(a.moving > 0)) return null;
  const min = a.moving / 60;
  let c = a.cadence;
  // en marche, une cadence inférieure à 80 est le plus souvent comptée par jambe : on la double
  if (a.sport === 'walk' && c > 0 && c < 80) c *= 2;
  if (c >= 60 && c <= 230) return { steps: Math.round(c * min), cadence: Math.round(c), measured: true };
  const v = a.dist > 0 ? a.dist / a.moving : 0;
  const est = estimatedCadence(a.sport, v);
  return { steps: Math.round(est * min), cadence: Math.round(est), measured: false };
}

// Total sur une liste d'activités : { steps, measured (pas issus d'une cadence enregistrée), count (activités comptées) }.
export function totalSteps(acts) {
  let steps = 0, measured = 0, count = 0;
  for (const a of acts) {
    const s = stepsOf(a);
    if (!s) continue;
    steps += s.steps;
    if (s.measured) measured += s.steps;
    count++;
  }
  return { steps, measured, count };
}
