export const SPORTS = {
  run: { label: 'Race', color: '#fc4c02' },
  ride: { label: 'Ride', color: '#2f80ed' },
  swim: { label: 'Swim', color: '#10b0a0' },
  walk: { label: 'Walk & hike', color: '#7c9a2d' },
  other: { label: 'Other', color: '#8b7fd6' },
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
  Run: 'Running', TrailRun: 'Trail', VirtualRun: 'Virtual run', Ride: 'Bike ride', VirtualRide: 'Virtual ride',
  MountainBikeRide: 'VTT', GravelRide: 'Gravel', EBikeRide: 'E-bike', Swim: 'Swim', Walk: 'Walk', Hike: 'Hike',
  WeightTraining: 'Strength training', Workout: 'Workout', Yoga: 'Yoga', Crossfit: 'Crossfit', Elliptical: 'Elliptical', Rowing: 'Rowing',
  AlpineSki: 'Alpine skiing', NordicSki: 'Nordic skiing', Snowboard: 'Snowboard', Kayaking: 'Kayak', Surfing: 'Surf', Soccer: 'Football',
};
export const typeLabel = (t) => TYPE_LABELS[t] || t;
