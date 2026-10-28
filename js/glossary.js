// Définitions des termes techniques : affichées en bulles d'aide et dans la page Aide.
export const GLOSSARY = {
  ctl: ['Fitness (CTL)', 'Moyenne glissante de ta charge d’entraînement sur 42 jours. Elle monte avec la régularité : plus elle est haute, plus ta base d’endurance est solide.'],
  atl: ['Fatigue (ATL)', 'Moyenne de ta charge sur 7 jours. Elle réagit vite : une grosse semaine la fait grimper, du repos la fait redescendre.'],
  tsb: ['Fraîcheur (TSB)', 'Fitness moins fatigue. Entre −10 et −30 : bloc d’entraînement productif ; autour de 0 : équilibre ; au-dessus de +5 : frais et prêt à performer ; au-dessus de +20 : tu perds peut-être de la forme.'],
  acwr: ['Ratio aigu/chronique', 'Fatigue ÷ fitness. Entre 0,8 et 1,3 : progression maîtrisée ; au-dessus de 1,5 : hausse de charge brutale et risque de blessure accru.'],
  load: ['Charge estimée', 'Score d’effort d’une séance (échelle de type TSS : 100 ≈ 1 h au seuil). Calculé avec la FC moyenne, ou la puissance si ton FTP est renseigné, sinon avec la durée.'],
  vdot: ['VDOT', 'Indice de niveau de course (Jack Daniels) déduit de tes meilleures performances. Il permet de prédire des temps sur d’autres distances et de calculer tes allures d’entraînement.'],
  gap: ['Allure ajustée au dénivelé (GAP)', 'Allure équivalente sur terrain plat : les montées (plus dures) et les descentes (plus faciles) sont corrigées pour comparer des sorties vallonnées.'],
  drift: ['Dérive cardiaque', 'Baisse du rapport vitesse/fréquence cardiaque entre la première et la seconde moitié d’une sortie. Moins de 5 % : bonne endurance aérobie.'],
  zones: ['Zones de fréquence cardiaque', 'Cinq intensités, de Z1 (récupération) à Z5 (maximale). Tes zones Strava sont utilisées si elles sont disponibles, sinon des pourcentages de ta FC max.'],
  efficiency: ['Efficacité aérobie', 'Vitesse (en m/min) par battement de cœur. Une hausse signifie que tu cours plus vite à la même fréquence cardiaque.'],
  deep: ['Analyse approfondie', 'Récupération en tâche de fond du détail de chaque course (vrais meilleurs efforts), dans la limite des quotas Strava.'],
  quota: ['Quota Strava', 'Strava limite le nombre de requêtes (100 par 15 minutes et 1 000 par jour pour une application standard). Stride garde une réserve pour ton usage.'],
  hr: ['FC max et FC repos', 'Valeurs servant à calculer la charge et les zones. Laisse vide pour utiliser l’estimation automatique tirée de tes sorties.'],
  ramp: ['Montée de charge', 'Charge des 7 derniers jours divisée par la moyenne hebdomadaire des 4 semaines précédentes. Au-delà de ×1,3, le risque de blessure augmente.'],
  monotony: ['Monotonie', 'Charge moyenne par jour divisée par son écart-type sur 7 jours (Foster). Au-dessus de 2, tes journées se ressemblent trop : alterne jours durs, faciles et vrais jours de repos.'],
  similar: ['Sorties similaires', 'Même sport, même point de départ (à 300 m près) et distance proche (±12 %) : de quoi mesurer ta progression sur un parcours.'],
};
