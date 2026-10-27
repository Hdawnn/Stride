import { setUnits } from './format.js';

const KEY = 'stride.settings';

export const DEFAULTS = {
  units: 'metric',
  theme: 'auto',
  hrMax: 190,
  hrRest: 55,
  ftp: 0,
  goals: {
    run: { year: 1200, month: 100 },
    ride: { year: 4000, month: 350 },
    swim: { year: 0, month: 0 },
  },
};

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { ...DEFAULTS, ...s, goals: { ...DEFAULTS.goals, ...(s.goals || {}) } };
  } catch {
    return structuredClone(DEFAULTS);
  }
}

export const state = {
  mode: null, // 'demo' | 'strava'
  athlete: null,
  all: [],
  gear: {},
  sport: 'all',
  settings: load(),
  syncing: false,
  syncLabel: '',
};

setUnits(state.settings.units);

export function saveSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(state.settings));
  } catch {}
  setUnits(state.settings.units);
  document.documentElement.dataset.theme = state.settings.theme === 'auto' ? '' : state.settings.theme;
  if (state.settings.theme === 'auto') delete document.documentElement.dataset.theme;
}

export const visible = () => (state.sport === 'all' ? state.all : state.all.filter((a) => a.sport === state.sport));
