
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
  [['g', 'o'], 'Aller aux objectifs'],
  [['g', 'u'], 'Aller aux outils'],
  [['g', 's'], 'Aller aux réglages'],
  [['g', 'h'], 'Aller à l’aide'],
  [['←', '→'], 'Activité précédente ou suivante (dans le détail d’une sortie)'],
  [['Échap'], 'Fermer une fenêtre ou la recherche'],
];

const FAQ = [
  ['Comment ajouter mes nouvelles sorties ?', 'Demande une nouvelle archive à Strava puis importe-la dans Réglages : les activités déjà présentes sont conservées, seules les nouvelles sont ajoutées.'],
  ['Pourquoi mes records diffèrent-ils de ceux de Strava ?', 'L’archive contient les totaux de chaque sortie. Les records de Stride portent donc sur des sorties entières, sans les segments à l’intérieur d’une sortie.'],
  ['Mes données sont-elles envoyées quelque part ?', 'Non. L’archive est lue par ton navigateur, qui stocke les activités (IndexedDB) et fait tous les calculs.'],
  ['Comment corriger la charge ou les zones ?', 'Renseigne ta FC max, ta FC repos et, à vélo, ton FTP dans Réglages. Sans valeur, Stride estime la FC max d’après tes sorties.'],
  ['Comment installer Stride comme une application ?', 'Sur ordinateur et Android : icône d’installation dans la barre d’adresse (ou Réglages). Sur iPhone : Partager › Sur l’écran d’accueil.'],
  ['Comment effacer toutes mes données ?', 'Réglages › Supprimer les données importées. Effacer les données de navigation de ce site supprime aussi les notes et les réglages.'],
];

export function help(root) {
  const gl = Object.values(GLOSSARY);
  put(root, 
    card('Prise en main', 'Trois minutes pour tirer le meilleur de Stride',
      h('ol', { class: 'steps' },
        h('li', null, h('b', null, 'Importe ton archive Strava. '), 'Toutes tes sorties apparaissent d’un coup, sans compte ni connexion.'),
        h('li', null, h('b', null, 'Fixe une course et des objectifs. '), 'Dans Objectifs : date, distance et temps visé donnent un plan semaine par semaine ; la séance conseillée du tableau de bord s’y adapte.'),
        h('li', null, h('b', null, 'Ouvre une sortie. '), 'Note ton ressenti et compare-la avec une autre sortie.'),
        h('li', null, h('b', null, 'Navigue au clavier. '), 'Ctrl/Cmd + K cherche une page, une activité ou une action.')
      )),
    card('Glossaire', 'Les termes techniques utilisés dans Stride',
      h('div', { class: 'help-grid' }, gl.map(([t, d]) => h('div', { class: 'gl-item' }, h('b', null, t), h('p', null, d))))),
    card('Raccourcis clavier', null,
      h('table', { class: 'sc-table' }, h('tbody', null, SHORTCUTS.map(([keys, d]) => h('tr', null, h('td', null, kbd(...keys)), h('td', null, d)))))),
    card('Questions fréquentes', null, FAQ.map(([q, a]) => h('details', { class: 'faq' }, h('summary', null, q), h('p', null, a)))),
    card('À propos', null,
      h('p', { style: 'font-size:14px' }, 'Stride analyse l’archive d’export de tes données Strava. Typographies Inter et Instrument Serif (licence SIL OFL). Les calculs de charge, de niveau (VDOT) et de plan sont des estimations indicatives, pas des avis médicaux.'))
  );
}
