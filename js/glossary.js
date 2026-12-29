// Définitions des termes techniques : affichées en bulles d'aide et dans la page Aide.
export const GLOSSARY = {
  ctl: ['Fitness (CTL)', 'Moyenne glissante de ta charge d’entraînement sur 42 jours. Elle monte avec la régularité : plus elle est haute, plus ta base d’endurance est solide.'],
  atl: ['Fatigue (ATL)', 'Moyenne de ta charge sur 7 jours. Elle réagit vite : une grosse semaine la fait grimper, du repos la fait redescendre.'],
  tsb: ['Fraîcheur (TSB)', 'Fitness moins fatigue. Entre −10 et −30 : bloc d’entraînement productif ; autour de 0 : équilibre ; au-dessus de +5 : frais et prêt à performer ; au-dessus de +20 : tu perds peut-être de la forme.'],
  acwr: ['Ratio aigu/chronique', 'Fatigue ÷ fitness. Entre 0,8 et 1,3 : progression maîtrisée ; au-dessus de 1,5 : hausse de charge brutale et risque de blessure accru.'],
  load: ['Charge estimée', 'Score d’effort d’une séance (échelle de type TSS : 100 ≈ 1 h au seuil). Calculé avec la FC moyenne, ou la puissance si ton FTP est renseigné, sinon avec la durée.'],
  vdot: ['VDOT', 'Indice de niveau de course (Jack Daniels) déduit de tes meilleures performances. Il permet de prédire des temps sur d’autres distances et de calculer tes allures d’entraînement.'],
  zones: ['Zones de fréquence cardiaque', 'Cinq intensités, de Z1 (récupération) à Z5 (maximale). Elles sont calculées en pourcentages de ta FC max.'],
  efficiency: ['Efficacité aérobie', 'Vitesse (en m/min) par battement de cœur. Une hausse signifie que tu cours plus vite à la même fréquence cardiaque.'],
  hr: ['FC max et FC repos', 'Valeurs servant à calculer la charge et les zones. Laisse vide pour utiliser l’estimation automatique tirée de tes sorties.'],
  ramp: ['Montée de charge', 'Charge des 7 derniers jours divisée par la moyenne hebdomadaire des 4 semaines précédentes. Au-delà de ×1,3, le risque de blessure augmente.'],
  monotony: ['Monotonie', 'Charge moyenne par jour divisée par son écart-type sur 7 jours (Foster). Au-dessus de 2, tes journées se ressemblent trop : alterne jours durs, faciles et vrais jours de repos.'],
  steps: ['Nombre de pas', 'Calculé, car Strava ne fournit pas les pas : cadence moyenne enregistrée par ta montre × temps en mouvement ; à défaut, cadence estimée d’après ta vitesse (course 150 à 190 pas/min, marche 90 à 130). Seules la course et la marche sont comptées, pas les pas de la vie quotidienne.'],
};
