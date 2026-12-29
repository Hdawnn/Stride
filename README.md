# Stride

Tableau de bord d'entraînement à partir de l'export de tes données Strava. Site statique : HTML et JavaScript (modules ES), aucune étape de build, aucun serveur, aucun compte.

## Utiliser

1. Sur strava.com : Réglages › Mon compte › « Télécharger ou supprimer votre compte » › « Demander votre archive ».
2. À la réception de l'e-mail, télécharge le ZIP.
3. Ouvre le site et importe le ZIP (ou le fichier `activities.csv` qu'il contient).

Pour ajouter tes nouvelles sorties, importe une archive plus récente dans Réglages.

## Ce que fait le site

Tableau de bord et séance conseillée, activités (recherche, filtres, export CSV, ressenti), bilans, charge et forme (CTL, ATL, TSB), niveau et VDOT, analyses, santé et récupération, matériel, comparaisons, objectifs avec plan de course, calculateurs d'allure. Installable (PWA) et utilisable hors ligne.

L'archive ne contient que les totaux de chaque sortie : ni carte, ni graphiques détaillés.

## Données

Tout reste dans le navigateur (IndexedDB et stockage local). Rien n'est envoyé à un serveur.

## Développement

```bash
npm run dev   # http://localhost:3000
npm test
```

Code dans `js/`, vues dans `js/views/`, tests dans `tests/`. En-têtes de sécurité dans `vercel.json`.

## Limites

Charge, VDOT, plan et séance conseillée sont des estimations indicatives, pas des avis médicaux. Polices Inter et Instrument Serif sous licence SIL OFL 1.1.
