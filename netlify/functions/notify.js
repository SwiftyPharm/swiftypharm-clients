// netlify/functions/notify.js
//
// Point d'entrée unique pour toutes les notifications SwiftyPharm :
//
//   action: 'ordonnance'  → la page publique transmet une ordonnance à l'officine
//   action: 'commande'    → click & collect : email au pharmacien + SMS au client
//   action: 'statut'      → la commande passe à « prête » : SMS au client
//   action: 'demande_pro'         → formulaire de la page /pro : alerte Telegram
//   action: 'clic'                → clic vers Google Avis ou un réseau social (compteur)
//   action: 'stats'               → chiffres du tableau de bord du back office
//   action: 'demande_avis_google' → le pharmacien demande qu'on crée son
//                                   lien Google Avis : alerte Telegram
//
// ═══════════════════════════════════════════════════════════
//  PRINCIPE DE SÉCURITÉ — à ne jamais modifier
// ═══════════════════════════════════════════════════════════
//  Le destinataire n'est JAMAIS lu dans la requête. Il est
//  systématiquement récupéré en base à partir du slug de la
//  pharmacie. Sans cela, cette fonction serait un relais ouvert :
//  n'importe qui pourrait envoyer des emails depuis votre domaine
//  et détruire votre réputation d'expéditeur en une nuit.
//
// ═══════════════════════════════════════════════════════════
//  VARIABLES D'ENVIRONNEMENT NETLIFY
// ═══════════════════════════════════════════════════════════
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
//   BREVO_API_KEY
//   BREVO_SENDER_EMAIL   ordonnances@swiftypharm.fr
//   BREVO_SENDER_NAME    SwiftyPharm
//   BREVO_SMS_SENDER     SwiftyPharm      (11 caractères max, sans espace)
//   SMS_ACTIF            'true' pour activer les SMS (voir note de coût)
//   SMS_MAX_PAR_JOUR     garde-fou par pharmacie, ex. '30'
//   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID   (facultatif)

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY  = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BREVO_KEY    = process.env.BREVO_API_KEY;
const SENDER_EMAIL = process.env.BREVO_SENDER_EMAIL || 'ordonnances@swiftypharm.fr';
const SENDER_NAME  = process.env.BREVO_SENDER_NAME  || 'SwiftyPharm';
const SMS_SENDER   = process.env.BREVO_SMS_SENDER   || 'SwiftyPharm';
const SMS_ACTIF    = process.env.SMS_ACTIF === 'true';
const SMS_MAX_JOUR = parseInt(process.env.SMS_MAX_PAR_JOUR || '30', 10);

// Limites Brevo : 20 Mo pour l'email complet, pièce jointe sous 4 Mo.
// On reste bien en dessous, la limite d'une fonction Netlify étant de 6 Mo.
const MAX_FICHIER   = 3.5 * 1024 * 1024;
const MAX_FICHIERS  = 4;
const EXT_AUTORISEES = ['jpg', 'jpeg', 'png', 'pdf', 'heic', 'webp'];

const json = (code, body) => ({
  statusCode: code,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

async function alerte(msg) {
  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) { console.error(msg); return; }
  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: msg, parse_mode: 'HTML' }),
    });
  } catch (e) { console.error('Telegram :', e.message); }
}

async function sb(path, options = {}) {
  const res = await fetch(SUPABASE_URL + '/rest/v1/' + path, {
    ...options,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: 'Bearer ' + SERVICE_KEY,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const t = await res.text();
  if (!res.ok) throw new Error('Supabase ' + res.status + ' : ' + t.slice(0, 200));
  return t ? JSON.parse(t) : null;
}

// ── Compteurs du tableau de bord (table `evenements`) ──
// Une ligne par évènement : page, type, date. Aucune donnée personnelle.
// Un échec (table absente, base indisponible) ne bloque jamais l'action
// principale : on le journalise et on continue.
const TYPES_EVENEMENT = ['ordonnance', 'avis', 'reseau'];
const SLUG_VALIDE = /^[a-z0-9][a-z0-9-]{0,99}$/;

async function enregistrerEvenement(slug, type) {
  if (!SLUG_VALIDE.test(slug) || !TYPES_EVENEMENT.includes(type)) return;
  try {
    await sb('evenements', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ slug, type }),
    });
  } catch (e) { console.error('evenement', type, e.message); }
}

