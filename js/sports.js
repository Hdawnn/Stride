export const SPORTS = {
  run: { label: 'Course', color: '#fc4c02' },
  ride: { label: 'Vélo', color: '#2f80ed' },
  swim: { label: 'Natation', color: '#10b0a0' },
  walk: { label: 'Marche & rando', color: '#7c9a2d' },
  other: { label: 'Autre', color: '#8b7fd6' },
};

const GROUPS = {
  run: ['Run', 'TrailRun', 'VirtualRun'],
  ride: ['Ride', 'VirtualRide', 'MountainBikeRide', 'GravelRide', 'EBikeRide', 'EMountainBikeRide', 'Handcycle', 'Velomobile'],
  swim: ['Swim'],
  walk: ['Walk', 'Hike'],
};

export function groupOf(type) {
  for (const [g, types] of Object.entries(GROUPS)) if (types.includes(type)) return g;
  return 'other';
}

export const TYPE_LABELS = {
  Run: 'Course à pied', TrailRun: 'Trail', VirtualRun: 'Course virtuelle', Ride: 'Sortie vélo', VirtualRide: 'Vélo virtuel',
  MountainBikeRide: 'VTT', GravelRide: 'Gravel', EBikeRide: 'Vélo électrique', Swim: 'Natation', Walk: 'Marche', Hike: 'Randonnée',
  WeightTraining: 'Musculation', Workout: 'Séance', Yoga: 'Yoga', Crossfit: 'Crossfit', Elliptical: 'Elliptique', Rowing: 'Aviron',
  AlpineSki: 'Ski alpin', NordicSki: 'Ski de fond', Snowboard: 'Snowboard', Kayaking: 'Kayak', Surfing: 'Surf', Soccer: 'Football',
};
export const typeLabel = (t) => TYPE_LABELS[t] || t;
