// Analyse approfondie en arrière-plan : récupère le détail des courses (meilleurs efforts réels) en
// respectant les quotas Strava (100 requêtes / 15 min, 1000 / jour) et en gardant une réserve pour l'usage manuel.
import { AuthError, fetchDetail, rate } from './api.js';
import { state } from './state.js';

// Réserve : on s'arrête à 75 % du quota 15 min et 85 % du quota journalier pour garder de la marge à l'usage manuel.
const reserve15 = () => Math.floor(rate.l15 * 0.75);
const reserveDay = () => Math.floor(rate.lDay * 0.85);
let running = false;
let cancelled = false;

export const cancelEnrich = () => (cancelled = true);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nextWindow = () => Math.ceil((Date.now() + 1000) / rate.windowMs) * rate.windowMs;

export async function enrich(onUpdate) {
  if (running || !state.settings.enrich) return;
  running = true;
  cancelled = false;
  const set = (patch) => {
    state.enrichment = { ...(state.enrichment || {}), ...patch };
    onUpdate();
  };
  try {
    const todo = state.all.filter((a) => a.sport === 'run' && a.dist >= 1000 && !(state.details.get(a.id) || {}).full).sort((x, y) => y.ts - x.ts);
    const total = todo.length + state.all.filter((a) => (state.details.get(a.id) || {}).full).length;
    let done = total - todo.length;
    let fails = 0;
    set({ state: todo.length ? 'running' : 'done', done, total });
    for (const a of todo) {
      if (cancelled || !state.settings.enrich) break;
      if (rate.u15 >= reserve15()) {
        const until = nextWindow();
        set({ state: 'waiting', until });
        while (Date.now() < until && !cancelled) await sleep(2000);
        rate.u15 = 0;
        if (cancelled) break;
      }
      if (rate.uDay >= reserveDay()) {
        set({ state: 'daily', done, total });
        return;
      }
      try {
        const d = await fetchDetail(a.id);
        state.details.set(a.id, d);
        done++;
        fails = 0;
        set({ state: 'running', done, total });
      } catch (e) {
        if (e instanceof AuthError) {
          set({ state: 'auth' });
          return;
        }
        if (e.rateLimited) {
          await sleep(20000);
          continue;
        }
        // hors ligne ou serveur indisponible : inutile de parcourir toute la liste, la reprise se fera à la prochaine synchro
        if ((!e.status || e.status >= 500) && ++fails >= 4) {
          set({ state: 'paused', done, total });
          return;
        }
      }
      await sleep(600);
    }
    set({ state: cancelled ? 'paused' : 'done', done, total });
  } finally {
    running = false;
  }
}
