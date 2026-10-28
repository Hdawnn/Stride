import { setUnits } from './format.js';
import { pref } from './prefs.js';

const KEY = 'stride.settings';

export const DEFAULTS = {
  units: 'metric',
  theme: 'auto',
  hrMax: 0,
  hrRest: 0,
  enrich: true,
  ftp: 0,
  goals: {
    run: { year: 0, month: 0 },
    ride: { year: 0, month: 0 },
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
  athlete: null,
  all: [],
  gear: {},
  zones: null,
  hrMaxAuto: 0,
  details: new Map(),
  enrichment: null,
  sport: pref('sport', 'all'),
  settings: load(),
  syncing: false,
  syncLabel: '',
  syncError: '',
  authExpired: false,
  lastSync: 0,
  imported: false,
  journal: {},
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

// Profil effectif : valeurs saisies, sinon FC max estimée d'après les sorties, sinon valeurs par défaut.
export const profile = () => ({
  hrMax: state.settings.hrMax || state.hrMaxAuto || 190,
  hrRest: state.settings.hrRest || 55,
  ftp: state.settings.ftp || 0,
});

export function estimateHrMax(acts) {
  const v = acts.map((a) => a.maxHr).filter((x) => x >= 140 && x <= 230).sort((a, b) => a - b);
  if (v.length < 5) return 0;
  return Math.round(v[Math.floor((v.length - 1) * 0.98)]);
}
