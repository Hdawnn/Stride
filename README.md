# Stride

Tableau de bord d'entraînement connecté à Strava : forme / fatigue, records, prédictions de course, heatmap, objectifs, analyses détaillées. Sans build, sans dépendance : HTML + JS (modules ES) côté navigateur, fonctions serverless Node pour l'OAuth.

## Pages

| Page | Contenu |
|---|---|
| Tableau de bord | KPI de la semaine vs semaine précédente, volume sur 12 semaines, forme du jour + conseil, régularité, objectifs |
| Activités | Recherche, filtres (type, période), tris, détail de chaque sortie (carte, allure, FC, altitude, splits, meilleurs efforts) |
| Charge | Fitness (CTL) / fatigue (ATL) / fraîcheur (TSB), ratio aigu/chronique, charge hebdomadaire |
| Records | Records personnels, meilleurs temps par distance clé, prédictions 5 km → marathon (Riegel) |
| Carte | Heatmap de tous tes tracés |
| Objectifs | Km annuels et mensuels par sport, rythme nécessaire, projection |
| Analyses | Calendrier d'activité, volume mensuel, cumul annuel comparé, jours/heures, intensité, efficacité aérobie, kilométrage du matériel |
| Réglages | FC max / repos, FTP, unités (métrique/impérial), thème, export CSV |

Un mode **démo** (données générées) permet de tout essayer sans compte.

## Lancer en local

1. Créer une application sur <https://www.strava.com/settings/api> avec **Authorization Callback Domain** = `localhost`.
2. `cp .env.example .env` puis renseigner `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET` et `SESSION_SECRET` (`openssl rand -hex 32`).
3. `npm run dev` (Node ≥ 18) puis ouvrir <http://localhost:3000>.

Sans `.env`, le site fonctionne en mode démo uniquement.

## Déployer sur Vercel

1. Importer le dépôt (aucun build requis : `vercel.json` est déjà prêt).
2. Ajouter les trois variables d'environnement ci-dessus.
3. Dans les réglages de l'app Strava, remplacer le callback domain par ton domaine Vercel (ex. `stride.vercel.app`).

## Architecture

- `api/` : fonctions serverless (`login`, `callback`, `session`, `strava`, `logout`). Le secret client reste côté serveur ; les jetons sont stockés dans un cookie `httpOnly` chiffré (AES-256-GCM). `api/strava.js` relaie uniquement une liste blanche d'endpoints en lecture et rafraîchit le jeton automatiquement.
- `js/` : application (routage par hash), analyses (`analytics.js`), graphiques SVG maison (`charts.js`), cache IndexedDB (`store.js`), vues dans `js/views/`.
- Synchronisation incrémentale : seules les activités plus récentes que le cache sont demandées (200 par requête), ce qui reste très en dessous des limites de l'API Strava (100 requêtes / 15 min, 1000 / jour).

## Limites à connaître

- Charge d'entraînement, prédictions et répartition d'intensité sont des **estimations** (modèles Banister/TSS et Riegel, FC moyenne par sortie). Indicatives, pas médicales.
- Les records par distance reposent sur les sorties entières ; les vrais meilleurs temps sur segment apparaissent dans le détail d'une activité (champ « meilleurs efforts » de Strava).
- Une application Strava non validée est limitée à un petit nombre d'athlètes (le tien inclus). Les conditions de l'API Strava interdisent d'afficher les données d'un utilisateur à d'autres personnes : garde l'usage personnel ou chaque utilisateur voit ses propres données.