// Nombre de lignes correspondant à un filtre PostgREST, sans les lire.
async function compter(chemin) {
  const res = await fetch(SUPABASE_URL + '/rest/v1/' + chemin, {
    method: 'HEAD',
    headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, Prefer: 'count=exact' },
  });
  if (!res.ok) throw new Error('Supabase ' + res.status);
  const plage = res.headers.get('content-range') || '';
  const total = parseInt(plage.split('/')[1], 10);
  return Number.isFinite(total) ? total : 0;
}

// ── Envoi email Brevo ──
async function envoyerEmail({ to, toName, replyTo, subject, html, attachments }) {
  const payload = {
    sender: { name: SENDER_NAME, email: SENDER_EMAIL },
    to: [{ email: to, name: toName || to }],
    subject,
    htmlContent: html,
  };
  // Le pharmacien peut répondre directement au patient
  if (replyTo) payload.replyTo = { email: replyTo };
  if (attachments?.length) payload.attachment = attachments;

  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': BREVO_KEY, 'Content-Type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    throw new Error('Brevo email ' + res.status + ' : ' + detail);
  }
  return (await res.json()).messageId;
}

// ── Envoi SMS Brevo ──
//
//  « type: transactional » évite les restrictions horaires françaises.
//  Attention : n'ajoutez JAMAIS de mention STOP dans le texte, Brevo
//  reclasserait le message en marketing, et il serait alors bloqué
//  entre 22 h et 8 h, le dimanche et les jours fériés.
async function envoyerSMS({ numero, texte }) {
  const res = await fetch('https://api.brevo.com/v3/transactionalSMS/send', {
    method: 'POST',
    headers: { 'api-key': BREVO_KEY, 'Content-Type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: SMS_SENDER,
      recipient: numero,
      content: texte,
      type: 'transactional',
    }),
  });
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    throw new Error('Brevo SMS ' + res.status + ' : ' + detail);
  }
  return true;
}

// ── Normalisation d'un numéro français au format international ──
function normaliserNumero(brut) {
  const n = String(brut || '').replace(/[\s.\-()]/g, '');
  if (/^0[67]\d{8}$/.test(n)) return '33' + n.slice(1);
  if (/^\+33[67]\d{8}$/.test(n)) return n.slice(1);
  if (/^33[67]\d{8}$/.test(n)) return n;
  return null;   // fixe ou format inconnu : pas de SMS
}

// ── Garde-fou anti-abus : plafond d'envois par pharmacie et par jour ──
const compteurs = new Map();
function quotaDepasse(cle, plafond) {
  const jour = new Date().toISOString().slice(0, 10);
  const k = cle + ':' + jour;
  const n = (compteurs.get(k) || 0) + 1;
  compteurs.set(k, n);
  return n > plafond;
}

// ── Gabarit d'email ──
// Email volontairement sobre : texte simple, sans logo ni couleur.

