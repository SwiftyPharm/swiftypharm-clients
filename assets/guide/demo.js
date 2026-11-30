/* ═══════════════════════════════════════════════════════════════════
   Mode démo SwiftyPharm (?demo=1)
   Pharmacie des Tilleuls : pharmacie FICTIVE, utilisée par la démo de
   swiftypharm.fr/pro. Chargé avant supabase.createClient, ce fichier
   intercepte fetch et sendBeacon :
     · les lectures (pharmacie, promotions, commandes, statistiques)
       reçoivent les données ci-dessous ;
     · les écritures (sauvegardes, ordonnances, messages, commandes)
       ne partent jamais : un message « Démo : rien n'est enregistré »
       s'affiche à la place.
   Aucune donnée réelle n'est lue ni écrite. Sans ?demo=1, ce fichier
   n'est pas chargé.
   ═══════════════════════════════════════════════════════════════════ */
(function(){
  'use strict';
  if (!/[?&]demo=1(?:&|#|$)/.test(location.search)) return;

  const SLUG = 'demo-tilleuls';
  const BACK_OFFICE = /backoffice/.test(location.pathname);
  const EMBARQUE = window.parent !== window;            // dans un cadre
  const params = new URLSearchParams(location.search);
  const svg = s => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);

  // ═════════════════════════════════════════════
  //  DONNÉES DE LA PHARMACIE FICTIVE
  // ═════════════════════════════════════════════
  const LOGO = svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#f1f8f3"/><circle cx="200" cy="208" r="138" fill="#1f8a52"/><path d="M318 64c-46-4-82 24-80 74 46 6 80-24 80-74z" fill="#7cc48f"/><path d="M244 134c18-22 38-40 66-60" stroke="#1f6b42" stroke-width="6" fill="none" stroke-linecap="round"/><rect x="170" y="124" width="60" height="168" rx="14" fill="#fff"/><rect x="116" y="178" width="168" height="60" rx="14" fill="#fff"/></svg>');
  const BANNIERE = svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 400" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0f4f31"/><stop offset=".55" stop-color="#1f8a52"/><stop offset="1" stop-color="#5cbf7e"/></linearGradient></defs><rect width="1200" height="400" fill="url(#g)"/><g fill="#fff" opacity=".09"><ellipse cx="980" cy="70" rx="210" ry="80" transform="rotate(-24 980 70)"/><ellipse cx="1120" cy="300" rx="170" ry="66" transform="rotate(32 1120 300)"/><ellipse cx="120" cy="330" rx="200" ry="70" transform="rotate(-18 120 330)"/><ellipse cx="560" cy="-10" rx="190" ry="60" transform="rotate(12 560 -10)"/></g><g fill="#fff" opacity=".07"><circle cx="760" cy="250" r="120"/><circle cx="300" cy="90" r="80"/></g></svg>');
  const PRODUIT = svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#f4f7fb"/><ellipse cx="200" cy="338" rx="110" ry="14" fill="#dde4ee"/><g transform="rotate(-16 200 200)"><rect x="146" y="58" width="108" height="236" rx="22" fill="#fff" stroke="#d3dbe7" stroke-width="4"/><rect x="146" y="140" width="108" height="78" fill="#1f8a52"/><rect x="166" y="160" width="68" height="10" rx="5" fill="#fff" opacity=".9"/><rect x="166" y="180" width="44" height="8" rx="4" fill="#fff" opacity=".7"/><rect x="170" y="292" width="60" height="44" rx="10" fill="#0f4f31"/></g></svg>');

  const GOOGLE_ID = 'ChIJDemoTilleuls2026';
  const PHARMACIE = {
    slug: SLUG,
    nom: 'Pharmacie des Tilleuls',
    soustitre: '',
    telephone: '01 99 00 12 34',                 // plage réservée aux fictions (ARCEP)
    email_contact: 'ordonnances@pharmacie-tilleuls.example',
    adresse: '1 place de l’Exemple',
    adresse_maps: '',
    lat: null, lon: null,
    docteur: 'Dr Claire Martin',
    couleur_fond: '#e6e6e6',
    logo_url: LOGO, logo_base64: '',
    banniere_url: BANNIERE, banniere_base64: '',
    avis_google_url: '', avis_google_demande_at: '',
    horaires: {
      lun: { open: '09:00', close: '19:30', closed: false },
      mar: { open: '09:00', close: '19:30', closed: false },
      mer: { open: '09:00', close: '19:30', closed: false },
      jeu: { open: '09:00', close: '19:30', closed: false },
      ven: { open: '09:00', close: '19:30', closed: false },
      sam: { open: '09:00', close: '19:30', closed: false },
      dim: { open: '09:00', close: '19:30', closed: true  },
    },
    reseaux: {
      google:    { actif: true, valeur: GOOGLE_ID, _name: GOOGLE_ID, url: 'https://search.google.com/local/writereview?placeid=' + GOOGLE_ID },
      instagram: { actif: true, valeur: 'pharmacie.tilleuls.demo', _name: 'pharmacie.tilleuls.demo', url: 'https://instagram.com/pharmacie.tilleuls.demo' },
      facebook:  { actif: true, valeur: 'https://www.facebook.com/pharmacie.tilleuls.demo', _name: '', url: 'https://www.facebook.com/pharmacie.tilleuls.demo' },
      doctolib:  { actif: true, valeur: 'https://www.doctolib.fr/pharmacie/demo/pharmacie-des-tilleuls', _name: '', url: 'https://www.doctolib.fr/pharmacie/demo/pharmacie-des-tilleuls' },
    },
  };

  const PROMOS = [{
    pharmacie_slug: SLUG, position: 1, actif: true,
    nom: 'Crème mains réparatrice', marque: 'Tube de 75 ml', image_url: PRODUIT,
    prix_avant: 9.9, prix_apres: 6.9, badge: '-30 %', stock: 14, email_destinataire: 1,
  }];

  // Tableau de bord : rythme sur 30 jours (38 ordonnances, 24 clics avis, 51 clics réseaux)
  const RYTHME_30J = { ordonnances: 38, avis: 24, reseaux: 51 };

  // Commandes click & collect : 9 sur les 30 derniers jours (dont 2 à préparer), 6 plus anciennes
  function commandes(){
    const t = Date.now(), H = 36e5, J = 864e5;
    const iso = ms => new Date(ms).toISOString();
    const hh = d => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    // Créneau de retrait dans l'heure qui suit (plafonné en fin de journée)
    const debut = new Date(Math.min(t + H, new Date().setHours(22, 30, 0, 0)));
    debut.setMinutes(debut.getMinutes() < 30 ? 30 : 0);
    if (debut.getMinutes() === 0) debut.setHours(debut.getHours() + 1);
    const fin = new Date(Math.min(debut.getTime() + H, new Date().setHours(23, 30, 0, 0)));
    const creme = q => ({ nom: 'Crème mains réparatrice', prix: 6.9, qty: q });
    const def = [
      // [il y a (ms), prénom, nom, tél, articles, prête ?, minutes de préparation]
      [0.6 * H, 'Martine', 'L.', '06 39 98 10 21', [creme(2)], false],
      [2.4 * H, 'Karim',   'B.', '06 39 98 10 34', [creme(1)], false],
      [1.3 * J, 'Sophie',  'D.', '06 39 98 10 47', [creme(1)], true, 28],
      [3.2 * J, 'Paul',    'R.', '06 39 98 10 52', [creme(3)], true, 41],
      [6.1 * J, 'Nadia',   'K.', '06 39 98 10 68', [creme(1)], true, 22],
      [9.4 * J, 'Lucas',   'P.', '06 39 98 10 73', [creme(2)], true, 35],
      [14.2 * J,'Hélène',  'G.', '06 39 98 10 85', [creme(1)], true, 30],
      [19.7 * J,'Thomas',  'V.', '06 39 98 10 96', [creme(2)], true, 46],
      [26.3 * J,'Fatima',  'Z.', '06 39 98 11 02', [creme(1)], true, 25],
      [33 * J,  'Gérard',  'M.', '06 39 98 11 15', [creme(1)], true, 38],
      [37 * J,  'Inès',    'T.', '06 39 98 11 27', [creme(2)], true, 31],
      [42 * J,  'Bernard', 'C.', '06 39 98 11 39', [creme(1)], true, 27],
      [47 * J,  'Chloé',   'F.', '06 39 98 11 41', [creme(1)], true, 44],
      [51 * J,  'Ahmed',   'S.', '06 39 98 11 58', [creme(3)], true, 33],
      [56 * J,  'Odile',   'N.', '06 39 98 11 64', [creme(1)], true, 29],
    ];
    return def.map(function(c, i){
      const cree = t - c[0];
      const d = new Date(cree);
      const deb = c[5] ? new Date(cree + H) : debut;
      const fn  = c[5] ? new Date(cree + 2 * H) : fin;
      d.setMinutes(0);
      return {
        id: 'demo-' + (def.length - i), numero: 'C-' + (1049 - i), pharmacie_slug: SLUG,
        created_at: iso(cree), statut: c[5] ? 'prete' : 'nouvelle',
        prete_at: c[5] ? iso(cree + c[6] * 60e3) : null,
        client_prenom: c[1], client_nom: c[2], client_tel: c[3], client_email: '',
        heure_debut: hh(deb), heure_fin: hh(fn), articles: c[4], email_confirm_at: iso(cree + 60e3),
      };
    });
  }

  function statistiques(d){
    const de = Date.parse(d.depuis), a = Date.parse(d.jusqua);
    const jours = Math.max(1, Math.ceil((a - de) / 864e5));
    const n = cle => Math.round(RYTHME_30J[cle] * jours / 30);
    const r = {
      ok: true, ordonnances: n('ordonnances'), avis: n('avis'), reseaux: n('reseaux'),
      commandes: commandes().filter(c => { const t = Date.parse(c.created_at); return t >= de && t < a; }).length,
    };
    if (d.serie) r.serie = serieDemo(de, a, r);
    return r;
  }

  // Graphique du tableau de bord : une ligne par jour, mêmes totaux que les compteurs.
  // Moins d'activité le samedi, presque rien le dimanche (fermé), un peu de hasard fixe par jour.
  function serieDemo(de, a, totaux){
    const cle = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const jours = [];
    for (let d = new Date(de); d.getTime() < a; d.setDate(d.getDate() + 1)) {
      const k = cle(d);
      if (!jours.length || jours[jours.length - 1].j !== k) jours.push({ j: k, sem: d.getDay(), o: 0, a: 0, r: 0, c: 0 });
    }
    const alea = (s) => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; };
    const poidsSem = [0.12, 1.25, 1.05, 1.1, 1.0, 1.15, 0.7];
    const repartir = (champ, total) => {
      const p = jours.map(x => poidsSem[x.sem] * (0.55 + alea(x.j + champ)));
      const somme = p.reduce((s, v) => s + v, 0) || 1;
      const brut = p.map(v => v / somme * total);
      const ent = brut.map(Math.floor);
      let reste = total - ent.reduce((s, v) => s + v, 0);
      brut.map((v, i) => [v - ent[i], i]).sort((x, y) => y[0] - x[0]).slice(0, reste).forEach(([, i]) => ent[i]++);
      jours.forEach((x, i) => { x[champ] = ent[i]; });
    };
    repartir('o', totaux.ordonnances); repartir('a', totaux.avis); repartir('r', totaux.reseaux);
    commandes().forEach(c => {
      const t = Date.parse(c.created_at);
      if (t < de || t >= a) return;
      const x = jours.find(y => y.j === cle(new Date(t)));
      if (x) x.c++;
    });
    return jours.map(({ j, o, a, r, c }) => ({ j, o, a, r, c }));
  }

  // ═════════════════════════════════════════════
  //  INTERCEPTION RÉSEAU
  // ═════════════════════════════════════════════
  const fetchReel = window.fetch.bind(window);
  const SUPABASE = /\.supabase\.co$/;

  function json(corps, statut, entetes){
    return new Response(corps == null ? null : JSON.stringify(corps), {
      status: statut || 200,
      headers: Object.assign({ 'Content-Type': 'application/json' }, entetes || {}),
    });
  }

  function lire(table, url, entetes, methode){
    const unSeul = /vnd\.pgrst\.object/.test(entetes.get('Accept') || '');
    let lignes = [];
    if (table === 'pharmacies'){
      const slug = (url.searchParams.get('slug') || '').replace(/^eq\./, '');
      lignes = (!slug || slug === SLUG) ? [PHARMACIE] : [];
    } else if (table === 'promos'){
      lignes = PROMOS;
    } else if (table === 'commandes'){
      lignes = commandes();
    }
    if (methode === 'HEAD') return json(null, 200, { 'Content-Range': '0-' + Math.max(0, lignes.length - 1) + '/' + lignes.length });
    if (unSeul) return lignes.length ? json(lignes[0]) : json({ code: 'PGRST116', message: 'Aucune ligne' }, 406);
    return json(lignes);
  }

  async function router(url, methode, entetes, corps){
    if (SUPABASE.test(url.hostname)){
      if (url.pathname.indexOf('/auth/') === 0) return null;          // session : comportement normal
      if (url.pathname.indexOf('/rest/v1/') === 0){
        const table = url.pathname.slice(9).split('/')[0];
        if (methode === 'GET' || methode === 'HEAD') return lire(table, url, entetes, methode);
        signaler();
        return json([], 201);
      }
      signaler();
      return json({ Key: 'demo', Id: 'demo', path: 'demo' });          // Storage, fonctions…
    }
    if (url.origin === location.origin && /^\/(api|\.netlify\/functions)\//.test(url.pathname)){
      let d = {};
      try { d = JSON.parse(typeof corps === 'string' ? corps : '{}'); } catch(_) {}
      if (d.action === 'stats') return json(statistiques(d));
      if (d.action !== 'clic') signaler(d.action === 'ordonnance' || d.action === 'commande' ? 'envoi' : 'enregistrement');
      return json({ ok: true, demo: true });
    }
    return null;
  }

  window.fetch = async function(entree, init){
    const req = (typeof Request !== 'undefined' && entree instanceof Request) ? entree : null;
    let url;
    try { url = new URL(req ? req.url : String(entree), location.href); } catch(_) { return fetchReel(entree, init); }
    const methode = String((init && init.method) || (req && req.method) || 'GET').toUpperCase();
    const entetes = new Headers((init && init.headers) || (req && req.headers) || {});
    const rep = await router(url, methode, entetes, init && init.body);
    return rep || fetchReel(entree, init);
  };

  if (navigator.sendBeacon){
    const beaconReel = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function(url, donnees){
      try {
        const u = new URL(url, location.href);
        if (u.origin === location.origin && /^\/(api|\.netlify\/functions)\//.test(u.pathname)) return true;
      } catch(_) {}
      return beaconReel(url, donnees);
    };
  }

  // Le back office garde une copie locale de la pharmacie : la démo repart
  // toujours de zéro, sans laisser de trace dans le navigateur.
  try {
    ['swiftlink_cfg_' + SLUG, 'swiftlink_img_' + SLUG].forEach(k => localStorage.removeItem(k));
  } catch(_) {}

  // ═════════════════════════════════════════════
  //  INTERFACE : pastille « Démo » et messages
  // ═════════════════════════════════════════════
  const STYLES = `
.dm-pastille{position:fixed;z-index:2147483001;top:10px;left:var(--dm-centre,50%);transform:translateX(-50%);display:flex;align-items:center;gap:10px;
  background:#000046;color:#fff;border-radius:999px;padding:6px 6px 6px 14px;font:700 13.5px/1.2 'Montserrat',system-ui,sans-serif;
  box-shadow:0 10px 26px -10px rgba(0,0,70,.6);white-space:nowrap}
.dm-pastille.dm-compact{padding:7px 14px;gap:8px}
.dm-pt{width:8px;height:8px;border-radius:50%;background:#1cb5e0;flex-shrink:0;box-shadow:0 0 0 3px rgba(28,181,224,.25)}
.dm-txt{font-weight:600;color:#c9cce6}
.dm-pastille button{font:inherit;font-weight:700;border:none;border-radius:999px;padding:8px 14px;cursor:pointer;line-height:1.2}
.dm-b1{background:rgba(255,255,255,.14);color:#fff}
.dm-b1:hover{background:rgba(255,255,255,.24)}
.dm-b2{background:#fff;color:#0012ff}
.dm-b2:hover{background:#e8ebff}
.dm-compact .dm-txt,.dm-compact button,.dm-court{display:none}
/* Back office : la pastille se centre sur la zone de travail (hors barre
   latérale) ; en exploration libre, elle descend en bas de l'écran. */
.dm-bo .dm-pastille.dm-compact{top:12px}
.dm-bo .dm-pastille:not(.dm-compact){top:auto;bottom:18px}
.dm-libre .dm-pastille{display:none}
.dm-toast{position:fixed;left:50%;bottom:24px;transform:translate(-50%,16px);opacity:0;z-index:2147483002;background:#000046;color:#fff;
  border-radius:14px;padding:12px 18px;font:600 15px/1.45 'Montserrat',system-ui,sans-serif;box-shadow:0 14px 34px -12px rgba(0,0,70,.6);
  transition:opacity .25s,transform .25s;max-width:min(460px,calc(100vw - 32px));text-align:center;pointer-events:none}
.dm-toast.dm-on{opacity:1;transform:translate(-50%,0)}
.dm-bo .dm-toast{left:var(--dm-centre,50%);bottom:84px}
@media (max-width:900px){.dm-bo .dm-toast{bottom:96px}}
@media (max-width:640px){
  .dm-pastille,.dm-bo .dm-pastille.dm-compact{left:auto;right:10px;transform:none;top:8px}
  .dm-pastille:not(.dm-compact),.dm-bo .dm-pastille:not(.dm-compact){left:8px;right:8px;top:6px;bottom:auto;transform:none;justify-content:center;padding:6px;flex-wrap:wrap;white-space:normal}
  .dm-long{display:none}.dm-court{display:inline}
  .dm-pastille:not(.dm-compact) .dm-txt{display:none}
}
/* Téléphone d'aperçu (back office) */
.dm-tel-fond{position:fixed;inset:0;background:rgba(8,12,40,.58);z-index:9400}
.dm-tel{position:fixed;z-index:9500;right:max(28px,5vw);top:50%;transform:translateY(-50%);display:flex;flex-direction:column;align-items:center;gap:14px}
.dm-tel[hidden],.dm-tel-fond[hidden]{display:none}
.dm-tel-coque{background:#000046;border-radius:46px;padding:10px;box-shadow:0 34px 70px -24px rgba(0,0,70,.7),inset 0 0 0 1px rgba(255,255,255,.12)}
.dm-tel-ecran{position:relative;overflow:hidden;border-radius:36px;background:#e6e6e6;height:min(680px,calc(100vh - 56px));aspect-ratio:360/740}
.dm-libre .dm-tel-ecran{height:min(680px,calc(100vh - 128px))}
.dm-tel-ecran iframe{position:absolute;left:0;top:0;border:0;display:block;transform-origin:0 0;background:#e6e6e6}
.dm-tel-fermer{display:none;font:700 15px 'Montserrat',system-ui,sans-serif;background:#fff;color:#000046;border:none;border-radius:999px;padding:12px 22px;cursor:pointer;box-shadow:0 8px 20px -8px rgba(0,0,70,.5)}
.dm-libre .dm-tel-fermer{display:block}
@media (max-width:640px){
  .dm-tel{left:50%;right:auto;top:calc(12px + env(safe-area-inset-top,0px));transform:translateX(-50%)}
  .dm-tel-coque{border-radius:38px;padding:8px}
  .dm-tel-ecran{border-radius:30px;height:min(640px,calc(100vh - var(--sg-bulle-h,0px) - 40px));max-width:calc(100vw - 40px)}
  @supports (height:100dvh){.dm-tel-ecran{height:min(640px,calc(100dvh - var(--sg-bulle-h,0px) - 40px))}}
  .dm-libre .dm-tel-ecran{height:min(640px,calc(100vh - 110px))}
}`;

  let elToast = null, tToast = 0;
  function toast(message){
    if (!document.body) return;
    if (!elToast){
      elToast = document.createElement('div');
      elToast.className = 'dm-toast';
      elToast.setAttribute('role', 'status');
      document.body.appendChild(elToast);
    }
    elToast.textContent = message;
    requestAnimationFrame(() => elToast.classList.add('dm-on'));
    clearTimeout(tToast);
    tToast = setTimeout(() => elToast.classList.remove('dm-on'), 3200);
  }
  function signaler(type){
    toast(type === 'envoi' ? 'Démo : rien n’est envoyé.' : 'Démo : rien n’est enregistré.');
  }

  function injecterCss(){
    const s = document.createElement('style');
    s.textContent = STYLES;
    document.head.appendChild(s);
  }

  let elPastille = null;
  function pastille(mode){
    if (!elPastille){
      elPastille = document.createElement('div');
      elPastille.className = 'dm-pastille';
      elPastille.innerHTML = '<span class="dm-pt"></span><span>Démo</span><span class="dm-txt">rien n’est enregistré</span>' +
        (BACK_OFFICE
          ? '<button type="button" class="dm-b1" data-dm="revoir"><span class="dm-long">Revoir la visite</span><span class="dm-court">Revoir</span></button>' +
            '<button type="button" class="dm-b2" data-dm="devis"><span class="dm-long">Demander un devis</span><span class="dm-court">Devis</span></button>'
          : '');
      elPastille.addEventListener('click', function(e){
        const b = e.target.closest('[data-dm]');
        if (!b) return;
        if (b.dataset.dm === 'revoir') lancerVisite(false);
        if (b.dataset.dm === 'devis') demanderDevis();
      });
      document.body.appendChild(elPastille);
    }
    elPastille.classList.toggle('dm-compact', mode !== 'libre');
  }

  // Liens vers l'extérieur : rien ne s'ouvre, un message explique le bouton
  function messageLien(u){
    const h = u.hostname;
    if (u.protocol === 'tel:') return 'Démo : ce bouton appelle la pharmacie.';
    if (u.protocol === 'mailto:') return 'Démo : ce bouton écrit à la pharmacie.';
    if (/google\./.test(h) && /writereview|placeid/i.test(u.href)) return 'Démo : ce bouton ouvre la fenêtre de notation Google de la pharmacie.';
    if (/google\.|maps\./.test(h)) return 'Démo : ce bouton ouvre l’itinéraire vers la pharmacie.';
    if (/instagram/.test(h)) return 'Démo : ce bouton ouvre le compte Instagram de la pharmacie.';
    if (/facebook/.test(h)) return 'Démo : ce bouton ouvre la page Facebook de la pharmacie.';
    if (/tiktok/.test(h)) return 'Démo : ce bouton ouvre le compte TikTok de la pharmacie.';
    if (/doctolib/.test(h)) return 'Démo : ce bouton ouvre la prise de rendez-vous Doctolib.';
    return 'Démo : ce lien s’ouvrirait dans un nouvel onglet.';
  }
  function arreter(e){ e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); }

  // ═════════════════════════════════════════════
  //  PAGE PATIENT ET PROMOTIONS (page.html, promos.html)
  // ═════════════════════════════════════════════
  function installerPage(){
    document.addEventListener('click', function(e){
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a) return;
      const brut = a.getAttribute('href') || '';
      if (!brut || brut[0] === '#' || /^javascript:/i.test(brut)) return;
      let u;
      try { u = new URL(a.href, location.href); } catch(_) { return; }
      if (u.origin === location.origin){
        // Pages internes (promotions, bilan) : on reste dans la démo
        if (u.searchParams.get('demo') !== '1'){
          arreter(e);
          u.searchParams.set('demo', '1');
          if (params.has('apercu')) u.searchParams.set('apercu', '1');
          location.href = u.href;
        }
        return;
      }
      arreter(e);
      toast(messageLien(u));
    }, true);
    if (!EMBARQUE) pastille('compact');
  }

  // ═════════════════════════════════════════════
  //  BACK OFFICE
  // ═════════════════════════════════════════════
  let elTel = null, elFond = null, telLibre = false;

  function construireTelephone(){
    elFond = document.createElement('div');
    elFond.className = 'dm-tel-fond';
    elFond.hidden = true;
    elTel = document.createElement('div');
    elTel.className = 'dm-tel';
    elTel.id = 'dm-tel';
    elTel.hidden = true;
    elTel.innerHTML = '<div class="dm-tel-coque"><div class="dm-tel-ecran"><iframe title="Ce que voit le patient (démo)"></iframe></div></div>' +
      '<button type="button" class="dm-tel-fermer">Fermer l’aperçu</button>';
    elFond.addEventListener('click', fermerTelephone);
    elTel.querySelector('.dm-tel-fermer').addEventListener('click', fermerTelephone);
    document.body.appendChild(elFond);
    document.body.appendChild(elTel);
    // L'écran du téléphone affiche une page large de 360 px, mise à l'échelle
    const ecran = elTel.querySelector('.dm-tel-ecran');
    const cadre = ecran.querySelector('iframe');
    const ajuster = () => {
      const w = ecran.clientWidth, h = ecran.clientHeight;
      if (!w || !h) return;
      const k = w / 360;
      cadre.style.width = '360px';
      cadre.style.height = Math.round(h / k) + 'px';
      cadre.style.transform = 'scale(' + k + ')';
    };
    if (window.ResizeObserver) new ResizeObserver(ajuster).observe(ecran);
    window.addEventListener('resize', ajuster);
    elTel._ajuster = ajuster;
  }

  // contenu : { src } ou { srcdoc } ; libre : ouvert hors visite (fond + bouton Fermer)
  function ouvrirTelephone(contenu, libre){
    if (!elTel) construireTelephone();
    telLibre = !!libre;
    document.body.classList.toggle('dm-libre', telLibre);
    elFond.hidden = !telLibre;
    elTel.hidden = false;
    elTel._ajuster();
    const cadre = elTel.querySelector('iframe');
    return new Promise(function(resolve){
      let fait = false;
      const fin = () => { if (!fait){ fait = true; setTimeout(resolve, 250); } };
      cadre.onload = fin;
      setTimeout(fin, 1800);
      if (contenu.srcdoc != null){ cadre.removeAttribute('src'); cadre.srcdoc = contenu.srcdoc; }
      else { cadre.removeAttribute('srcdoc'); cadre.src = contenu.src; }
    });
  }
  function fermerTelephone(){
    if (!elTel) return;
    elTel.hidden = true;
    elFond.hidden = true;
    document.body.classList.remove('dm-libre');
    const cadre = elTel.querySelector('iframe');
    cadre.removeAttribute('srcdoc');
    cadre.src = 'about:blank';
  }
  const urlPage = () => '/' + SLUG + '?demo=1&apercu=1';

  // ── Maquette SwiftyPlus : ce que voit le patient qui note sa visite ──
  function pageSwiftyPlus(){
    return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700;800&display=swap" rel="stylesheet">
<style>
:root{--bg:#f9fafb;--ink:#111827;--muted:#6b7280;--line:#e5e7eb;--or:#f5b301}
*{box-sizing:border-box;margin:0;padding:0}
html{scrollbar-width:none}html::-webkit-scrollbar{display:none}
body{font-family:'Montserrat',system-ui,sans-serif;background:var(--bg);color:var(--ink);min-height:100vh;display:flex;flex-direction:column;align-items:center;padding:34px 20px 18px;text-align:center;-webkit-font-smoothing:antialiased}
.logo{width:82px;height:82px;border-radius:50%;box-shadow:0 0 0 4px #fff,0 8px 20px -8px rgba(0,0,0,.3)}
.nom{font-weight:700;font-size:14.5px;margin-top:12px;color:var(--muted)}
h1{font-size:23px;line-height:1.25;font-weight:800;margin-top:20px;letter-spacing:-.01em}
.sous{font-size:14.5px;color:var(--muted);margin-top:8px}
.etoiles{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;width:100%;max-width:300px;margin:22px auto 0}
.etoile{background:none;border:none;cursor:pointer;padding:3px;display:grid;place-items:center}
.etoile svg{width:100%;max-width:50px;aspect-ratio:1;fill:#dcdce6;transition:fill .15s,transform .15s}
.etoile.on svg{fill:var(--or)}
.etoile:active svg{transform:scale(.9)}
.libelle{min-height:22px;font-weight:600;font-size:15px;margin-top:8px}
.carte{background:#fff;border:1px solid var(--line);border-radius:20px;padding:20px 18px;margin-top:18px;width:100%;text-align:left}
.carte h2{font-size:18.5px;font-weight:800;line-height:1.3}
.carte p{font-size:14.5px;line-height:1.5;color:#374151;margin-top:8px}
.btn{display:block;width:100%;margin-top:16px;border:none;border-radius:14px;padding:14px 16px;font:700 15.5px 'Montserrat',system-ui,sans-serif;cursor:pointer;color:#fff;background:#111827}
.btn.bleu{background:#0012ff}
.note{font-size:12.5px;color:var(--muted);margin-top:10px;text-align:center}
label{display:block;font-size:13.5px;font-weight:700;margin-top:14px}
textarea,input{width:100%;font:inherit;font-size:15px;border:1.5px solid var(--line);border-radius:12px;padding:11px 12px;margin-top:6px;background:#fff;color:var(--ink)}
textarea{min-height:88px;resize:none}
.publier{display:block;width:100%;margin-top:12px;background:none;border:none;font:600 13px 'Montserrat',system-ui,sans-serif;color:var(--muted);text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.retour{margin-top:16px;background:none;border:none;font:600 13.5px 'Montserrat',system-ui,sans-serif;color:#0012ff;cursor:pointer}
.demo{display:inline-block;margin-top:12px;font-size:12px;font-weight:700;color:#000046;background:#e8f7fc;border-radius:999px;padding:5px 11px}
.pied{margin-top:auto;padding-top:24px;font-size:12px;color:#9ca3af}
</style></head><body>
<img class="logo" src="${LOGO}" alt="">
<div class="nom">${PHARMACIE.nom}</div>
<main id="vue" style="width:100%"></main>
<div class="pied">Propulsé par Swiftup</div>
<script>
(function(){
  var LIB = ['', 'Très décevant', 'Décevant', 'Correct', 'Très bien', 'Excellent'];
  var ETOILE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.5.8-4.8 4.5 1.2 6.5L12 17.3l-5.8 3.1 1.2-6.5L2.6 9.4l6.5-.8z"/></svg>';
  var note = 0, vue = document.getElementById('vue');
  function dire(m){ try { parent.SWIFTY_DEMO.toast(m); } catch(e) {} }
  function etoiles(){
    var h = '<div class="etoiles" role="group" aria-label="Note de 1 à 5 étoiles">';
    for (var i = 1; i <= 5; i++) h += '<button type="button" class="etoile' + (i <= note ? ' on' : '') + '" data-n="' + i + '" aria-label="' + i + ' étoile' + (i > 1 ? 's' : '') + ' : ' + LIB[i] + '">' + ETOILE + '</button>';
    return h + '</div><div class="libelle" id="lib">' + (note ? LIB[note] : '') + '</div>';
  }
  function rendre(etat){
    if (etat === 'note'){
      vue.innerHTML = '<h1>Comment s’est passée votre visite ?</h1><p class="sous">Touchez une étoile. Cela prend 10 secondes.</p>' + etoiles();
    } else if (etat === 'haut'){
      vue.innerHTML = etoiles() + '<div class="carte"><h2>Merci, ça nous fait très plaisir !</h2>'
        + '<p>Pourriez-vous le dire aussi sur Google ? Votre avis aide d’autres patients à nous trouver. Ça prend 30 secondes.</p>'
        + '<button type="button" class="btn" data-a="google">Laisser mon avis sur Google</button>'
        + '<p class="note">Vous serez redirigé vers la fiche Google de la pharmacie.</p></div>'
        + '<button type="button" class="retour" data-a="changer">Changer ma note</button>';
    } else if (etat === 'bas'){
      vue.innerHTML = etoiles() + '<div class="carte"><h2>Désolé que ce n’ait pas été parfait</h2>'
        + '<p>Dites-nous ce qui n’a pas été : votre message arrive directement à la pharmacie.</p>'
        + '<label for="m">Votre message</label><textarea id="m" placeholder="Racontez-nous en quelques mots…"></textarea>'
        + '<label for="c">E-mail ou téléphone <span style="font-weight:500;color:#6b7280">(facultatif)</span></label><input id="c" placeholder="vous@exemple.fr">'
        + '<button type="button" class="btn bleu" data-a="envoyer">Envoyer à la pharmacie</button>'
        + '<p class="note">Votre message reste privé : il n’est jamais publié.</p>'
        + '<button type="button" class="publier" data-a="google">Publier sur Google</button></div>'
        + '<button type="button" class="retour" data-a="changer">Changer ma note</button>';
    } else {
      vue.innerHTML = '<div class="carte" style="margin-top:28px;text-align:center"><h2>Message bien reçu</h2>'
        + '<p>Merci pour votre franchise. La pharmacie a reçu votre message et peut vous recontacter.</p>'
        + '<span class="demo">Démo : rien n’est envoyé</span></div>'
        + '<button type="button" class="retour" data-a="changer">Recommencer</button>';
    }
  }
  vue.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.n){ note = +b.dataset.n; rendre(note >= 4 ? 'haut' : 'bas'); return; }
    var a = b.dataset.a;
    if (a === 'changer'){ note = 0; rendre('note'); }
    else if (a === 'google') dire('Démo : ce bouton ouvre la fenêtre de notation Google de la pharmacie.');
    else if (a === 'envoyer') rendre('envoye');
  });
  vue.addEventListener('mouseover', function(e){
    var b = e.target.closest('.etoile'); var l = document.getElementById('lib');
    if (b && l) l.textContent = LIB[+b.dataset.n];
  });
  vue.addEventListener('mouseout', function(){ var l = document.getElementById('lib'); if (l) l.textContent = note ? LIB[note] : ''; });
  rendre('note');
})();
<\/script></body></html>`;
  }

  // ── Visite guidée de la démo ──
  function demanderDevis(){
    if (EMBARQUE){
      try { window.parent.postMessage({ source: 'swiftypharm-demo', action: 'devis' }, location.origin); return; } catch(_) {}
    }
    window.top.location.href = '/pro#contact';
  }
  function modeLibre(){
    fermerTelephone();
    pastille('libre');
  }
  function lancerVisite(initiale){
    if (!window.SwiftyGuide || !window.SWIFTY_ETAPES) return;
    fermerTelephone();
    pastille('visite');
    const etapes = window.SWIFTY_ETAPES.demo({
      devis: demanderDevis,
      explorer: modeLibre,
      telephone: {
        swiftyplus: () => ouvrirTelephone({ srcdoc: pageSwiftyPlus() }),
        page: () => ouvrirTelephone({ src: urlPage() }),
        fermer: fermerTelephone,
      },
    });
    window.SwiftyGuide.lancer({
      etapes,
      // Dans /pro, la démo se charge avant d'être vue : pas de focus automatique
      sansFocusInitial: !!initiale && EMBARQUE,
      margeHaute: window.SWIFTY_ETAPES.margeHaute,
      surFin: () => modeLibre(),
    });
  }

  // Appelé par le back office une fois la pharmacie chargée
  function demarrer(){
    try { window.choisirPeriode('30'); } catch(_) {}    // tableau de bord sur 30 jours
    if (params.get('tour')) lancerVisite(true);
    else modeLibre();
  }

  function installerBackOffice(){
    document.documentElement.classList.add('dm-bo');
    document.body.classList.add('dm-bo');
    pastille('visite');
    // Centre de la zone de travail, à droite de la barre latérale
    const centrer = () => {
      const sb = document.getElementById('sb');
      const g = sb && getComputedStyle(sb).display !== 'none' ? sb.getBoundingClientRect().width : 0;
      document.documentElement.style.setProperty('--dm-centre', Math.round(g + (window.innerWidth - g) / 2) + 'px');
    };
    centrer();
    window.addEventListener('resize', centrer);

    // « Sauvegardé » deviendrait trompeur : la démo le dit franchement
    window.flashSaved = function(){ signaler(); };
    // Le chat ne transmet rien au SAV
    window.savEnvoyerAuSAV = function(){
      try {
        window.savAjouter('Démo : aucun message n’est envoyé. Dans votre back office, un conseiller vous répond par email.', 'bot');
        window.savModeConseiller = false;
      } catch(_) {}
    };

    document.addEventListener('click', function(e){
      const t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('#btn-do-logout, [onclick*="doLogout"]')){
        arreter(e); toast('Démo : la déconnexion est désactivée.'); return;
      }
      if (t.closest('input[type=file], #logo-preview-box, #banniere-preview-box, [onclick*="editerImage"], [onclick*="clearLogo"], [onclick*="clearBanniere"]')){
        arreter(e); toast('Démo : les images ne se modifient pas dans la démo.'); return;
      }
      if (t.closest('[onclick*="ouvrirSuppressionCompte"], #rgpd-btn-confirm')){
        arreter(e); toast('Démo : la suppression de compte est désactivée.'); return;
      }
      if (t.closest('#btn-ord-test')){
        arreter(e);
        const zone = document.getElementById('ord-test-res');
        if (zone){
          zone.className = 'ord-res ok';
          zone.innerHTML = '<strong>Démo : aucun email n’est envoyé.</strong>Dans votre back office, ce bouton vous envoie une vraie ordonnance test, pour vérifier que tout arrive bien.';
        }
        return;
      }
      if (t.closest('#btn-view-page, #sb-url')){ arreter(e); ouvrirTelephone({ src: urlPage() }, true); return; }
      if (t.closest('#btn-view-promos')){ arreter(e); ouvrirTelephone({ src: '/promos.html?slug=' + SLUG + '&demo=1&apercu=1' }, true); return; }
    }, true);
    document.addEventListener('keydown', function(e){
      if (e.key === 'Escape' && telLibre) fermerTelephone();
    });
  }

  window.SWIFTY_DEMO = { slug: SLUG, toast, demarrer, lancerVisite, modeLibre, ouvrirTelephone, fermerTelephone };

  function auChargement(){
    injecterCss();
    if (BACK_OFFICE) installerBackOffice();
    else installerPage();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auChargement);
  else auChargement();
})();
