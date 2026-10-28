
import { GLOSSARY } from '../glossary.js';

import { card } from '../ui.js';
import { h, put } from '../util.js';

const kbd = (...keys) => keys.map((k) => h('span', { class: 'kbd' }, k));
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || '');

export const SHORTCUTS = [
  [[isMac ? '⌘' : 'Ctrl', 'K'], 'Ouvrir la recherche et les commandes (ou la touche /)'],
  [['?'], 'Afficher les raccourcis clavier'],
  [['g', 'd'], 'Aller au tableau de bord'],
  [['g', 'a'], 'Aller aux activités'],
  [['g', 'b'], 'Aller aux bilans'],
  [['g', 'c'], 'Aller à la charge d’entraînement'],
  [['g', 'n'], 'Aller à mon niveau'],
  [['g', 'p'], 'Aller à la santé et à la récupération'],
  [['g', 'e'], 'Aller au matériel (équipement)'],
  [['g', 'v'], 'Aller à la comparaison (versus)'],
  [['g', 'r'], 'Aller aux records'],
  [['g', 'm'], 'Aller à la carte'],
  [['g', 'o'], 'Aller aux objectifs'],
  [['g', 'u'], 'Aller aux outils'],
  [['g', 's'], 'Aller aux réglages'],
  [['g', 'h'], 'Aller à l’aide'],
  [['←', '→'], 'Activité précédente ou suivante (dans le détail d’une sortie)'],
  [['Échap'], 'Fermer une fenêtre, la recherche ou une carte agrandie'],
];

const FAQ = [
  ['Pourquoi la première synchronisation est-elle longue ?', 'Strava fournit tes activités par paquets de 200 et limite le nombre de requêtes. Tes sorties les plus récentes s’affichent dès le premier paquet ; ensuite seules les nouvelles activités sont demandées.'],
  ['Pourquoi mes records diffèrent-ils de ceux de Strava ?', 'Les meilleurs efforts viennent de l’analyse approfondie, qui traite tes courses les plus récentes d’abord, dans la limite des quotas Strava. Tant qu’elle n’est pas terminée, certains records anciens manquent. Strava compte aussi des segments que Stride n’utilise pas.'],
  ['Une activité supprimée ou modifiée sur Strava apparaît encore', 'La liste est relue en entier tous les 3 jours. Pour forcer la mise à jour tout de suite : Réglages › Tout resynchroniser.'],
  ['Mes données sont-elles envoyées quelque part ?', 'Non. Ta session est un cookie chiffré sur ce navigateur, tes activités sont stockées dans ce navigateur (IndexedDB) et tous les calculs se font localement. Seules les requêtes vers Strava transitent par le serveur de Stride, qui ne conserve rien.'],
  ['Comment corriger la charge ou les zones ?', 'Renseigne ta FC max, ta FC repos et, à vélo, ton FTP dans Réglages. Sans valeur, Stride estime la FC max d’après tes sorties.'],
  ['Comment installer Stride comme une application ?', 'Sur ordinateur et Android : icône d’installation dans la barre d’adresse (ou Réglages). Sur iPhone : Partager › Sur l’écran d’accueil.'],
  ['Comment effacer toutes mes données ?', 'Réglages › Déconnecter et révoquer l’accès Strava : l’autorisation est supprimée côté Strava et le cache de ce navigateur est vidé.'],
];

export function help(root) {
  const gl = Object.values(GLOSSARY);
  put(root, 
    card('Prise en main', 'Trois minutes pour tirer le meilleur de Stride',
      h('ol', { class: 'steps' },
        h('li', null, h('b', null, 'Laisse la synchronisation se terminer. '), 'Tes sorties récentes apparaissent tout de suite, l’historique complet suit. La barre « Analyse approfondie » en bas à gauche récupère tes vrais meilleurs efforts.'),
        h('li', null, h('b', null, 'Fixe une course et des objectifs. '), 'Dans Objectifs : date, distance et temps visé donnent un plan semaine par semaine ; la séance conseillée du tableau de bord s’y adapte.'),
        h('li', null, h('b', null, 'Ouvre une sortie. '), 'Survole les graphiques : la position s’affiche sur la carte. Les tours, les zones et les sorties similaires t’aident à comparer.'),
        h('li', null, h('b', null, 'Navigue au clavier. '), 'Ctrl/Cmd + K cherche une page, une activité ou une action.')
      )),
    card('Glossaire', 'Les termes techniques utilisés dans Stride',
      h('div', { class: 'help-grid' }, gl.map(([t, d]) => h('div', { class: 'gl-item' }, h('b', null, t), h('p', null, d))))),
    card('Raccourcis clavier', null,
      h('table', { class: 'sc-table' }, h('tbody', null, SHORTCUTS.map(([keys, d]) => h('tr', null, h('td', null, kbd(...keys)), h('td', null, d)))))),
    card('Questions fréquentes', null, FAQ.map(([q, a]) => h('details', { class: 'faq' }, h('summary', null, q), h('p', null, a)))),
    card('À propos', null,
      h('p', { style: 'font-size:14px' }, 'Stride lit tes activités avec l’API officielle de Strava, en lecture seule. Typographies Inter et Instrument Serif (licence SIL OFL), cartes © les contributeurs d’OpenStreetMap. Les calculs de charge, de niveau (VDOT) et de plan sont des estimations indicatives, pas des avis médicaux.'),
      h('p', { style: 'margin-top:10px' }, h('a', { class: 'strava-link', href: 'https://www.strava.com', target: '_blank', rel: 'noopener' }, 'Powered by Strava ↗')))
  );
}
