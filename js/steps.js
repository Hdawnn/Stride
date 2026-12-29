// Computed step count. Steps are derived from the average cadence recorded by the watch
// (cadence × moving time) or, failing that, from a cadence estimated from speed. Only running and walking
// (hiking included) are counted; daily-life steps are not recorded in Strava.
import { clamp } from './util.js';

// Estimated cadence (steps/min): running 150–190 by pace, walking 90–130 by speed.
export const estimatedCadence = (sport, v) => (sport === 'run' ? clamp(160 + 5 * (v - 2.5), 150, 190) : clamp(90 + 18 * v, 90, 130));

export function stepsOf(a) {
  if ((a.sport !== 'run' && a.sport !== 'walk') || !(a.moving > 0)) return null;
  const min = a.moving / 60;
  let c = a.cadence;
  // when walking, a cadence below 80 is usually counted per leg: double it
  if (a.sport === 'walk' && c > 0 && c < 80) c *= 2;
  if (c >= 60 && c <= 230) return { steps: Math.round(c * min), cadence: Math.round(c), measured: true };
  const v = a.dist > 0 ? a.dist / a.moving : 0;
  const est = estimatedCadence(a.sport, v);
  return { steps: Math.round(est * min), cadence: Math.round(est), measured: false };
}

// Total over a list: { steps, measured (from a recorded cadence), count (activities counted) }.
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
