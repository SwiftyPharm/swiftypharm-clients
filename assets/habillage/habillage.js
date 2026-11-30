/* ══════════════════════════════════════════════════════════════════
   Habillage « Fernly » du back office SwiftyPharm : comportements
   - repère bleu qui glisse dans la barre latérale ;
   - titre de page qui monte lettre par lettre ;
   - pilule qui glisse dans les périodes et les sous-onglets ;
   - compteurs qui défilent jusqu'à leur valeur ;
   - graphique « Activité de votre page » (série jour par jour de /api/notify) ;
   - jauge demi-cercle « Page complétée » et carte d'avancement de la barre latérale ;
   - lien de la page à copier dans la barre du haut.
   Chargé après le script principal. Il enveloppe allerA, chargerStats et
   majCompletion sans rien changer à ce qu'elles font.
   ══════════════════════════════════════════════════════════════════ */
(function(){
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const reduit = window.matchMedia('(prefers-reduced-motion: reduce)');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const apres = (ms, f) => setTimeout(f, ms);

  /* ── 1. Repère de la barre latérale ── */
  function placerRail(){
    const rail = $('.fy-rail'), it = $('#sb .sb-item.active');
    if(!rail) return;
    if(!it || !it.offsetHeight){ rail.style.opacity = 0; return; }
    rail.style.setProperty('--y', (it.offsetTop + (it.offsetHeight - 40) / 2) + 'px');
    rail.style.opacity = 1;
    if(!rail.classList.contains('glisse')) requestAnimationFrame(() => requestAnimationFrame(() => rail.classList.add('glisse')));
  }

  /* ── 2. Titre : les lettres montent ── */
  function animerTitre(){
    const h = $('#zone-titre');
    if(!h) return;
    const txt = h.textContent;
    h.setAttribute('aria-label', txt);
    if(reduit.matches) return;
    let i = 0;
    h.innerHTML = txt.split(' ').map(w => '<span class="fy-mot" aria-hidden="true">'
      + Array.from(w).map(c => '<span class="fy-l" style="animation-delay:' + (0.04 + (i++) * 0.022).toFixed(3) + 's">' + esc(c) + '</span>').join('')
      + '</span>').join(' ');
  }

  /* ── 3. Pilule qui glisse sous l'élément actif ── */
  function pilule(cont){
    let p = cont.querySelector(':scope > .fy-pil');
    if(!p){
      p = document.createElement('span');
      p.className = 'fy-pil'; p.setAttribute('aria-hidden', 'true');
      cont.prepend(p);
      // Seuls les changements des boutons comptent (pas ceux de la pilule ni du conteneur, sinon boucle)
      new MutationObserver(recs => { if(recs.some(r => r.target !== cont && r.target !== p)) pilule(cont); })
        .observe(cont, { subtree:true, attributes:true, attributeFilter:['class'] });
    }
    const a = cont.querySelector(':scope > .active');
    if(!a || !a.offsetWidth){ p.style.opacity = 0; return; }
    p.style.opacity = 1;
    p.style.width = a.offsetWidth + 'px';
    p.style.height = a.offsetHeight + 'px';
    p.style.top = a.offsetTop + 'px';
    p.style.transform = 'translateX(' + a.offsetLeft + 'px)';
    if(!cont.classList.contains('fy-pil-ok')) cont.classList.add('fy-pil-ok');
    if(!p.classList.contains('glisse')) requestAnimationFrame(() => requestAnimationFrame(() => p.classList.add('glisse')));
  }
  function pilules(){ $$('.periode-chips, .sous-onglets').forEach(pilule); }

  /* ── 4. Compteurs qui défilent ── */
  function compter(){
    $$('.kpi-n').forEach(el => {
      const txt = el.textContent.replace(/\s| | /g, '');
      if(!/^\d+$/.test(txt)) return;
      const n = parseInt(txt, 10);
      const avant = el.dataset.fyVal == null ? null : +el.dataset.fyVal;
      if(avant === n) return;
      el.dataset.fyVal = n;
      if(reduit.matches) return;
      const depart = avant == null ? 0 : avant, t0 = performance.now(), duree = 1300;
      const pas = now => {
        const k = Math.min(1, (now - t0) / duree), e = 1 - Math.pow(1 - k, 4);
        el.textContent = Math.round(depart + (n - depart) * e).toLocaleString('fr-FR');
        if(k < 1 && +el.dataset.fyVal === n) requestAnimationFrame(pas);
      };
      requestAnimationFrame(pas);
    });
  }

  /* ── 5. Activité de la page ── */
  const LIB = { o:['ordonnance','ordonnances'], a:['avis','avis'], r:['réseau','réseaux'], c:['commande','commandes'] };
  const fJour = new Intl.DateTimeFormat('fr-FR', { weekday:'short', day:'numeric', month:'short' });
  const fCourt = new Intl.DateTimeFormat('fr-FR', { day:'numeric', month:'short' });
  const fMois = new Intl.DateTimeFormat('fr-FR', { month:'long', year:'numeric' });
  const fMoisCourt = new Intl.DateTimeFormat('fr-FR', { month:'short' });
  const fJourSem = new Intl.DateTimeFormat('fr-FR', { weekday:'short' });
  const dateDe = j => new Date(j + 'T12:00:00');
  const cleJour = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const pluriel = (n, k) => n + ' ' + LIB[k][n > 1 ? 1 : 0];
  let groupesActifs = [], selection = -1, modeSerie = true;

  function regrouper(serie){
    const pas = serie.length > 120 ? 'mois' : serie.length > 31 ? 'semaine' : 'jour';
    const groupes = [];
    serie.forEach(d => {
      let cle = d.j;
      if(pas === 'semaine'){ const l = dateDe(d.j); l.setDate(l.getDate() - (l.getDay() + 6) % 7); cle = cleJour(l); }
      else if(pas === 'mois') cle = d.j.slice(0, 7);
      let g = groupes[groupes.length - 1];
      if(!g || g.cle !== cle){ g = { cle, debut:d.j, fin:d.j, o:0, a:0, r:0, c:0 }; groupes.push(g); }
      g.fin = d.j; g.o += d.o || 0; g.a += d.a || 0; g.r += d.r || 0; g.c += d.c || 0;
    });
    const n = groupes.length, saut = n <= 12 ? 1 : Math.ceil(n / 8);
    groupes.forEach((g, i) => {
      g.t = g.o + g.a + g.r + g.c;
      const d = dateDe(g.debut);
      if(pas === 'jour'){
        g.titre = fJour.format(d);
        g.lbl = n <= 7 ? fJourSem.format(d).replace('.', '') : String(d.getDate());
      } else if(pas === 'semaine'){
        g.titre = 'Semaine du ' + fCourt.format(d);
        g.lbl = fCourt.format(d).replace('.', '');
      } else {
        g.titre = fMois.format(d);
        g.lbl = fMoisCourt.format(d).replace('.', '');
      }
      if(i % saut) g.lbl = '';
    });
    return groupes;
  }

  // Sans série (fonction serveur pas encore mise à jour) : une barre par type
  function parType(data){
    return ['o', 'a', 'r', 'c'].map(k => {
      const champ = { o:'ordonnances', a:'avis', r:'reseaux', c:'commandes' }[k];
      const n = typeof data[champ] === 'number' ? data[champ] : 0;
      const g = { o:0, a:0, r:0, c:0, t:n }; g[k] = n;
      g.titre = LIB[k][1].charAt(0).toUpperCase() + LIB[k][1].slice(1);
      g.lbl = { o:'Ordonnances', a:'Avis', r:'Réseaux', c:'Commandes' }[k];
      return g;
    });
  }

  function detail(g){
    const parts = ['o', 'a', 'r', 'c'].filter(k => g[k]).map(k => pluriel(g[k], k));
    return parts.join(' · ');
  }

  window.fyActivite = function(data){
    const carte = $('#fy-activite'), ol = $('#fy-barres');
    if(!carte || !ol || !data) return;
    const serie = Array.isArray(data.serie) && data.serie.length ? data.serie : null;
    const groupes = serie ? regrouper(serie) : parType(data);
    groupesActifs = groupes;
    modeSerie = !!serie;
    const total = groupes.reduce((s, g) => s + g.t, 0);
    const max = Math.max(0, ...groupes.map(g => g.t));
    const imax = groupes.findIndex(g => g.t === max && max > 0);
    $('#fy-activite-tot').innerHTML = serie
      ? '<b>' + total.toLocaleString('fr-FR') + '</b> ' + (total > 1 ? 'actions' : 'action') + ' sur la période'
      : 'Répartition sur la période';
    $('#fy-activite-vide').hidden = total > 0;
    ol.hidden = total === 0;
    ol.style.setProperty('--gap', groupes.length > 20 ? '4px' : groupes.length > 12 ? '7px' : '12px');
    ol.innerHTML = groupes.map((g, i) => {
      const h = max ? Math.max(14, Math.round(g.t / max * 100)) : 14;
      const lib = g.titre + ' : ' + (g.t ? (serie ? g.t + (g.t > 1 ? ' actions' : ' action') + ', ' + detail(g) : detail(g)) : 'aucune action');
      return '<li><button type="button" class="fy-barre' + (g.t ? '' : ' zero') + (i === imax ? ' max' : '') + '" data-i="' + i
        + '" style="height:' + h + '%;--i:' + i + '" aria-pressed="false" aria-label="' + esc(lib) + '"><i></i></button>'
        + '<span class="fy-lbl" aria-hidden="true">' + esc(g.lbl) + '</span></li>';
    }).join('');
    const desc = $('#fy-activite-desc');
    if(desc) desc.textContent = serie
      ? total + ' actions sur la période' + (imax >= 0 ? '. Moment le plus actif : ' + groupes[imax].titre + ' (' + max + ').' : '.')
      : 'Répartition des actions par type sur la période.';
    const bulle = $('#fy-bulle');
    bulle.classList.remove('on', 'glisse');
    selection = -1;
    if(total) apres(reduit.matches ? 0 : 950, () => choisir(imax >= 0 ? imax : groupes.length - 1, false));
  };

  function choisir(i, glisse){
    const ol = $('#fy-barres'), bulle = $('#fy-bulle'), carte = $('#fy-activite');
    const b = ol && ol.querySelector('.fy-barre[data-i="' + i + '"]');
    if(!b || !b.offsetHeight) return;
    $$('.fy-barre', ol).forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
    $$('.fy-lbl', ol).forEach((l, k) => l.classList.toggle('on', k === i));
    const g = groupesActifs[i];
    bulle.innerHTML = '<b>' + esc(g.titre) + ' · ' + g.t + '</b>'
      + (!g.t ? '<span>Aucune action</span>' : modeSerie ? '<span>' + esc(detail(g)) + '</span>' : '');
    const rc = carte.getBoundingClientRect(), rb = b.getBoundingClientRect();
    const w = bulle.offsetWidth, h = bulle.offsetHeight;
    const centre = rb.left + rb.width / 2 - rc.left;
    const x = Math.max(10, Math.min(rc.width - w - 10, centre - w / 2));
    bulle.style.setProperty('--x', x + 'px');
    bulle.style.setProperty('--y', (rb.top - rc.top - h - 12) + 'px');
    bulle.style.setProperty('--tige', (centre - x) + 'px');
    if(glisse && selection >= 0) bulle.classList.add('glisse'); else bulle.classList.remove('glisse');
    bulle.classList.add('on');
    selection = i;
  }
  document.addEventListener('pointerover', e => { const b = e.target.closest('.fy-barre'); if(b) choisir(+b.dataset.i, true); });
  document.addEventListener('focusin', e => { const b = e.target.closest('.fy-barre'); if(b) choisir(+b.dataset.i, true); });
  document.addEventListener('click', e => { const b = e.target.closest('.fy-barre'); if(b) choisir(+b.dataset.i, true); });
  window.addEventListener('resize', () => { if(selection >= 0) choisir(selection, false); });

  /* ── 6. Jauge « Page complétée » et carte de la barre latérale ── */
  function majJauge(){
    const t = ($('#completion-pct') || {}).textContent || '';
    const pct = Math.max(0, Math.min(100, parseInt(t, 10) || 0));
    const fait = $('.fy-j-fait'), reste = $('.fy-j-reste');
    if(fait && reste){
      fait.style.strokeDasharray = pct + ' 100';
      fait.style.opacity = pct < 0.5 ? 0 : 1;
      reste.style.strokeDasharray = (100 - pct) + ' 100';
      reste.style.strokeDashoffset = -pct;
      reste.style.opacity = 100 - pct < 0.5 ? 0 : 1;
    }
    const manque = $$('#completion-todo li:not(.fait)').length;
    const sbPct = $('#fy-sb-pct'), sbReste = $('#fy-sb-reste'), sbFill = $('#fy-sb-fill'), sbBtn = $('#fy-sb-btn'), sbT = $('#fy-sb-t');
    if(sbPct) sbPct.textContent = pct + ' %';
    if(sbFill) sbFill.style.setProperty('--p', pct / 100);
    if(sbT) sbT.innerHTML = pct >= 100 ? 'Votre page est <b>complète</b>' : 'Votre page est complète à <b id="fy-sb-pct">' + pct + ' %</b>';
    if(sbReste) sbReste.textContent = pct >= 100 ? 'Bravo, tout est renseigné.'
      : manque ? manque + (manque > 1 ? ' éléments à compléter' : ' élément à compléter') : '';
    if(sbBtn) sbBtn.textContent = pct >= 100 ? 'Voir ma page' : 'Compléter ma page';
    if(sbBtn) sbBtn.dataset.complet = pct >= 100 ? '1' : '';
  }

  function versChecklist(){
    const aller = () => {
      const c = $('#completion-card');
      if(c) c.scrollIntoView({ block:'start', behavior: reduit.matches ? 'auto' : 'smooth' });
    };
    if(typeof window.allerA === 'function' && !$('#section-accueil.active')){ window.allerA('accueil'); apres(120, aller); }
    else aller();
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-fy-checklist]');
    if(!b) return;
    if(b.dataset.complet === '1'){ const v = $('#btn-view-page'); if(v && v.href) window.open(v.href, '_blank', 'noopener'); return; }
    versChecklist();
  });

  /* ── 7. Lien de la page, à copier ── */
  function majLien(){
    const src = $('#sb-url'), a = $('#fy-lien-txt');
    if(!src || !a) return;
    a.textContent = src.textContent.trim() || 'swiftypharm.fr';
    a.href = src.href || '#';
  }
  const copier = $('#fy-copier');
  if(copier) copier.addEventListener('click', async () => {
    const lien = ($('#sb-url') || {}).href || '';
    if(!lien || lien.endsWith('#')) return;
    let ok = false;
    try { await navigator.clipboard.writeText(lien); ok = true; } catch(_){
      try {
        const t = document.createElement('textarea'); t.value = lien; t.setAttribute('readonly', '');
        t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select();
        ok = document.execCommand('copy'); t.remove();
      } catch(__){}
    }
    const lib = copier.querySelector('span');
    if(ok){ copier.classList.add('ok'); lib.textContent = 'Lien copié'; apres(1800, () => { copier.classList.remove('ok'); lib.textContent = 'Copier le lien'; }); }
  });
  const srcLien = $('#sb-url');
  if(srcLien) new MutationObserver(majLien).observe(srcLien, { attributes:true, childList:true, characterData:true, subtree:true });

  /* ── Enveloppes des fonctions du back office ── */
  function apresOnglet(){
    placerRail();
    animerTitre();
    requestAnimationFrame(pilules);
  }
  if(typeof window.allerA === 'function'){
    const allerOrig = window.allerA;
    window.allerA = function(){ const r = allerOrig.apply(this, arguments); apresOnglet(); return r; };
    window.showTab = function(name){ return window.allerA(name); };
  }
  if(typeof window.chargerStats === 'function'){
    const statsOrig = window.chargerStats;
    window.chargerStats = async function(){ const r = await statsOrig.apply(this, arguments); compter(); return r; };
  }
  if(typeof window.majCompletion === 'function'){
    const complOrig = window.majCompletion;
    window.majCompletion = function(){ const r = complOrig.apply(this, arguments); majJauge(); return r; };
  }
  // Sous-onglets de « Ma page » : la pilule suit
  document.addEventListener('click', e => { if(e.target.closest('[data-sous],[data-periode]')) requestAnimationFrame(pilules); });
  window.addEventListener('resize', () => { placerRail(); pilules(); });
  if(document.fonts && document.fonts.ready) document.fonts.ready.then(() => { placerRail(); pilules(); });

  // État de départ : l'onglet a déjà été ouvert par le script principal
  majLien();
  majJauge();
  compter();
  apresOnglet();
})();
