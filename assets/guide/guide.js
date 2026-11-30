/* ═══════════════════════════════════════════════════════════════════
   SwiftyGuide — visite guidée SwiftyPharm
   Utilisé par le back office (prise en main) et par la démo de /pro.
   Sans dépendance. Les textes et les étapes sont dans etapes.js.

   SwiftyGuide.lancer({
     etapes: [ { cible, avant, apres, titre, texte, petit, boutons,
                 interactif, suivant, sansPasser } … ],
     surFin: function(raison, index){ … }   // 'fini' | 'passe' | 'arret'
   });

   · cible      sélecteur CSS, liste de sélecteurs (le premier visible
                l'emporte) ou fonction qui rend un élément. Sans cible
                visible, la bulle se centre.
   · avant      fonction (éventuellement async) lancée avant l'étape :
                changer d'onglet, ouvrir un panneau…
   · apres      fonction lancée en quittant l'étape.
   · interactif l'élément mis en avant reste cliquable.
   · boutons    remplace les boutons du pied :
                [{ libelle, style:'plein'|'contour'|'lien', action(guide) }]
   ═══════════════════════════════════════════════════════════════════ */
(function(){
  'use strict';
  if (window.SwiftyGuide) return;

  // Chevron SwiftyPharm (le logo du favicon), redessiné en vectoriel
  const LOGO = '<svg viewBox="0 0 100 100" aria-hidden="true"><path fill="#1652ff" d="M40.6 17.5c1.5-2.9 3.6-4.3 6.4-4.3h6c2.8 0 4.9 1.4 6.4 4.3l30.3 63.1c1.4 3-.4 6.2-3.7 6.2H70.8c-2.1 0-3.6-1-4.5-2.9L52.6 57.3c-.9-1.9-2.4-1.9-3.3 0L35.6 83.9c-.9 1.9-2.4 2.9-4.5 2.9H14.1c-3.3 0-5.1-3.2-3.7-6.2z"/></svg>';

  const STYLES = `
.sg{position:fixed;inset:0;z-index:2147483000;pointer-events:none;font-family:'Montserrat',system-ui,-apple-system,'Segoe UI',sans-serif;-webkit-font-smoothing:antialiased}
.sg *{box-sizing:border-box}
.sg-bouclier{position:fixed;inset:0;background:transparent;cursor:default;pointer-events:auto}
.sg-trou{position:fixed;left:50%;top:50%;width:0;height:0;border-radius:16px;pointer-events:none;
  box-shadow:0 0 0 3px #0012ff,0 0 0 9999px rgba(8,12,40,.58)}
.sg-trou.sg-sans-cible{box-shadow:0 0 0 0 rgba(0,18,255,0),0 0 0 9999px rgba(8,12,40,.58)}
.sg-bulle{pointer-events:auto;position:fixed;left:0;top:0;width:min(420px,calc(100vw - 32px));background:#fff;color:#1d2340;
  border-radius:20px;padding:44px 24px 18px;box-shadow:0 28px 70px -16px rgba(0,0,70,.55),0 2px 8px rgba(0,0,70,.12);
  font-size:17px;line-height:1.55;outline:none}
.sg-avatar{position:absolute;left:50%;top:-34px;width:68px;height:68px;margin-left:-34px;border-radius:50%;background:#fff;
  display:grid;place-items:center;box-shadow:0 0 0 4px #fff,0 0 0 6px #e4e8f0,0 10px 22px -8px rgba(0,0,70,.45)}
.sg-avatar svg{width:38px;height:38px;margin-top:-2px}
.sg-fermer{position:absolute;top:10px;right:10px;width:36px;height:36px;border:none;border-radius:50%;background:transparent;
  color:#8b95a8;font-size:24px;line-height:1;cursor:pointer;display:grid;place-items:center}
.sg-fermer:hover{background:#f1f3f9;color:#000046}
.sg-contenu{transition:opacity .2s ease,transform .2s ease}
.sg-sortie .sg-contenu{opacity:0;transform:translateY(4px)}
.sg-titre{margin:0 0 6px;font-size:18px;font-weight:800;line-height:1.3;color:#000046;letter-spacing:-.01em}
.sg-texte{margin:0}
.sg-texte p{margin:0}
.sg-texte p+p{margin-top:8px}
.sg-texte b,.sg-texte strong{color:#000046}
.sg-petit{margin:10px 0 0;font-size:14.5px;line-height:1.5;color:#55617a}
.sg-pied{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:20px;flex-wrap:wrap}
.sg-compteur{font-size:15px;color:#8b95a8;font-variant-numeric:tabular-nums}
.sg-actions{display:flex;align-items:center;gap:6px;margin-left:auto;flex-wrap:wrap;justify-content:flex-end}
.sg-btn{font:inherit;font-size:16px;font-weight:700;border-radius:12px;padding:11px 20px;cursor:pointer;border:2px solid transparent;line-height:1.2;transition:background .15s,color .15s,border-color .15s}
.sg-btn--plein{background:#0012ff;color:#fff}
.sg-btn--plein:hover{background:#000ec4}
.sg-btn--contour{background:#fff;color:#0012ff;border-color:#0012ff}
.sg-btn--contour:hover{background:#eef0ff}
.sg-btn--lien{background:transparent;color:#0012ff;padding:11px 12px;font-weight:600}
.sg-btn--lien:hover{text-decoration:underline;text-underline-offset:3px}
.sg-btn:focus-visible,.sg-fermer:focus-visible{outline:3px solid #1cb5e0;outline-offset:2px}
.sg-anime .sg-trou{transition:left .42s cubic-bezier(.3,.7,.2,1),top .42s cubic-bezier(.3,.7,.2,1),width .42s cubic-bezier(.3,.7,.2,1),height .42s cubic-bezier(.3,.7,.2,1),box-shadow .3s}
.sg-bulle{transition:opacity .25s}
.sg-anime .sg-bulle{transition:transform .42s cubic-bezier(.3,.7,.2,1),opacity .25s}
.sg-entree .sg-bulle{opacity:0}
/* Téléphone : carte fixée en bas de l'écran */
.sg-mobile .sg-bulle{left:10px!important;right:10px;width:auto;top:auto!important;bottom:calc(10px + env(safe-area-inset-bottom,0px));
  transform:none!important;padding:40px 18px 14px;font-size:16.5px;border-radius:20px}
.sg-mobile.sg-mobile-haut .sg-bulle{top:calc(40px + env(safe-area-inset-top,0px))!important;bottom:auto}
.sg-mobile .sg-avatar{width:60px;height:60px;margin-left:-30px;top:-30px}
.sg-mobile .sg-avatar svg{width:33px;height:33px}
.sg-mobile .sg-pied{margin-top:14px}
.sg-mobile .sg-btn{padding:11px 16px}
@media (prefers-reduced-motion:reduce){
  .sg-anime .sg-trou,.sg-anime .sg-bulle,.sg-contenu,.sg-bulle{transition:none!important}
}`;

  const MARGE = 16;          // distance minimale au bord de l'écran
  const ECART = 18;          // distance entre la cible et la bulle
  const reduit = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const estMobile = () => window.matchMedia('(max-width: 640px), (max-height: 480px)').matches;
  const attendre = ms => new Promise(r => setTimeout(r, ms));
  const image = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

  let etat = null;   // visite en cours
  let jeton = 0;     // invalide une étape dépassée pendant son chargement

  function injecterCss(){
    if (document.getElementById('sg-css')) return;
    const s = document.createElement('style');
    s.id = 'sg-css';
    s.textContent = STYLES;
    document.head.appendChild(s);
  }

  function construire(){
    const racine = document.createElement('div');
    racine.className = 'sg sg-entree';
    racine.innerHTML =
      '<div class="sg-bouclier"></div>' +
      '<div class="sg-trou sg-sans-cible"></div>' +
      '<div class="sg-bulle" role="dialog" aria-modal="true" aria-labelledby="sg-titre" aria-describedby="sg-texte" tabindex="-1">' +
        '<div class="sg-avatar">' + LOGO + '</div>' +
        '<button type="button" class="sg-fermer" aria-label="Fermer la visite">&times;</button>' +
        '<div class="sg-contenu" aria-live="polite">' +
          '<p class="sg-titre" id="sg-titre"></p>' +
          '<div class="sg-texte" id="sg-texte"></div>' +
          '<p class="sg-petit"></p>' +
        '</div>' +
        '<div class="sg-pied"><span class="sg-compteur"></span><div class="sg-actions"></div></div>' +
      '</div>';
    document.body.appendChild(racine);
    return {
      racine,
      bouclier: racine.querySelector('.sg-bouclier'),
      trou:     racine.querySelector('.sg-trou'),
      bulle:    racine.querySelector('.sg-bulle'),
      titre:    racine.querySelector('.sg-titre'),
      texte:    racine.querySelector('.sg-texte'),
      petit:    racine.querySelector('.sg-petit'),
      compteur: racine.querySelector('.sg-compteur'),
      actions:  racine.querySelector('.sg-actions'),
      fermer:   racine.querySelector('.sg-fermer'),
    };
  }

  // ── Trouver la cible d'une étape ──
  function visible(el){
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const st = getComputedStyle(el);
    return st.visibility !== 'hidden' && st.display !== 'none' && st.opacity !== '0';
  }
  function resoudre(cible){
    if (!cible) return null;
    if (typeof cible === 'function'){ try { const el = cible(); return visible(el) ? el : null; } catch(_) { return null; } }
    const liste = Array.isArray(cible) ? cible : [cible];
    for (const sel of liste){
      let el = null;
      try { el = typeof sel === 'string' ? document.querySelector(sel) : (typeof sel === 'function' ? sel() : sel); } catch(_) {}
      if (visible(el)) return el;
    }
    return null;
  }

  // ── Placement ──
  // Hauteur d'un en-tête collant de la page hôte (option margeHaute)
  function entete(){
    try { return (etat && etat.margeHaute) ? Math.max(0, etat.margeHaute() || 0) : 0; } catch(_) { return 0; }
  }
  function zoneLibre(){
    // Sur téléphone, la carte occupe le bas : la cible doit tenir au-dessus.
    const h = window.innerHeight;
    const haut = MARGE + entete();
    if (etat && etat.mobile){
      const hb = etat.el.bulle.offsetHeight || 220;
      return { haut, bas: h - hb - 24 };
    }
    return { haut, bas: h - MARGE };
  }

  function rectCible(){
    const e = etat.etapes[etat.i];
    const el = etat.cible;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const m = e.marge != null ? e.marge : 8;
    // Découpe limitée à l'écran (une cible plus haute que l'écran reste lisible)
    const vw = window.innerWidth, vh = window.innerHeight;
    const x1 = Math.max(r.left - m, 4), y1 = Math.max(r.top - m, 4 + entete());
    const x2 = Math.min(r.right + m, vw - 4), y2 = Math.min(r.bottom + m, vh - 4);
    return { x: x1, y: y1, w: Math.max(0, x2 - x1), h: Math.max(0, y2 - y1), brut: r };
  }

  // Fait défiler la page pour que la cible soit dans la zone libre
  function rendreVisible(){
    const el = etat.cible;
    if (!el) return;
    if (getComputedStyle(el).position === 'fixed') return;
    const r = el.getBoundingClientRect();
    const z = zoneLibre();
    if (r.top >= z.haut && r.bottom <= z.bas) return;
    const dispo = z.bas - z.haut;
    const delta = r.height > dispo - 16
      ? r.top - z.haut - 8                                  // trop grande : on aligne le haut
      : (r.top + r.height / 2) - (z.haut + dispo / 2);      // sinon : on centre
    window.scrollBy({ top: delta, behavior: reduit() ? 'auto' : 'smooth' });
  }

  function placer(){
    if (!etat) return;
    const el = etat.el;
    const e = etat.etapes[etat.i];
    etat.mobile = estMobile();
    el.racine.classList.toggle('sg-mobile', etat.mobile);
    document.documentElement.style.setProperty('--sg-bulle-h', etat.mobile ? (el.bulle.offsetHeight + 24) + 'px' : '0px');

    const rc = rectCible();
    etat.dernier = rc ? [rc.x, rc.y, rc.w, rc.h].map(Math.round).join() : 'centre';

    // Découpe
    if (rc){
      el.trou.classList.remove('sg-sans-cible');
      Object.assign(el.trou.style, { left: rc.x + 'px', top: rc.y + 'px', width: rc.w + 'px', height: rc.h + 'px' });
      el.trou.style.borderRadius = (e.rayon != null ? e.rayon : 16) + 'px';
    } else {
      el.trou.classList.add('sg-sans-cible');
      const z = zoneLibre();
      Object.assign(el.trou.style, { left: (window.innerWidth / 2) + 'px', top: ((z.haut + z.bas) / 2) + 'px', width: '0px', height: '0px' });
    }

    // Zone cliquable (étape interactive) : le bouclier laisse passer les clics dans le trou
    if (e.interactif && rc && window.CSS && window.CSS.supports('clip-path', 'path("M0 0")')){
      const W = window.innerWidth, H = window.innerHeight;
      el.bouclier.style.clipPath = `path(evenodd, "M0 0H${W}V${H}H0Z M${rc.x} ${rc.y}h${rc.w}v${rc.h}h-${rc.w}Z")`;
    } else {
      el.bouclier.style.clipPath = '';
    }

    // Bulle
    if (etat.mobile){
      el.bulle.style.transform = '';
      // Cible fixée en bas de l'écran (bouton d'aide, barre du bas) : la carte passe en haut
      let enHaut = false;
      if (rc){
        const hb = el.bulle.offsetHeight;
        enHaut = rc.y + rc.h > window.innerHeight - hb - 24 && rc.y > hb + 56;
      }
      el.racine.classList.toggle('sg-mobile-haut', enHaut);
      return;
    }
    const bw = el.bulle.offsetWidth, bh = el.bulle.offsetHeight;
    const vw = window.innerWidth, vh = window.innerHeight;
    const haut = MARGE + 36;   // l'avatar dépasse au-dessus de la bulle
    let x, y;
    if (!rc){
      x = (vw - bw) / 2;
      y = Math.max(haut, (vh - bh) / 2);
    } else {
      const r = rc;
      const essais = {
        droite: () => (r.x + r.w + ECART + bw <= vw - MARGE) && { x: r.x + r.w + ECART, y: r.y + r.h / 2 - bh / 2 },
        gauche: () => (r.x - ECART - bw >= MARGE) && { x: r.x - ECART - bw, y: r.y + r.h / 2 - bh / 2 },
        dessous:() => (r.y + r.h + ECART + 36 + bh <= vh - MARGE) && { x: r.x + r.w / 2 - bw / 2, y: r.y + r.h + ECART + 36 },
        dessus: () => (r.y - ECART - bh >= haut) && { x: r.x + r.w / 2 - bw / 2, y: r.y - ECART - bh },
      };
      const ordre = e.position ? [e.position, 'droite', 'gauche', 'dessous', 'dessus'] : ['droite', 'gauche', 'dessous', 'dessus'];
      let p = null;
      for (const cote of ordre){ p = essais[cote] && essais[cote](); if (p) break; }
      // Aucune place libre autour : on garde la position qui recouvre le
      // moins la cible (bulle ramenée dans l'écran)
      if (!p){
        const brutes = [
          { x: r.x + r.w / 2 - bw / 2, y: vh - bh - MARGE },                       // en bas
          { x: r.x + r.w / 2 - bw / 2, y: haut },                                 // en haut
          { x: vw - bw - MARGE, y: r.y + r.h / 2 - bh / 2 },                      // à droite
          { x: MARGE, y: r.y + r.h / 2 - bh / 2 },                                // à gauche
          { x: vw - bw - MARGE, y: vh - bh - MARGE },                             // coin bas droit
        ];
        let mieux = Infinity;
        brutes.forEach(c => {
          const cx = Math.min(Math.max(c.x, MARGE), vw - bw - MARGE);
          const cy = Math.min(Math.max(c.y, haut), Math.max(haut, vh - bh - MARGE));
          const ox = Math.max(0, Math.min(cx + bw, r.x + r.w) - Math.max(cx, r.x));
          const oy = Math.max(0, Math.min(cy + bh, r.y + r.h) - Math.max(cy - 34, r.y));
          if (ox * oy < mieux - 1){ mieux = ox * oy; p = { x: cx, y: cy }; }
        });
      }
      x = p.x; y = p.y;
    }
    x = Math.min(Math.max(x, MARGE), vw - bw - MARGE);
    y = Math.min(Math.max(y, haut), Math.max(haut, vh - bh - MARGE));
    el.bulle.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  // Suit la cible quand la page défile ou se réorganise
  function suivre(){
    if (!etat) return;
    const rc = etat.cible ? rectCible() : null;
    const cle = rc ? [rc.x, rc.y, rc.w, rc.h].map(Math.round).join() : 'centre';
    if (cle !== etat.dernier && !etat.transition) placer();
    etat.raf = requestAnimationFrame(suivre);
  }

  function animer(){
    const r = etat.el.racine;
    r.classList.add('sg-anime');
    etat.transition = true;
    clearTimeout(etat.tAnime);
    etat.tAnime = setTimeout(() => { if (!etat) return; r.classList.remove('sg-anime'); etat.transition = false; placer(); }, reduit() ? 0 : 460);
  }

  // ── Contenu d'une étape ──
  function bouton(libelle, style, action){
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sg-btn sg-btn--' + style;
    b.textContent = libelle;
    b.addEventListener('click', action);
    return b;
  }

  function remplir(){
    const el = etat.el, e = etat.etapes[etat.i], n = etat.etapes.length, i = etat.i;
    el.titre.textContent = e.titre || '';
    el.titre.style.display = e.titre ? '' : 'none';
    el.texte.innerHTML = e.texte || '';
    el.petit.innerHTML = e.petit || '';
    el.petit.style.display = e.petit ? '' : 'none';
    el.compteur.textContent = (i + 1) + '/' + n;
    el.fermer.style.display = e.sansFermer ? 'none' : '';
    el.actions.innerHTML = '';

    let principal = null;
    if (e.boutons){
      e.boutons.forEach(def => {
        const b = bouton(def.libelle, def.style || 'plein', () => def.action && def.action(api));
        el.actions.appendChild(b);
        if (!principal && (def.style || 'plein') === 'plein') principal = b;
      });
    } else {
      if (i === 0 && !e.sansPasser) el.actions.appendChild(bouton('Passer', 'lien', () => terminer('passe')));
      if (i > 0) el.actions.appendChild(bouton('Précédent', 'lien', () => precedent()));
      principal = bouton(e.suivant || (i === 0 ? 'Commencer' : (i === n - 1 ? 'Terminer' : 'Suivant')), 'plein', () => suivant());
      el.actions.appendChild(principal);
    }
    etat.principal = principal;
  }

  async function montrer(i){
    if (!etat) return;
    const mon = ++jeton;
    const el = etat.el;
    const ancienne = etat.etapes[etat.i];
    el.bulle.classList.add('sg-sortie');
    if (etat.i !== i && ancienne && ancienne.apres){ try { await ancienne.apres(api); } catch(err){ console.warn('Guide :', err); } }
    etat.i = i;
    const e = etat.etapes[i];
    if (e.avant){ try { await e.avant(api); } catch(err){ console.warn('Guide :', err); } }
    if (mon !== jeton || !etat) return;
    await attendre(e.attente != null ? e.attente : 80);
    await image();
    if (mon !== jeton || !etat) return;

    etat.cible = resoudre(e.cible);
    remplir();
    try {
      etat.mobile = estMobile();
      el.racine.classList.toggle('sg-mobile', etat.mobile);
      rendreVisible();
      // Première bulle : posée directement à sa place, sans glisser depuis le coin
      if (el.racine.classList.contains('sg-entree')) placer();
      animer();
      placer();
    } catch(err){ console.warn('Guide :', err); }
    // Quoi qu'il arrive, la bulle reste lisible
    el.racine.classList.remove('sg-entree');
    el.bulle.classList.remove('sg-sortie');
    // preventScroll : dans la démo de /pro, ne jamais faire défiler la page parente
    // Le bouton principal ne prend le focus (et son anneau) qu'au clavier ;
    // à la souris, c'est la bulle qui le reçoit, sans contour.
    if (etat.focus) try { (etat.clavier && etat.principal ? etat.principal : el.bulle).focus({ preventScroll: true }); } catch(_) {}
  }

  function suivant(){
    if (!etat) return;
    etat.focus = true;
    if (etat.i >= etat.etapes.length - 1) return terminer('fini');
    montrer(etat.i + 1);
  }
  function precedent(){
    if (!etat || etat.i === 0) return;
    etat.focus = true;
    montrer(etat.i - 1);
  }
  function allerA(i){
    if (!etat) return;
    montrer(Math.max(0, Math.min(i, etat.etapes.length - 1)));
  }

  async function terminer(raison){
    if (!etat) return;
    const fini = etat;
    etat = null;
    jeton++;
    cancelAnimationFrame(fini.raf);
    clearTimeout(fini.tAnime);
    document.removeEventListener('keydown', clavier, true);
    window.removeEventListener('resize', placer);
    const e = fini.etapes[fini.i];
    if (e && e.apres){ try { await e.apres(api); } catch(_) {} }
    document.documentElement.style.removeProperty('--sg-bulle-h');
    fini.el.racine.remove();
    if (fini.surFin) try { fini.surFin(raison, fini.i); } catch(err){ console.warn('Guide :', err); }
  }

  function clavier(ev){
    if (!etat) return;
    etat.clavier = true;
    const e = etat.etapes[etat.i];
    if (ev.key === 'Escape'){
      ev.preventDefault(); ev.stopPropagation();
      if (!e.sansFermer) terminer('passe');
      return;
    }
    // Les flèches ne servent qu'avec les boutons par défaut
    if (e.boutons) return;
    if (ev.key === 'ArrowRight'){ ev.preventDefault(); suivant(); }
    else if (ev.key === 'ArrowLeft'){ ev.preventDefault(); precedent(); }
    else if (ev.key === 'Tab'){
      // La navigation au clavier reste dans la bulle
      const f = Array.from(etat.el.bulle.querySelectorAll('button')).filter(b => b.offsetParent);
      if (!f.length) return;
      const idx = f.indexOf(document.activeElement);
      ev.preventDefault();
      f[(idx + (ev.shiftKey ? -1 : 1) + f.length) % f.length].focus({ preventScroll: true });
    }
  }

  function lancer(opts){
    if (etat) terminer('arret');
    if (!opts || !opts.etapes || !opts.etapes.length) return;
    injecterCss();
    const el = construire();
    etat = {
      etapes: opts.etapes, i: opts.depart || 0, el, surFin: opts.surFin,
      cible: null, dernier: '', raf: 0, transition: false,
      // Pas de focus automatique à l'ouverture : la démo de /pro se charge
      // en arrière-plan, la page parente ne doit pas sauter vers elle.
      focus: opts.focus !== false && !opts.sansFocusInitial,
      clavier: false, margeHaute: opts.margeHaute,
    };
    el.fermer.addEventListener('click', () => terminer('passe'));
    // Les clics hors de la bulle ne font rien : la visite reste lisible
    el.bouclier.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); });
    document.addEventListener('keydown', clavier, true);
    el.racine.addEventListener('pointerdown', () => { if (etat) etat.clavier = false; });
    window.addEventListener('resize', placer);
    etat.raf = requestAnimationFrame(suivre);
    montrer(etat.i);
  }

  const api = {
    lancer, suivant, precedent, allerA,
    arreter: raison => terminer(raison || 'arret'),
    terminer: raison => terminer(raison || 'fini'),
    actif: () => !!etat,
    index: () => (etat ? etat.i : -1),
    rafraichir: () => { if (etat){ etat.cible = resoudre(etat.etapes[etat.i].cible); placer(); } },
  };
  window.SwiftyGuide = api;
})();