// Gabarit d'email volontairement sobre : texte simple, sans logo, sans
// couleur, sans encadré. Reproduit le rendu d'un email personnel classique.
// Reste en HTML minimal pour un affichage propre et compatible partout.
function gabarit({ corps }) {
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:16px;background:#ffffff;color:#202124;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;">
${corps}
</body></html>`;
}

// Ligne de liste à puce, style simple
const puce = (label, valeur) =>
  `<li style="margin:6px 0;"><strong>${esc(label)} :</strong> ${esc(valeur)}</li>`;

// ═══════════════════════════════════════════════════════════
//  HANDLER
// ═══════════════════════════════════════════════════════════
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Méthode non autorisée' });
  if (!BREVO_KEY || !SUPABASE_URL || !SERVICE_KEY) {
    return json(500, { error: 'Configuration serveur incomplète' });
  }

  let body;
  try { body = JSON.parse(event.body || '{}'); }
  catch { return json(400, { error: 'Requête invalide' }); }

  // ═══════════════════════════════════════════
  //  NOUVEAU COMPTE — alerte Telegram uniquement
  //  (traité tôt : pas besoin d'une pharmacie déjà validée)
  // ═══════════════════════════════════════════
  if (body.action === 'nouveau_compte') {
    const nom   = esc(body.nom || 'Sans nom');
    const ville = esc(body.ville || '—');
    const mail  = esc(body.email || '—');
    const slugC = esc(body.slug || '—');
    await alerte(
      `🎉 <b>NOUVEAU COMPTE SWIFTYPHARM</b>\n\n`
      + `Pharmacie : <b>${nom}</b>\n`
      + `Ville : ${ville}\n`
      + `Email : ${mail}\n`
      + `Page : swiftypharm.fr/${slugC}`
    );
    return json(200, { ok: true });
  }

  // ═══════════════════════════════════════════
  //  MESSAGE SAV — un pharmacien demande de l'aide
  //  Email vers le support + alerte Telegram
  // ═══════════════════════════════════════════
  if (body.action === 'message_sav') {
    const pharmacie = esc(body.pharmacie || 'Pharmacie');
    const slugM     = esc(body.slug || '—');
    const emailM    = esc(body.email || '—');
    const demande   = esc(body.demande || '');
    const histo     = Array.isArray(body.historique) ? body.historique : [];

    // Reconstitution de la conversation pour l'email
    const convHtml = histo.map(function(m){
      const qui = m.de === 'pharmacien' ? '👤 Pharmacien' : '🤖 Bot';
      return `<p style="margin:6px 0"><strong>${qui} :</strong> ${esc(m.texte)}</p>`;
    }).join('') || '<p>(aucun échange)</p>';

    // Bloc « demande détaillée » mis en avant si le pharmacien l'a écrite
    const demandeHtml = demande
      ? `<p><strong>Demande du pharmacien :</strong></p>
         <p style="background:#f6f8fd;border-left:3px solid #1753FF;padding:10px 14px;border-radius:6px">${demande}</p>`
      : '';

    // Email au support (destinataire = l'expéditeur configuré, ta boîte)
    try {
      await envoyerEmail({
        to: SENDER_EMAIL,
        toName: 'SAV SwiftyPharm',
        replyTo: body.email || undefined,
        subject: `Demande SAV — ${body.pharmacie || slugM}`,
        html: `<p>Un pharmacien demande de l'assistance.</p>
          <p><strong>Pharmacie :</strong> ${pharmacie}<br>
          <strong>Slug :</strong> ${slugM}<br>
          <strong>Email :</strong> ${emailM}</p>
          ${demandeHtml}
          <hr><p><strong>Historique du chat :</strong></p>${convHtml}`,
      });
    } catch (e) { console.error('Email SAV échoué :', e.message); }

    // Alerte Telegram : demande en attente de réponse humaine
    await alerte(
      `🆘 <b>DEMANDE SAV — réponse attendue</b>\n\n`
      + `Pharmacie : <b>${pharmacie}</b>\n`
      + `Email : ${emailM}\n`
      + `Page : swiftypharm.fr/${slugM}\n\n`
      + `Demande :\n<code>${demande || '(non précisée)'}</code>`
    );

    return json(200, { ok: true });
  }

  // ═══════════════════════════════════════════
  //  CLIC SUR LA PAGE PUBLIQUE — compteur du tableau de bord
  //  Envoyé par navigator.sendBeacon : on répond vite, sans contenu.
  // ═══════════════════════════════════════════
  if (body.action === 'clic') {
    const slugC = String(body.slug || '').trim().toLowerCase();
    const type  = String(body.type || '');
    if (!SLUG_VALIDE.test(slugC) || !['avis', 'reseau'].includes(type)) {
      return json(400, { error: 'Clic invalide' });
    }
    const ipC = String(event.headers?.['x-nf-client-connection-ip']
      || event.headers?.['x-forwarded-for'] || 'inconnue').split(',')[0].trim();
    if (quotaDepasse('clic:' + ipC, 300)) return json(200, { ok: true });   // ignoré, sans erreur
    await enregistrerEvenement(slugC, type);
    return json(200, { ok: true });
  }

  // ═══════════════════════════════════════════
  //  STATISTIQUES — tableau de bord du back office
  //  Seulement des nombres, sur la période demandée (90 jours max
  //  par défaut, 366 jours au plus).
  // ═══════════════════════════════════════════
  if (body.action === 'stats') {
    const slugS = String(body.slug || '').trim().toLowerCase();
    if (!SLUG_VALIDE.test(slugS)) return json(400, { error: 'Pharmacie non identifiée' });
    const ipS = String(event.headers?.['x-nf-client-connection-ip']
      || event.headers?.['x-forwarded-for'] || 'inconnue').split(',')[0].trim();
    if (quotaDepasse('stats:' + ipS, 600)) return json(429, { error: 'Trop de demandes. Réessayez plus tard.' });

    const fin   = Date.parse(body.jusqua) || Date.now();
    let debut   = Date.parse(body.depuis) || (fin - 30 * 86400000);
    if (debut > fin) debut = fin;
    if (fin - debut > 366 * 86400000) debut = fin - 366 * 86400000;
    const de = new Date(debut).toISOString(), a = new Date(fin).toISOString();
    const periode = 'and=(created_at.gte.' + encodeURIComponent(de) + ',created_at.lt.' + encodeURIComponent(a) + ')';
    const evt = (type) => compter('evenements?select=id&slug=eq.' + encodeURIComponent(slugS)
      + '&type=eq.' + type + '&' + periode).catch(() => null);

    const [ordonnances, avis, reseaux, commandes] = await Promise.all([
      evt('ordonnance'), evt('avis'), evt('reseau'),
      compter('commandes?select=id&pharmacie_slug=eq.' + encodeURIComponent(slugS) + '&' + periode).catch(() => null),
    ]);

    // Série jour par jour pour le graphique du back office (option « serie »).
    // Toujours des nombres : on ne lit que le type et la date de chaque ligne.
    // Un échec n'empêche jamais les totaux de partir.
    let serie = null;
    if (body.serie) {
      try {
        const lire = async (table, filtre, colonnes) => {
          const lignes = [];
          for (let page = 0; page < 20; page++) {          // 20 000 lignes au plus
            const lot = await sb(table + '?select=' + colonnes + '&' + filtre + '&' + periode
              + '&order=created_at.asc&limit=1000&offset=' + (page * 1000));
            if (!Array.isArray(lot) || !lot.length) break;
            lignes.push(...lot);
            if (lot.length < 1000) break;
          }
          return lignes;
        };
        const [evts, cmds] = await Promise.all([
          lire('evenements', 'slug=eq.' + encodeURIComponent(slugS), 'type,created_at'),
          lire('commandes', 'pharmacie_slug=eq.' + encodeURIComponent(slugS), 'created_at'),
        ]);
        // Jours à l'heure de Paris : AAAA-MM-JJ
        const jourParis = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
        const cle = (t) => jourParis.format(new Date(t));
        const jours = new Map();
        for (let t = debut; t < fin; t += 6 * 3600000) { const k = cle(t); if (!jours.has(k)) jours.set(k, { j: k, o: 0, a: 0, r: 0, c: 0 }); }
        const champ = { ordonnance: 'o', avis: 'a', reseau: 'r' };
        for (const e of evts) { const x = jours.get(cle(e.created_at)); if (x && champ[e.type]) x[champ[e.type]]++; }
        for (const c of cmds) { const x = jours.get(cle(c.created_at)); if (x) x.c++; }
        serie = Array.from(jours.values());
      } catch (e) { console.error('stats serie', e.message); serie = null; }
    }
    return json(200, { ok: true, depuis: de, jusqua: a, ordonnances, avis, reseaux, commandes, ...(serie ? { serie } : {}) });
  }

  // ═══════════════════════════════════════════
  //  DEMANDE DEPUIS LA PAGE /pro — alerte Telegram
  //  Devis, rendez-vous ou question d'une officine ou d'un groupement.
  //  Aucune pharmacie à retrouver en base : traité avant la lecture
  //  commune. Pot de miel + quota par adresse IP contre le spam.
  // ═══════════════════════════════════════════
  if (body.action === 'demande_pro') {
    if (body.site_web) return json(200, { ok: true });            // pot de miel rempli : robot

    const ip = String(event.headers?.['x-nf-client-connection-ip']
      || event.headers?.['x-forwarded-for'] || 'inconnue').split(',')[0].trim();
    if (quotaDepasse('pro:' + ip, 5)) {
      return json(429, { error: 'Trop de demandes envoyées. Réessayez demain ou appelez-nous.' });
    }

    const champ = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
    const d = {
      profil:    champ(body.profil, 20),
      nom:       champ(body.nom, 120),
      structure: champ(body.structure, 160),
      ville:     champ(body.ville, 80),
      email:     champ(body.email, 160),
      telephone: champ(body.telephone, 30),
      objet:     champ(body.objet, 60),
      quantite:  champ(body.quantite, 20),
      message:   champ(body.message, 2000),
    };
    if (!d.nom || !d.structure) return json(400, { error: 'Indiquez votre nom et celui de votre pharmacie ou groupement.' });
    if (!d.email && !d.telephone) return json(400, { error: 'Indiquez un email ou un téléphone pour que nous puissions vous répondre.' });
    if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return json(400, { error: 'Adresse email invalide.' });

    const titre = d.profil === 'groupement' ? '🏢 DEMANDE GROUPEMENT' : '📩 DEMANDE OFFICINE';
    await alerte(
      `${titre} — page /pro\n\n`
      + `Objet : <b>${esc(d.objet || '—')}</b>\n`
      + `Nom : <b>${esc(d.nom)}</b>\n`
      + `${d.profil === 'groupement' ? 'Groupement' : 'Pharmacie'} : <b>${esc(d.structure)}</b>\n`
      + `Ville : ${esc(d.ville || '—')}\n`
      + `Email : ${esc(d.email || '—')}\n`
      + `Téléphone : ${esc(d.telephone || '—')}\n`
      + (d.quantite ? `Plaques envisagées : ${esc(d.quantite)}\n` : '')
      + (d.message ? `\nMessage :\n<code>${esc(d.message)}</code>` : '')
    );
    return json(200, { ok: true });
  }

  // ═══════════════════════════════════════════
  //  DEMANDE DE LIEN GOOGLE AVIS — alerte Telegram
  //  Traitée avant la lecture commune de la pharmacie : elle lit ses
  //  propres colonnes, de sorte qu'une migration non exécutée ne
  //  bloque que ce bouton, jamais les ordonnances.
  //  Les informations viennent de la base, pas de la requête : seul
  //  le slug est lu, et une demande au plus par 24 h est relayée.
  // ═══════════════════════════════════════════
  if (body.action === 'demande_avis_google') {
    const slugD = String(body.slug || '').trim().toLowerCase();
    if (!slugD) return json(400, { error: 'Pharmacie non identifiée' });

    let ph;
    try {
      const rows = await sb(
        'pharmacies?slug=eq.' + encodeURIComponent(slugD)
        + '&select=slug,nom,ville,adresse,telephone,email_contact,avis_google_url,avis_google_demande_at&limit=1'
      );
      if (!rows?.length) return json(404, { error: 'Pharmacie introuvable' });
      ph = rows[0];
    } catch (e) {
      console.error('demande_avis_google', e.message);
      return json(500, { error: 'Base de données indisponible' });
    }

    // Lien déjà posé par l'équipe : rien à demander
    if (ph.avis_google_url) return json(200, { ok: true, deja_cree: true });

    // Anti-doublon : une alerte par pharmacie et par 24 h
    const derniere = ph.avis_google_demande_at ? Date.parse(ph.avis_google_demande_at) : 0;
    if (derniere && Date.now() - derniere < 24 * 3600 * 1000) {
      return json(200, { ok: true, deja_demande: true, demande_at: ph.avis_google_demande_at });
    }

    const maintenant = new Date().toISOString();
    try {
      await sb('pharmacies?slug=eq.' + encodeURIComponent(slugD), {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ avis_google_demande_at: maintenant }),
      });
    } catch (e) {
      console.error('demande_avis_google PATCH', e.message);
      return json(500, { error: "La demande n'a pas pu être enregistrée." });
    }

    const recherche = [ph.nom, ph.adresse, ph.ville].filter(Boolean).join(' ');
    const maps = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(recherche);
    const admin = 'https://swiftypharm.fr/admin.html?q=' + encodeURIComponent(ph.slug);

    await alerte(
      `⭐ <b>LIEN GOOGLE AVIS À CRÉER</b>\n\n`
      + `Pharmacie : <b>${esc(ph.nom || ph.slug)}</b>\n`
      + `Ville : ${esc(ph.ville || '—')}\n`
      + `Adresse : ${esc(ph.adresse || '—')}\n`
      + `Téléphone : ${esc(ph.telephone || '—')}\n`
      + `Email : ${esc(ph.email_contact || '—')}\n\n`
      + `<a href="${esc(maps)}">Voir sur Google Maps</a> · `
      + `<a href="https://developers.google.com/maps/documentation/javascript/examples/places-placeid-finder">Trouver le Place ID</a>\n`
      + `<a href="${esc(admin)}">Ouvrir dans l'admin</a>`
    );

    return json(200, { ok: true, demande_at: maintenant });
  }

  const slug = String(body.slug || '').trim().toLowerCase();
  if (!slug) return json(400, { error: 'Pharmacie non identifiée' });

  // ── Le destinataire vient de la base, jamais de la requête ──
  let pharma;
  try {
    const base = 'pharmacies?slug=eq.' + encodeURIComponent(slug) + '&limit=1&select=slug,nom,email_contact,telephone';
    // Deuxième email (migration « deux emails ») : si les colonnes n'existent
    // pas encore, on relit sans elles et tout part vers l'email principal.
    const rows = await sb(base + ',email_contact_2,email_titre_1,email_titre_2').catch(() => sb(base));
    if (!rows?.length) return json(404, { error: 'Pharmacie introuvable' });
    pharma = rows[0];
  } catch (e) {
    console.error(e);
    return json(500, { error: 'Base de données indisponible' });
  }

  if (!pharma.email_contact) {
    await alerte(`⚠️ <b>EMAIL DE CONTACT MANQUANT</b>\n\nLa pharmacie <b>${esc(pharma.nom)}</b> `
      + `(${esc(slug)}) n'a pas renseigné d'email. Notification perdue.`);
    return json(422, { error: "Cette pharmacie n'a pas encore renseigné son email de contact." });
  }

  // Destinataires : 1 = email principal, 2 = deuxième email (s'il existe).
  // L'adresse vient toujours de la base, jamais de la requête.
  const email2 = String(pharma.email_contact_2 || '').trim();
  const deuxEmails = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email2);
  const destinataire = (n) => (n === 2 && deuxEmails)
    ? { email: email2, titre: String(pharma.email_titre_2 || '').trim() || pharma.nom }
    : { email: pharma.email_contact, titre: String(pharma.email_titre_1 || '').trim() || pharma.nom };

  try {
    // ═══════════════════════════════════════════
    //  1. TRANSMISSION D'ORDONNANCE
    // ═══════════════════════════════════════════
    if (body.action === 'ordonnance') {
      if (quotaDepasse('ord:' + slug, 120)) {
        return json(429, { error: 'Trop de transmissions. Réessayez dans quelques minutes.' });
      }

      const nom      = String(body.patient_nom || '').trim().slice(0, 120);
      const tel      = String(body.patient_tel || '').trim().slice(0, 30);
      const email    = String(body.patient_email || '').trim().slice(0, 160);
      const message  = String(body.message || '').trim().slice(0, 1200);
      const fichiers = Array.isArray(body.fichiers) ? body.fichiers : [];

      if (!nom || !tel) return json(400, { error: 'Nom et téléphone sont obligatoires.' });
      if (!fichiers.length) return json(400, { error: 'Ajoutez au moins une photo de votre ordonnance.' });
      if (fichiers.length > MAX_FICHIERS) return json(400, { error: `Maximum ${MAX_FICHIERS} fichiers.` });

      // Validation des pièces jointes
      const attachments = [];
      for (const f of fichiers) {
        const nomFichier = String(f.name || 'ordonnance.jpg');
        const ext = nomFichier.split('.').pop().toLowerCase();
        if (!EXT_AUTORISEES.includes(ext)) {
          return json(400, { error: `Format non accepté : .${ext}. Utilisez JPG, PNG ou PDF.` });
        }
        const contenu = String(f.content || '').replace(/^data:[^;]+;base64,/, '');
        if (!contenu) return json(400, { error: 'Fichier illisible.' });
        if (contenu.length * 0.75 > MAX_FICHIER) {
          return json(400, { error: 'Photo trop lourde. Réduisez la qualité et réessayez.' });
        }
        attachments.push({ name: nomFichier, content: contenu });
      }

      const dest = destinataire(Number(body.destinataire) === 2 ? 2 : 1);
      const corps = `
        <p>Bonjour, un fichier vient de vous être envoyé !</p>
        <ul style="padding-left:20px;margin:16px 0;">
          ${deuxEmails ? puce('Destinataire choisi par le patient', dest.titre) : ''}
          ${puce("Nom de l'expéditeur", nom)}
          ${puce('Numéro de téléphone', tel)}
          ${email ? puce('Email', email) : ''}
          ${puce('Nom du fichier joint', attachments.map(a => a.name).join(', '))}
        </ul>
        ${message ? `<p><strong>Message du patient :</strong> ${esc(message)}</p>` : ''}
        <p>Vous la trouverez ci-joint en pièce jointe à cet e-mail.</p>
        <p>Bon courage !</p>`;

      await envoyerEmail({
        to: dest.email,
        toName: dest.titre,
        replyTo: email || undefined,
        subject: (body.test ? '[Test] ' : '') + `Ordonnance de : ${nom}`,
        html: gabarit({ corps }),
        attachments,
      });

      // Aucune trace de l'ordonnance n'est conservée : ni en base,
      // ni dans les journaux. Voir la note RGPD du guide.
      // Seul le compteur avance (page + date), et pas pour un envoi de test.
      if (!body.test) await enregistrerEvenement(slug, 'ordonnance');
      return json(200, { ok: true });
    }

    // ═══════════════════════════════════════════
    //  2. NOUVELLE COMMANDE CLICK & COLLECT
    // ═══════════════════════════════════════════
    if (body.action === 'commande') {
      if (quotaDepasse('cmd:' + slug, 200)) {
        return json(429, { error: 'Trop de commandes en peu de temps.' });
      }

      const cmd     = body.commande || {};
      const numero  = String(cmd.numero || '').slice(0, 24);
      const client  = String(cmd.client_nom || '').trim().slice(0, 120);
      const tel     = String(cmd.client_tel || '').trim().slice(0, 30);
      const creneau = String(cmd.creneau || '').slice(0, 60);
      const articles = Array.isArray(cmd.articles) ? cmd.articles.slice(0, 40) : [];
      const total   = Number(cmd.total) || 0;

      if (!numero || !client) return json(400, { error: 'Commande incomplète.' });

      const lignesArticles = articles.map(a =>
        `<li style="margin:6px 0;">${esc(a.nom)} × ${Number(a.qte) || 1} — ${(Number(a.prix) || 0).toFixed(2)} €</li>`
      ).join('');

      const corps = `
        <p>Bonjour, une nouvelle commande vient de vous être passée !</p>
        <ul style="padding-left:20px;margin:16px 0;">
          ${puce('N° de commande', numero)}
          ${puce('Client', client)}
          ${tel ? puce('Numéro de téléphone', tel) : ''}
          ${creneau ? puce('Retrait souhaité', creneau) : ''}
        </ul>
        <p><strong>Articles commandés :</strong></p>
        <ul style="padding-left:20px;margin:8px 0;">
          ${lignesArticles}
        </ul>
        <p><strong>Total : ${total.toFixed(2)} €</strong></p>
        <p>Retrouvez cette commande dans l'onglet Commandes de votre back office pour la marquer comme prête.</p>
        <p>Bon courage !</p>`;

      // Chaque article indique dans le back office l'email qui reçoit ses
      // commandes. La commande part vers chaque email concerné, et vers
      // l'email principal si rien n'est précisé.
      const choix = new Set();
      if (deuxEmails) {
        try {
          const promos = await sb('promos?pharmacie_slug=eq.' + encodeURIComponent(slug) + '&select=*') || [];
          const parId  = new Map(promos.map(p => [String(p.id), p]));
          const parNom = new Map(promos.map(p => [String(p.nom || '').trim().toLowerCase(), p]));
          for (const a of articles) {
            const p = parId.get(String(a.id)) || parNom.get(String(a.nom || '').trim().toLowerCase());
            choix.add(p && Number(p.email_destinataire) === 2 ? 2 : 1);
          }
        } catch (e) { console.error('Destinataires commande :', e.message); }
      }
      if (!choix.size) choix.add(1);

      for (const n of choix) {
        const dest = destinataire(n);
        await envoyerEmail({
          to: dest.email,
          toName: dest.titre,
          subject: `Commande ${numero} — ${client}`,
          html: gabarit({ corps }),
        });
      }

      // ── SMS de confirmation au client ──
      let smsEnvoye = false;
      const numeroClient = normaliserNumero(tel);
      if (SMS_ACTIF && numeroClient && !quotaDepasse('sms:' + slug, SMS_MAX_JOUR)) {
        try {
          await envoyerSMS({
            numero: numeroClient,
            texte: `${pharma.nom} : commande ${numero} bien reçue.`
                 + (creneau ? ` Retrait prévu ${creneau}.` : '')
                 + ` Nous vous préviendrons dès qu'elle est prête.`,
          });
          smsEnvoye = true;
        } catch (e) {
          // Un SMS raté ne doit jamais faire échouer la commande
          console.error('SMS commande :', e.message);
        }
      }

      return json(200, { ok: true, sms: smsEnvoye });
    }

    // ═══════════════════════════════════════════
    //  3. COMMANDE PRÊTE — SMS au client
    // ═══════════════════════════════════════════
    if (body.action === 'statut') {
      const numero = String(body.numero || '').slice(0, 24);
      const tel    = normaliserNumero(body.client_tel);

      if (!SMS_ACTIF) return json(200, { ok: true, sms: false, raison: 'SMS désactivés' });
      if (!tel)       return json(200, { ok: true, sms: false, raison: 'Numéro non mobile' });
      if (quotaDepasse('sms:' + slug, SMS_MAX_JOUR)) {
        return json(200, { ok: true, sms: false, raison: 'Plafond quotidien atteint' });
      }

      await envoyerSMS({
        numero: tel,
        texte: `${pharma.nom} : votre commande ${numero} est prête. `
             + `Vous pouvez venir la retirer.`,
      });
      return json(200, { ok: true, sms: true });
    }

    return json(400, { error: 'Action inconnue' });

  } catch (err) {
    console.error('notify.js', err);
    await alerte(`🚨 <b>ÉCHEC DE NOTIFICATION</b>\n\nPharmacie : ${esc(pharma?.nom)}\n`
      + `Action : ${esc(body.action)}\n<code>${esc(err.message)}</code>`);
    return json(502, { error: "L'envoi a échoué. Réessayez dans un instant." });
  }
};
