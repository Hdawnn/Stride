// Définitions des termes techniques : affichées en bulles d'aide et dans la page Aide.
export const GLOSSARY = {
  ctl: ['Fitness (CTL)', '42-day moving average of your training load. It rises with consistency: the higher it is, the stronger your endurance base.'],
  atl: ['Fatigue (ATL)', '7-day average of your load. It reacts fast: a big week pushes it up, rest brings it down.'],
  tsb: ['Form (TSB)', 'Fitness minus fatigue. Between −10 and −30: productive training block; around 0: balanced; above +5: fresh and ready to perform; above +20: you may be losing fitness.'],
  acwr: ['Acute/chronic ratio', 'Fatigue ÷ fitness. Between 0.8 and 1.3: controlled progress; above 1.5: sudden load jump and higher injury risk.'],
  load: ['Estimated load', 'Effort score for a session (TSS-like scale: 100 ≈ 1 h at threshold). Computed from average HR, or power if your FTP is set, otherwise from duration.'],
  vdot: ['VDOT', 'Running level index (Jack Daniels) derived from your best performances. It predicts times over other distances and gives your training paces.'],
  zones: ['Heart rate zones', 'Five intensities, from Z1 (recovery) to Z5 (maximum), computed as percentages of your max HR.'],
  efficiency: ['Aerobic efficiency', 'Speed (m/min) per heartbeat. A rise means you run faster at the same heart rate.'],
  hr: ['Max HR and resting HR', 'Used to compute load and zones. Leave empty to use the automatic estimate from your outings.'],
  ramp: ['Load ramp', 'Load of the last 7 days divided by the weekly average of the previous 4 weeks. Above ×1.3, injury risk rises.'],
  monotony: ['Monotony', 'Average daily load divided by its standard deviation over 7 days (Foster). Above 2, your days are too alike: alternate hard days, easy days and real rest days.'],
  steps: ['Step count', 'Calculated, as Strava does not provide steps: average cadence recorded by your watch × moving time; otherwise cadence estimated from your speed (running 150 to 190 steps/min, walking 90 to 130). Only running and walking count, not daily-life steps.'],
};
