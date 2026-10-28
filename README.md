# Stride

Tableau de bord d'entraînement connecté à Strava. Aucune étape de build : HTML + JavaScript (modules ES) côté navigateur, quelques fonctions serverless Node pour l'authentification.

## Ce que fait le site

| Page | Contenu |
|---|---|
| **Tableau de bord** | KPI de la semaine vs précédente, semaine jour par jour, volume sur 12 semaines, forme du jour, **séance conseillée** (alignée sur ton plan de course), compte à rebours, records récents, régularité, objectifs |
| **Activités** | Recherche avec surlignage, filtres (type, compétitions, période dont « cette année » et « l'an dernier »), **tris par colonne** (date, distance, durée, vitesse, dénivelé, FC, charge), résumé de la sélection, **export CSV de la sélection**, en-têtes de tableau qui restent visibles, vignettes de parcours, liste adaptée au mobile (recherche insensible aux accents). Détail de chaque sortie : carte **synchronisée avec les graphiques**, allure + **allure ajustée au dénivelé (GAP)**, FC, altitude, **zones de FC**, **dérive cardiaque**, **tours** des séances, kilomètre par kilomètre, meilleurs efforts, **sorties similaires** (même parcours) |
| **Bilans** | Semaine, mois ou année comparés (ou **Tout** l’historique, par mois puis par année) à la période précédente, calendrier du mois, zoom par clic (année → mois → semaine → séance), résumé à copier |
| **Charge** | Fitness (CTL) / fatigue (ATL) / fraîcheur (TSB), ratio aigu/chronique, charge hebdomadaire |
| **Mon niveau** | **Questionnaire** en trois étapes (âge, sexe, poids, ancienneté, objectif, blessure), puis **indice sur 100 par discipline** (course, vélo, natation, marche) avec curseurs, détail performance / volume / régularité, **projections** à 3, 6 et 12 mois (scénarios prudent et optimiste, temps de course projetés, palier suivant) et **conseils** personnalisés, et **évolution de l'indice** reconstituée sur 24 mois |
| **Santé et récup** | **Risque de surcharge** (faible, modéré, élevé) d'après le ratio aigu/chronique, la montée de charge, la monotonie, les jours de repos, les séances intenses et les pics de séance longue ; signaux expliqués, courbe du ratio, charge hebdomadaire et **charge conseillée pour la semaine suivante** |
| **Matériel** | Kilométrage par paire de chaussures et par vélo, **jauge d'usure** avec limite modifiable, projection (« limite dans N semaines »), rotation des chaussures, matériel mis de côté, alerte sur le tableau de bord |
| **Comparer** | **Deux périodes** (semaine, mois, même mois l'an dernier, 30 jours, année, ou dates libres) avec indicateurs, écarts et courbe de distance cumulée ; **deux activités** côte à côte avec la meilleure sortie similaire en un clic |
| **Records** | **Niveau de course (VDOT)** et son évolution, temps équivalents, **allures d'entraînement**, **compétitions**, **vrais meilleurs efforts** de 400 m au marathon et leur progression |
| **Carte** | Heatmap de tous tes tracés (clair et sombre) |
| **Objectifs** | **Objectif course** (date, distance, temps visé) → réalisme, **plan semaine par semaine** avec répartition des séances ; objectifs annuels/mensuels avec suggestion d'après l'an dernier |
| **Analyses** | Calendrier d'activité, volume mensuel, cumul annuel comparé, jours/heures, distances, sortie la plus longue, intensité, efficacité aérobie, kilométrage des chaussures et vélos |
| **Outils** | Calculateur d'allure, plan d'allure kilomètre par kilomètre (régulier, négatif, positif), équivalences, zones de FC |
| **Aide** | Prise en main, **glossaire** (CTL, ATL, TSB, VDOT, GAP, dérive…), raccourcis clavier, FAQ |
| **Réglages** | FC max/repos (estimées si vides), FTP, unités, thème, quota Strava, export CSV, déconnexion ou révocation d'accès |

Design : système de design maison (jetons de couleur, typographie Inter + Instrument Serif auto-hébergées, thèmes clair/sombre soignés, anneaux de progression, graphiques lissés et animés, navigation latérale groupée sur ordinateur et barre flottante sur mobile, mouvement qui respecte `prefers-reduced-motion`).

Transversal : recherche et commandes au clavier (**Ctrl/Cmd + K** ou **/**), navigation par séquences (**g** puis **d**, **a**, **b**, **c**, **n**, **p**, **e**, **v**, **r**, **m**, **o**, **u**, **s**, **h**) et **?** pour la liste des raccourcis, flèches ← → (ou balayage sur mobile) entre activités, thème clair/sombre/automatique, installable sur mobile (PWA) et consultable hors ligne, accessibilité clavier et lecteurs d'écran.

**Sans connexion Strava** : l'archive d'export de tes données (ZIP ou `activities.csv`, intitulés anglais ou français) s'importe depuis l'accueil, l'écran de configuration ou les Réglages ; tout reste dans le navigateur et le site fonctionne ensuite sans l'API (sans cartes ni graphiques détaillés). **Journal** : ressenti de 1 à 5 et note par sortie (enregistrés localement, exportés dans le CSV), croisés avec ta fraîcheur dans Analyses.

**Pas calculés** : Strava ne fournit pas les pas, Stride les déduit de la cadence enregistrée par ta montre (ou d'une cadence estimée d'après la vitesse) pour la course et la marche : fiche d'activité, tableau de bord, bilans, courbe hebdomadaire dans Analyses, export CSV.

Confort d'usage : la fermeture d'une fiche d'activité ou une synchronisation sans nouveauté ne redessinent pas la page (défilement, recherche et focus conservés), annonce des nouvelles activités, clic sur un jour du calendrier d'activité pour ouvrir la sortie, écran de démarrage et modules préchargés, impression des pages, guide de prise en main sur le tableau de bord, bulles d'aide (?) sur les notions techniques, **préférences mémorisées** (filtre de sport, période, tri, plages des graphiques, carte), heure de dernière synchronisation, cartes **agrandissables** (plein écran sur la heatmap), annulation de la suppression d'un objectif course, carte d'installation de l'application, typographie française (espaces insécables), cibles tactiles élargies sur écran tactile et mode contraste forcé.

## Lancer en local

1. Créer une application sur <https://www.strava.com/settings/api> avec **Authorization Callback Domain** = `localhost`.
2. `cp .env.example .env` puis renseigner `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET` et `SESSION_SECRET` (`openssl rand -hex 32`).
3. `npm run dev` (Node ≥ 18) puis ouvrir <http://localhost:3000/> (le serveur sert l'application).

Sans les trois variables, le site affiche un écran d'aide à la configuration.

## Déployer sur Vercel

1. Importer le dépôt (aucun build requis : `vercel.json` est prêt, dont les en-têtes de sécurité).
2. Ajouter les trois variables d'environnement.
3. Dans les réglages de l'app Strava, remplacer le callback domain par ton domaine Vercel (ex. `projet-stride.vercel.app` ; l'URL de rappel reste `/api/callback`, puis Strava renvoie vers `/`).

## Architecture

- `api/` : fonctions serverless `login`, `callback`, `session`, `strava`, `logout`. Le secret client reste côté serveur ; les jetons sont dans un cookie `httpOnly` chiffré (AES-256-GCM). `api/strava.js` relaie uniquement une liste blanche d'endpoints en lecture, renouvelle le jeton et efface la session si l'accès est révoqué. `logout` vérifie l'origine de la requête et peut révoquer l'autorisation côté Strava.
- `js/` : application (routage par hash), `analytics.js` (charge, records, GAP, dérive…), `running.js` (VDOT, allures, plan d'allure), `plan.js` (plan de course), `coach.js` (séance conseillée), graphiques SVG maison (`charts.js`), cache IndexedDB (`store.js`), vues dans `js/views/`.
- **Synchronisation** : incrémentale (seules les nouvelles activités, 200 par requête). Toutes les 3 jours, relecture complète de la liste pour répercuter suppressions et modifications. Resynchronisation au retour sur l'onglet après 10 minutes. Affichage dès la première page reçue.
- **Analyse approfondie** (`js/enrich.js`) : en tâche de fond, récupère le détail de chaque course (meilleurs efforts réels). Les quotas Strava sont lus dans les en-têtes de réponse ; l'analyse s'arrête à 75 % du quota 15 min et 85 % du quota journalier, attend la fenêtre suivante puis reprend. Les requêtes sont sérialisées (un seul renouvellement de jeton à la fois).
- **Synchronisation robuste** : « Tout resynchroniser » ne vide le cache local qu'après réception des données (un échec réseau ne fait rien perdre) ; la synchronisation reprend au retour du réseau ; l'analyse approfondie s'interrompt après des échecs réseau répétés.
- **Cache** : le format est versionné (`SCHEMA` dans `js/api.js`) ; changer d'athlète sur un même navigateur vide le cache.

## Sécurité

Cookie de session chiffré, `httpOnly`, `Secure`, `SameSite=Lax` ; vérification du paramètre `state` OAuth ; liste blanche des endpoints relayés ; Content-Security-Policy stricte, intégrité (SRI) des fichiers Leaflet chargés depuis le CDN, lecture tolérante des cookies mal encodés, HSTS, `X-Frame-Options`, `Permissions-Policy` (voir `vercel.json`, appliqués aussi par `dev-server.js`). « Déconnecter et révoquer l'accès Strava » dans les Réglages révoque l'autorisation et efface le cache local.

## Tests

`npm test` lance 84 tests (`node:test`, sans dépendance) : VDOT (valeurs des tables de Daniels), allures, plan d'allure, charge et forme, records, zones, dérive cardiaque, GAP, parcours similaires, plan de course, séance conseillée, niveau par discipline et projections, session chiffrée et cookies mal encodés, protection d’origine, polyligne, modules préchargés. Un workflow GitHub Actions les exécute à chaque push.

## Polices

Inter (variable) et Instrument Serif sont auto-hébergées dans `assets/fonts/` sous licence SIL OFL 1.1 (textes de licence inclus).

## Modèles et limites

- Charge d'entraînement (Banister/TSS), VDOT (Daniels), plan de course et séance conseillée sont des **estimations indicatives**, pas des avis médicaux. La forme est initialisée avec la charge moyenne des 28 premiers jours pour éviter une fatigue artificielle sur un historique court.
- Les records « par distance » s'appuient sur les meilleurs efforts de Strava dès que l'analyse approfondie les a récupérés ; sinon sur les sorties entières.
- Une application Strava non validée est limitée à un petit nombre d'athlètes (le tien inclus). Les conditions de l'API Strava interdisent d'afficher les données d'un utilisateur à d'autres personnes : garde l'usage personnel, ou un affichage où chacun ne voit que ses propres données. Vérifie aussi les règles actuelles de conservation des données et d'affichage de la marque.
- **Marque Strava** : le bouton de connexion et l'attribution « Powered by Strava » sont en texte. Les [consignes de marque Strava](https://developers.strava.com/guidelines/) demandent leurs visuels officiels : à ajouter avant toute diffusion publique.
