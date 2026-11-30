/* ═══════════════════════════════════════════════════════════════════
   Étapes et textes du guide SwiftyPharm
   ───────────────────────────────────────────────────────────────────
   POUR MODIFIER UN TEXTE : changez « titre », « texte » ou « petit »
   dans le bloc TEXTES ci-dessous. Gardez 2 ou 3 lignes par bulle.
   Le bas du fichier décrit où pointe chaque bulle : inutile d'y toucher.
   ═══════════════════════════════════════════════════════════════════ */
window.SWIFTY_ETAPES = (function(){
  'use strict';

  // Comptes créés à partir de cette date : le guide s'ouvre tout seul à la
  // première connexion. Les comptes plus anciens ne le voient pas
  // automatiquement (bouton « Revoir le guide » dans Aide et assistance).
  const NOUVEAUX_COMPTES_DEPUIS = '2026-11-23T00:00:00Z';

  // ═════════════════════════════════════════════
  //  TEXTES
  // ═════════════════════════════════════════════
  const TEXTES = {

    // ── Guide de prise en main (back office, première connexion) ──
    priseEnMain: {
      bienvenue:   { titre: 'Bienvenue sur votre espace',
                     texte: 'En une minute, voici où tout se trouve. Ce guide reste disponible dans Aide et assistance.' },
      tableau:     { titre: 'Votre tableau de bord',
                     texte: 'Ordonnances reçues, clics vers votre avis Google et vos réseaux, commandes : tout est ici.' },
      maPage:      { titre: 'Ma page',
                     texte: 'Votre nom, votre logo et votre bannière. Cliquez sur une image pour la changer. Tout s’enregistre tout seul.' },
      liens:       { titre: 'Les boutons de votre page',
                     texte: 'Avis Google, Instagram, Facebook, Doctolib… Touchez un logo pour le régler, ou <b>+</b> pour en ajouter un.' },
      horaires:    { titre: 'Vos horaires',
                     texte: 'Modifiez-les ici : votre page est à jour aussitôt. Cochez « Fermé » pour un jour de fermeture.' },
      ordonnances: { titre: 'La réception des ordonnances',
                     texte: 'Les ordonnances de vos patients arrivent à cette adresse email. Envoyez-vous une ordonnance test pour vérifier.' },
      vente:       { titre: 'Vente',
                     texte: 'Les commandes click & collect de vos patients arrivent ici. Vos articles se gèrent dans l’onglet Promotions.' },
      voirPage:    { titre: 'Voir ma page',
                     texte: 'Ouvrez votre page à tout moment, telle que vos patients la voient sur leur téléphone.' },
      aide:        { titre: 'Une question ?',
                     texte: 'Écrivez-nous ici : un conseiller vous répond. Vous y retrouverez aussi ce guide.' },
      checklist:   { titre: 'Commencez par ici',
                     texte: 'Complétez ce qui manque : chaque bouton vous emmène au bon endroit. Bonne prise en main !',
                     bouton: 'C’est parti' },
    },

    // ── Démo de swiftypharm.fr/pro (pharmacie fictive) ──
    demo: {
      bienvenue:   { titre: 'Bienvenue dans la démo',
                     texte: 'Voici le back office de la Pharmacie des Tilleuls, une pharmacie fictive. En une minute, voyez ce que vous pourrez faire vous-même.',
                     bouton: 'Commencer la visite' },
      tableau:     { titre: 'Ce que votre page vous apporte',
                     texte: 'Chaque mois, vous voyez les ordonnances reçues, les clics vers votre avis Google et vos réseaux, et vos commandes.',
                     petit: 'Chiffres d’exemple.' },
      maPage:      { titre: 'Votre page, en toute autonomie',
                     texte: 'Logo, nom, bannière : vous les changez vous-même, sans attendre personne. Tout s’enregistre automatiquement.' },
      liens:       { titre: 'Les boutons de votre page',
                     texte: 'Avis Google, Instagram, Facebook, Doctolib : vous choisissez. Le bouton Google ouvre directement la fenêtre de notation.' },
      swiftyplus:  { titre: 'En option : SwiftyPlus',
                     texte: 'L’alerte mécontentement : un patient déçu peut vous écrire directement, et vous rattrapez la situation. Touchez une étoile pour essayer.',
                     petit: 'L’accès SwiftyPharm reste sans abonnement. SwiftyPlus est une option à 9,90 € par mois, sans engagement.' },
      horaires:    { titre: 'Vos horaires',
                     texte: 'Fermeture exceptionnelle, nouveaux horaires : modifiés en 10 secondes, et votre page est à jour aussitôt.' },
      ordonnances: { titre: 'Les ordonnances',
                     texte: 'Elles arrivent par email, à l’adresse de votre choix. Elles sont transmises, jamais stockées.' },
      vente:       { titre: 'Click & collect',
                     texte: 'Vos patients commandent vos promotions en ligne. Chaque commande arrive ici, et vous la marquez comme prête.' },
      voirPage:    { titre: 'Ce que voient vos patients',
                     texte: 'Leur page, sur leur téléphone. Chaque modification y apparaît aussitôt. Faites défiler pour la découvrir.' },
      aide:        { titre: 'Jamais seul',
                     texte: 'Une question ? Un conseiller vous répond, 7 jours sur 7.' },
      fin:         { titre: 'À vous de jouer',
                     texte: 'Rien n’est enregistré dans cette démo : explorez librement, ou demandez-nous un devis.',
                     devis: 'Demander un devis', explorer: 'Explorer librement', revoir: 'Revoir' },
    },
  };

  // ═════════════════════════════════════════════
  //  OÙ POINTE CHAQUE BULLE
  // ═════════════════════════════════════════════
  // Fonctions du back office (allerA…) appelées au moment de l'étape.
  const ouvrir = (onglet, sous) => () => { window.allerA(onglet, sous ? { sous } : {}); };
  const carte = id => () => { const el = document.getElementById(id); return el && el.closest('.card'); };

  const CIBLES = {
    tableau:     { cible: '#section-accueil .kpis',  avant: ouvrir('accueil') },
    maPage:      { cible: '#pan-identite',            avant: ouvrir('page', 'identite') },
    liens:       { cible: '#section-liens .card',    avant: ouvrir('liens') },
    horaires:    { cible: '#section-horaires .card', avant: ouvrir('horaires') },
    ordonnances: { cible: carte('ph-email'),         avant: ouvrir('ordonnances') },
    vente:       { cible: ['#cmd-list .cmd-card', '#cmd-list'], avant: ouvrir('commandes') },
    voirPage:    { cible: ['#btn-view-page', '#sb-url'], rayon: 24 },
    aide:        { cible: '#sav-fab', rayon: 40, marge: 6 },
    checklist:   { cible: '#completion-card',         avant: ouvrir('accueil') },
  };

  // Typographie française : espace insécable avant : ; ! ? et dans « »
  const fr = s => s && s.replace(/ ([:;!?»])/g, ' $1').replace(/« /g, '« ');

  function etape(texte, cle, extra){
    return Object.assign({}, CIBLES[cle] || {}, {
      titre: fr(texte.titre), texte: fr(texte.texte), petit: fr(texte.petit),
      suivant: texte.bouton,
    }, extra || {});
  }

  // ── Guide de prise en main ──
  function priseEnMain(){
    const T = TEXTES.priseEnMain;
    return [
      etape(T.bienvenue, null, { avant: ouvrir('accueil') }),
      etape(T.tableau, 'tableau'),
      etape(T.maPage, 'maPage'),
      etape(T.liens, 'liens'),
      etape(T.horaires, 'horaires'),
      etape(T.ordonnances, 'ordonnances'),
      etape(T.vente, 'vente'),
      etape(T.voirPage, 'voirPage', { avant: ouvrir('accueil') }),
      etape(T.aide, 'aide'),
      etape(T.checklist, 'checklist'),
    ];
  }

  // ── Démo /pro ── (actions : { devis, explorer, revoir, telephone })
  function demo(actions){
    const T = TEXTES.demo;
    const tel = actions.telephone;
    return [
      etape(T.bienvenue, null, { avant: ouvrir('accueil'), sansPasser: true }),
      etape(T.tableau, 'tableau'),
      etape(T.maPage, 'maPage'),
      etape(T.liens, 'liens'),
      etape(T.swiftyplus, null, {
        cible: '#dm-tel', rayon: 44, marge: 4, interactif: true, position: 'gauche',
        avant: () => tel.swiftyplus(), apres: () => tel.fermer(),
      }),
      etape(T.horaires, 'horaires'),
      etape(T.ordonnances, 'ordonnances'),
      etape(T.vente, 'vente'),
      etape(T.voirPage, null, {
        cible: '#dm-tel', rayon: 44, marge: 4, interactif: true, position: 'gauche',
        avant: () => tel.page(), apres: () => tel.fermer(),
      }),
      etape(T.aide, 'aide', { avant: ouvrir('accueil') }),
      etape(T.fin, null, {
        boutons: [
          { libelle: T.fin.devis,    style: 'plein',   action: g => { g.terminer('devis'); actions.devis(); } },
          { libelle: T.fin.explorer, style: 'contour', action: g => { g.terminer('fini'); actions.explorer(); } },
          { libelle: T.fin.revoir,   style: 'lien',    action: g => { g.allerA(0); } },
        ],
      }),
    ];
  }

  // En-tête collant du back office sur téléphone (nom de la pharmacie) :
  // le guide ne cache rien derrière.
  function margeHaute(){
    const m = document.querySelector('.mtop');
    if (!m || !m.offsetParent) return 0;
    const pos = getComputedStyle(m).position;
    return (pos === 'sticky' || pos === 'fixed') ? Math.max(0, m.getBoundingClientRect().bottom) : 0;
  }

  return { nouveauxComptesDepuis: NOUVEAUX_COMPTES_DEPUIS, textes: TEXTES, priseEnMain, demo, margeHaute };
})();
