import { Clavier } from './clavier.js?v=24';
import { Trackpad } from './trackpad.js?v=24';
import { Tactile } from './tactile.js?v=24';
import { Liaison, Souris, Souci, dejaConnecte, nombreEcrans, seConnecter, seDeconnecter } from './liaison.js?v=24';
import { touche, changerEcran } from './protocole.js?v=24';

const $ = (id) => document.getElementById(id);
const VERSION = '24';
const CLE_LARGEUR = 'steamduo-pleine-largeur';
const CLE_PAYSAGE = 'steamduo-paysage-image';
const CLE_TACTILE = 'steamduo-tactile';
const CLE_CURSEUR = 'steamduo-curseur-direct';
const CLE_POUCES = 'steamduo-alt-tab';
const CLE_RANGEE = 'steamduo-rangee';
const CLE_FOCUS = 'steamduo-focus';
const CLE_COLONNE = 'steamduo-colonne';
const CLE_ETIRER = 'steamduo-etirer';
const CLE_LIBRE = 'steamduo-curseur-libre';
const ANCIENNE_CLE = 'steamduo-decalage-pli';
const installee = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
let pleineLargeur = true;
try { pleineLargeur = localStorage.getItem(CLE_LARGEUR) !== 'non'; } catch { /* stockage refusé */ }
// Tourné, l'iPhone montre l'image en grand, ou le clavier seul si on préfère.
let paysageImage = true, avecClavier = false;
try { paysageImage = localStorage.getItem(CLE_PAYSAGE) !== 'non'; } catch { /* stockage refusé */ }
let stats = null;
// Sunshine repart du premier écran à chaque liaison. On ne rebascule pas tout seul :
// Sunshine 2026.914 peut se bloquer pendant la bascule (LizardByte/Sunshine, PR 6044).
let ecran = 1;
let ecrans = null;   // nombre d'écrans de la Deck, null tant qu'on ne sait pas
let pliChoisi = null, deTravers = false, inverse = false;

// ── Position du pli ─────────────────────────────────────────────
function marges() {
  const s = document.createElement('div');
  s.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.append(s);
  const c = getComputedStyle(s);
  const m = ['Top', 'Right', 'Bottom', 'Left'].map((n) => parseFloat(c[`padding${n}`]) || 0);
  s.remove();
  return m;
}
const segments = () => {
  const s = window.viewport?.segments ?? window.visualViewport?.segments;
  return s?.length ? [...s] : null;
};

// Sur le Duo ouvert, iOS 27.3 renvoie dans screen.* la taille de l'écran extérieur
// et une page trop courte (669 × 869). Dimensions réelles, relevées sur l'appareil :
const ECRANS = { 669: 951, 951: 669 };

/** Hauteur réellement affichable, en points. */
function hauteurReelle() {
  if (!installee) return innerHeight;
  const cotes = [screen.width, screen.height].sort((a, b) => a - b);
  const h = ECRANS[innerWidth] ?? (innerHeight >= innerWidth ? cotes[1] : cotes[0]);
  const manque = h - innerHeight;
  return manque > 0 && manque < 120 ? h : innerHeight;
}

function pliAutomatique() {
  const s = segments();
  if (s?.length === 2 && s[1].top >= s[0].bottom - 1) return (s[0].bottom + s[1].top) / 2;
  // Sur le Duo ouvert, la charnière est à 470,5 et non au milieu (475,5).
  if (innerWidth === 669 && hauteurReelle() === 951) return 470.5;
  return hauteurReelle() / 2;
}

// Position choisie à la main, retenue pour chaque largeur (ouvert, plié, tourné).
const cle = () => `steamduo-pli-${innerWidth}`;
function lirePli() {
  try {
    // Versions 1 à 3 : un décalage par rapport au milieu de la page.
    const ancien = Number(localStorage.getItem(ANCIENNE_CLE));
    if (ancien && innerWidth > 600 && innerHeight > innerWidth) {
      localStorage.setItem(cle(), String(innerHeight / 2 + ancien));
      localStorage.removeItem(ANCIENNE_CLE);
    }
    return Number(localStorage.getItem(cle())) || null;
  } catch { return pliChoisi; }
}
function choisirPli(valeur) {
  pliChoisi = valeur;
  try {
    if (valeur == null) localStorage.removeItem(cle());
    else localStorage.setItem(cle(), String(valeur));
  } catch { /* stockage refusé */ }
  disposer();
}
const pliActuel = () => {
  const h = hauteurReelle();
  return Math.min(h * .75, Math.max(h * .25, lirePli() ?? pliAutomatique()));
};

function disposer() {
  const style = document.documentElement.style;
  style.setProperty('--hauteur', `${hauteurReelle()}px`);
  style.setProperty('--pli', `${pliActuel()}px`);
  // Le bouton « Clavier seul » (ou « Image ») inverse la vue prévue pour cette position.
  // Sans liaison ou Réglages ouverts, la moitié haute doit rester lisible.
  const travers = innerWidth > innerHeight && matchMedia('(pointer: coarse)').matches;
  if (travers !== deTravers) { deTravers = travers; inverse = avecClavier = false; choixEcran(false); }
  const utilisable = liaison.reliee && $('reglages').hidden;
  const seul = (travers && !paysageImage) !== inverse && utilisable;
  const plein = travers && !seul && utilisable;
  if (seul !== document.body.classList.contains('clavier-seul')) {
    toutRelacher();   // les touches changent de place sous les doigts
    document.body.classList.toggle('clavier-seul', seul);
    $('haut').inert = seul;
  }
  const c = document.body.classList;
  if (plein !== c.contains('plein-ecran') || (plein && avecClavier) !== c.contains('avec-clavier')) {
    toutRelacher();
    c.toggle('plein-ecran', plein); c.toggle('avec-clavier', plein && avecClavier);
    $('barre-clavier').textContent = avecClavier ? 'Ranger' : 'Clavier';
    $('barre-clavier').setAttribute('aria-label', avecClavier ? 'Ranger le clavier' : 'Afficher le clavier');
    $('barre-clavier').classList.toggle('ranger', avecClavier);
    epingle = null; menuBarre(false);   // placerBarre la rouvre si besoin
  }
  $('paysage-image').setAttribute('aria-checked', String(paysageImage));
  // Un seul écran : rien à choisir, le bouton mène droit au clavier seul.
  $('ouvrir-ecrans').classList.toggle('ranger', seul);
  $('ouvrir-ecrans').textContent = seul ? 'Image' : ecrans === 1 ? 'Clavier' : 'Écran';
  $('ouvrir-ecrans').setAttribute('aria-label', seul ? 'Image' : ecrans === 1 ? 'Clavier seul' : 'Écran');
  $('barre-ecrans').textContent = ecrans === 1 ? 'Clavier seul' : 'Écran';
  $('haut').classList.toggle('pleine-largeur', pleineLargeur);
  if (plein) placerBarre();
  $('pleine-largeur').setAttribute('aria-checked', String(pleineLargeur));
  if (!$('reglages').hidden) mesurer();
}

/**
 * Les commandes forment une colonne sous le pouce droit, que le point du coin replie ou rouvre.
 * Sur le grand écran, elle reste comme on l'a laissée. En focus et sur un écran bas, où elle
 * cacherait trop l'image, elle s'ouvre à la demande et se referme au toucher. La rangée 1 à 0 va sous l'image :
 * s'il manque un peu de place sur le grand écran, l'image rétrécit d'autant ; iPhone fermé, la
 * rangée se pose sur l'image.
 */
const RANGEE = 48;
let epingle = null;   // la colonne reste-t-elle ouverte quand on touche l'image ?
let colonneOuverte = true;
try { colonneOuverte = localStorage.getItem(CLE_COLONNE) !== 'non'; } catch { /* stockage refusé */ }
function placerBarre() {
  const haut = $('haut'), v = $('video'), h = haut.clientHeight;
  const actif = (c) => !avecClavier && document.body.classList.contains(c);
  const focus = actif('focus'), bord = marges()[2];
  const image = (v.videoHeight || 800) * Math.min(v.clientWidth / (v.videoWidth || 1280), h / (v.videoHeight || 800));
  const manque = actif('rangee') ? RANGEE - (h - image - bord) : 0;
  const reduire = !focus && manque > 0 && h >= 560 && manque < image / 8;
  $('barre').classList.toggle('focus', focus);
  $('barre').classList.toggle('point', !avecClavier);
  const reste = !focus && !avecClavier && h >= 560;
  if (reste !== epingle) { epingle = reste; menuBarre(reste && colonneOuverte); }
  haut.style.setProperty('--reserve', `${reduire ? RANGEE + bord : 0}px`);
  haut.style.setProperty('--rangee-bas', 'calc(4px + env(safe-area-inset-bottom))');
}

function mesurer() {
  const p = pliActuel(), h = hauteurReelle();
  const valeurs = {
    'Version': VERSION,
    'Page': `${innerWidth} × ${innerHeight}`,
    'Marges iOS': marges().join(' / '),
    'Hauteur réelle': String(h),
    'Pli': `${p} (${lirePli() == null ? 'automatique' : 'réglé à la main'})`,
    'Liaison': liaison.reliee ? 'ouverte' : 'fermée',
    'Chemin': stats?.chemin ?? 'inconnu',
    'Image reçue': stats ? `${stats.largeur} × ${stats.hauteur}, ${stats.images} par seconde` : 'aucune',
    'Attente': stats ? `réseau ${stats.reseau} ms, tampon ${stats.tampon} ms` : 'inconnue',
    'Débit': stats?.debit != null ? `${stats.debit.toFixed(1).replace('.', ',')} Mbit/s` : 'inconnu',
    'Coupures': `${liaison.coupures}, image figée ${liaison.figee} s`,
    'Paquets perdus': stats ? String(stats.perdus) : 'inconnu',
    'Ouverte depuis': installee ? 'l’écran d’accueil' : 'le navigateur',
    'Safari': navigator.userAgent.match(/Version\/([\d.]+)/)?.[1] ?? 'inconnu',
  };
  $('mesures').replaceChildren(...Object.entries(valeurs).flatMap(([k, v]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = k; dd.textContent = v;
    return [dt, dd];
  }));
}

let suivi = 0;
function reglages(ouvert) {
  $('reglages').hidden = !ouvert;
  $('repere').hidden = !ouvert;
  disposer();
  clearInterval(suivi);
  if (!ouvert) return;
  let avant = null;
  const lire = async () => {
    stats = await liaison.mesures().catch(() => null);
    const t = performance.now();
    if (stats && avant && stats.recus >= avant.recus) stats.debit = (stats.recus - avant.recus) * 8 / (t - avant.t) / 1000;
    avant = stats && { recus: stats.recus, t };
    mesurer();
  };
  lire(); suivi = setInterval(lire, 1000);
}

// ── Assemblage ──────────────────────────────────────────────────
const souris = new Souris((p) => liaison.envoyer(p), montrerCurseur);
const CLE_ECONOMIE = 'steamduo-economie';
let economie = false;
try { economie = localStorage.getItem(CLE_ECONOMIE) === 'oui'; } catch { /* stockage refusé */ }
// Loin de la maison : environ quatre fois moins de données, et 30 images demandées au lieu de 60.
const qualite = () => (economie ? { images: 30, debit: 3500 } : {});
try { souris.libre = localStorage.getItem(CLE_LIBRE) === 'oui'; } catch { /* stockage refusé */ }

const clavier = new Clavier($('clavier'), ({ code, bas }) => {
  // Un clic ou un geste en attente doit partir avant la touche.
  souris.forcer();
  const parti = liaison.envoyer(touche(code, bas));
  if (bas && parti) {
    const l = clavier.touches.get(code).legende;
    $('trace').hidden = false;
    $('trace').textContent = `Dernière touche envoyée : ${Array.isArray(l) ? l[0] : l.trim() || 'Espace'}`;
  }
}, (liste) => {
  $('etat').textContent = liste.length ? `${liste.join(' + ')} actif` : '';
});

const geste = (e) => {
  // Ctrl ou Maj armés se relâchent après le clic, pas avant.
  souris.recevoir(e, e.type === 'bouton' && !e.bas ? () => clavier.consommer() : undefined);
};
const trackpad = new Trackpad($('trackpad'), { gauche: $('clic-gauche'), droit: $('clic-droit') }, geste);
// L'image se pilote aussi au doigt : comme un trackpad, ou en touchant directement.
const surface = new Trackpad($('surface'), {}, geste);
const tactile = new Tactile($('surface'), surImage, geste);
/** Où se trouve l'image de la Deck sur l'écran, bandes noires exclues. */
function cadreImage() {
  const v = $('video'), r = v.getBoundingClientRect(), l0 = v.videoWidth || 1280, h0 = v.videoHeight || 800;
  const k = Math.min(r.width / l0, r.height / h0), l = l0 * k, h = h0 * k;
  if (getComputedStyle(v).objectFit === 'fill') return { x: r.left, y: r.top, l: r.width, h: r.height, k };
  // En paysage l'image est posée en haut, sinon sur la charnière (style.css, #video).
  const haut = document.body.classList.contains('plein-ecran') ? r.top : r.bottom - h;
  return { x: r.left + (r.width - l) / 2, y: haut, l, h, k };
}
/** Point de l'écran → place dans l'image de la Deck, de 0 à 1. */
function surImage(x, y) {
  const c = cadreImage(), fx = (x - c.x) / c.l, fy = (y - c.y) / c.h;
  const borne = (f) => Math.min(1, Math.max(0, f));
  return { x: borne(fx), y: borne(fy), dedans: fx > -.01 && fx < 1.01 && fy > -.01 && fy < 1.01 };
}
// Alt et Tab restent enfoncés aussi longtemps que le pouce.
const pouces = new Map();   // code → { bouton, pointerId }
function pouce(bouton, code) {
  bouton.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (pouces.has(code)) return;
    try { bouton.setPointerCapture(e.pointerId); } catch { /* déjà levé */ }
    souris.forcer();          // un geste en attente part avant la touche
    pouces.set(code, { bouton, id: e.pointerId });
    bouton.classList.add('enfoncee');
    liaison.envoyer(touche(code, true));
  });
  const lever = (e) => { if (pouces.get(code)?.id === e.pointerId) relacherPouce(code); };
  bouton.addEventListener('pointerup', lever);
  bouton.addEventListener('pointercancel', lever);
}
function relacherPouce(code) {
  pouces.get(code).bouton.classList.remove('enfoncee');
  pouces.delete(code);
  souris.forcer();
  liaison.envoyer(touche(code, false));
}
function relacherPouces() { for (const code of [...pouces.keys()]) relacherPouce(code); }
pouce($('pouce-alt'), 'AltLeft'); pouce($('pouce-tab'), 'Tab');

// Rangée 1 à 0. Ctrl et Ctrl+Maj changent ce qu'elle envoie : tenus, ou allumés d'une tape.
// Ils n'accompagnent que ces douze touches : rien ne reste enfoncé sur la Deck entre deux.
const AVEC = { ctrl: { nom: 'Ctrl', codes: ['ControlLeft'] }, ctrlmaj: { nom: 'Ctrl+Maj', codes: ['ControlLeft', 'ShiftLeft'] } };
const TAPE_MS = 300;
const chiffres = new Map();   // code → { bouton, id, avec }
let tenu = null, allume = null;   // tenu : { mode, id, t, servi }
const mode = () => tenu?.mode ?? allume;
function montrerMode() {
  for (const m of Object.keys(AVEC)) $(`pouce-${m}`).setAttribute('aria-pressed', String(mode() === m));
  for (const b of $('rangee').children) b.dataset.avec = AVEC[mode()]?.nom ?? '';
}
for (const m of Object.keys(AVEC)) {
  const b = $(`pouce-${m}`);
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (tenu) return;
    try { b.setPointerCapture(e.pointerId); } catch { /* déjà levé */ }
    tenu = { mode: m, id: e.pointerId, t: performance.now(), servi: false };
    montrerMode();
  });
  const lever = (e) => {
    if (tenu?.id !== e.pointerId) return;
    if (e.type === 'pointerup' && !tenu.servi && performance.now() - tenu.t < TAPE_MS) allume = allume === m ? null : m;
    tenu = null; montrerMode();
  };
  b.addEventListener('pointerup', lever); b.addEventListener('pointercancel', lever);
}
/** Touches Ctrl et Maj encore utiles à un chiffre enfoncé. */
const accompagnent = (code) => [...chiffres.values()].some((c) => c.avec.includes(code));
function relacherChiffre(code) {
  const c = chiffres.get(code);
  chiffres.delete(code);
  c.bouton.classList.remove('enfoncee');
  liaison.envoyer(touche(code, false));
  for (const a of [...c.avec].reverse()) if (!accompagnent(a)) liaison.envoyer(touche(a, false));
}
for (const n of '1234567890)=') {
  const b = document.createElement('button'), code = { ')': 'Minus', '=': 'Equal' }[n] ?? `Digit${n}`;
  b.type = 'button'; b.textContent = n;
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (chiffres.has(code)) return;
    try { b.setPointerCapture(e.pointerId); } catch { /* déjà levé */ }
    souris.forcer();
    const avec = AVEC[mode()]?.codes ?? [];
    if (tenu) tenu.servi = true;
    for (const a of avec) if (!accompagnent(a)) liaison.envoyer(touche(a, true));
    chiffres.set(code, { bouton: b, id: e.pointerId, avec });
    b.classList.add('enfoncee');
    liaison.envoyer(touche(code, true));
  });
  const lever = (e) => { if (chiffres.get(code)?.id === e.pointerId) relacherChiffre(code); };
  b.addEventListener('pointerup', lever); b.addEventListener('pointercancel', lever);
  $('rangee').append(b);
}
function relacherRangee() { for (const code of [...chiffres.keys()]) relacherChiffre(code); tenu = null; montrerMode(); }

let curseurDirect = true, finCurseur = 0;
try { curseurDirect = localStorage.getItem(CLE_CURSEUR) !== 'non'; } catch { /* stockage refusé */ }
const CURSEUR_MS = 500;   // le temps que l'image de la Deck rattrape le doigt
function montrerCurseur(fx, fy) {
  if (!curseurDirect || !liaison.reliee) return;
  const c = cadreImage(), haut = $('haut').getBoundingClientRect(), s = $('curseur');
  const taille = Math.max(16, 24 * c.k);
  s.style.width = s.style.height = `${taille}px`;
  // La pointe du dessin est à 1/24 du bord.
  s.style.transform = `translate(${c.x - haut.left + fx * c.l - taille / 24}px, ${c.y - haut.top + fy * c.h - taille / 24}px)`;
  s.classList.add('visible');
  clearTimeout(finCurseur);
  finCurseur = setTimeout(() => s.classList.remove('visible'), CURSEUR_MS);
}
function choisirTactile(oui) {
  toutRelacher();
  tactile.actif = oui; surface.actif = !oui;
  $('barre-tactile').setAttribute('aria-pressed', String(oui));
  $('tactile').setAttribute('aria-checked', String(oui));
}

// Aucune touche ne doit rester enfoncée sur la Deck.
const toutRelacher = () => { clavier.toutRelacher(); trackpad.toutRelacher(); surface.toutRelacher(); tactile.toutRelacher(); relacherPouces(); relacherRangee(); souris.forcer(); };
let tactileChoisi = false;
try { tactileChoisi = localStorage.getItem(CLE_TACTILE) === 'oui'; } catch { /* stockage refusé */ }
choisirTactile(tactileChoisi);

// ── Image de la Deck ────────────────────────────────────────────
const video = $('video');
let piste = null, attenteImage = 0;
video.addEventListener('resize', () => disposer());

/** L'accueil ne s'efface qu'une fois une vraie image à l'écran. */
function imageVisible(oui) { $('haut').classList.toggle('en-image', oui); }
/** Dans ce délai, une image doit arriver. On regarde avant de conclure : sur un réseau lent,
    l'image peut précéder l'ouverture de la liaison, ou un signal « mute » être passager. */
function imageAbsente(delai) {
  clearTimeout(attenteImage);
  attenteImage = setTimeout(() => {
    if (!liaison.reliee) return;
    const p = piste;
    attenteImage = setTimeout(() => {
      if (!liaison.reliee || piste !== p) return;
      imageVisible(false);
      montrer('L’image n’arrive pas', 'Le clavier et le trackpad marchent. Regarde si la Deck demande quel écran partager.', true);
    }, 1500);
    guetter();   // une image arrive : elle annule ce message
  }, delai);
}
function recevoirPiste(p) {
  piste = p;
  ecran = 1; marquerEcran();
  video.srcObject = new MediaStream([p]);
  p.addEventListener('mute', () => { if (piste === p) imageAbsente(4000); });
  p.addEventListener('unmute', () => { if (piste === p) guetter(); });
  lire();
}
function guetter() {
  const p = piste;
  video.requestVideoFrameCallback(() => {
    // Bloquée, iOS livre quand même une première image, figée.
    if (piste !== p || !p || video.paused) return;
    clearTimeout(attenteImage);
    imageVisible(true);
  });
}
// iOS refuse la lecture automatique en économie d'énergie : elle attend un geste.
let bloquee = false;
function demanderGeste() {
  clearTimeout(attenteImage); imageVisible(false);
  montrer('Touche l’écran pour afficher l’image', 'L’iPhone la bloque au départ, souvent à cause du mode économie d’énergie.', true, 'Afficher l’image');
}
async function lire() {
  guetter();
  const p = piste;
  try { await video.play(); } catch (e) {
    if (e.name === 'NotAllowedError' && p && piste === p) { bloquee = true; demanderGeste(); }
  }
}
// Le premier geste, où qu'il soit, débloque l'image. play() doit partir pendant le geste.
for (const t of ['touchend', 'click']) document.addEventListener(t, (e) => {
  if (!bloquee || !piste) return;
  e.preventDefault(); e.stopPropagation();
  bloquee = false;
  montrer('Relié à la Deck', 'L’image arrive.'); imageAbsente(8000);
  lire();
}, { capture: true, passive: false });
video.addEventListener('playing', () => { if (piste) guetter(); });
// Appel, Siri… : iOS met la vidéo en pause sans prévenir.
video.addEventListener('pause', () => { if (piste && !document.hidden) lire(); });
function oublierImage() {
  clearTimeout(attenteImage);
  piste = null; bloquee = false; stats = null; video.srcObject = null; imageVisible(false);
}

// L'écran de l'iPhone reste allumé quand on regarde sans toucher.
let veille = null;
async function garderAllume(oui) {
  try {
    if (oui && !veille) veille = await navigator.wakeLock?.request('screen');
    else if (!oui) { await veille?.release(); veille = null; }
  } catch { veille = null; }
}

// ── Liaison avec la Deck ────────────────────────────────────────
function montrer(titre, detail, reessayer = false, bouton = 'Réessayer') {
  $('connexion').hidden = true;
  $('liaison').hidden = false;
  $('titre').textContent = titre;
  $('detail').textContent = detail;
  $('relier').textContent = bouton;
  $('relier').hidden = !reessayer;
  $('trace').hidden = true;
}
function demanderPhrase(erreur = '') {
  $('liaison').hidden = true;
  $('connexion').hidden = false;
  $('erreur').textContent = erreur;
}

const liaison = new Liaison((etat, raison, connexionRequise) => {
  if (etat === 'attente') montrer('Liaison en cours', 'SteamDuo ouvre le bureau de la Deck.');
  else if (etat === 'reliee') {
    // État neuf : on oublie ce qui a été enfoncé avant l'ouverture.
    toutRelacher(); souris.recentrer();
    essais = 0;
    if (bloquee) demanderGeste(); else { montrer('Relié à la Deck', 'L’image arrive.'); imageAbsente(8000); }
    compterEcrans();
    garderAllume(true);
  } else {
    toutRelacher(); oublierImage(); garderAllume(false);
    if (connexionRequise) demanderPhrase(raison); else echec(raison);
  }
  disposer();
}, recevoirPiste);

// Une coupure brève (Wi-Fi, Sunshine qui se relance) se répare toute seule.
const DELAIS = [2, 4, 8];
let essais = 0, minuteur = 0;
function echec(raison) {
  montrer('Pas de liaison', raison, true);
  if (essais >= DELAIS.length || document.hidden) return;
  const s = DELAIS[essais++];
  $('detail').textContent = `${raison} Nouvel essai dans ${s} secondes.`;
  clearTimeout(minuteur);
  minuteur = setTimeout(demarrer, s * 1000);
}

async function demarrer() {
  clearTimeout(minuteur);
  oublierImage();
  montrer('Liaison en cours', 'SteamDuo cherche la Deck.');
  try {
    if (await dejaConnecte()) await liaison.ouvrir(qualite()); else demanderPhrase();
  } catch (e) {
    echec(e instanceof Souci ? e.message : `Erreur inattendue : ${e.message}`);
  }
}

$('connexion').addEventListener('submit', async (e) => {
  e.preventDefault();
  const b = $('connexion').querySelector('button');
  b.disabled = true; $('erreur').textContent = '';
  try {
    await seConnecter($('phrase').value.trim());
    $('phrase').value = ''; $('phrase').blur();
    await liaison.ouvrir(qualite());
  } catch (err) { demanderPhrase(err.message); }
  b.disabled = false;
});
$('relier').addEventListener('click', () => {
  essais = 0; demarrer();
});
$('deconnecter').addEventListener('click', async () => {
  clearTimeout(minuteur);
  toutRelacher(); liaison.fermer(); oublierImage(); garderAllume(false); reglages(false);
  await seDeconnecter();
  demanderPhrase();
});

// App en arrière-plan : on relâche tout et on ferme la session ; elle rouvre au retour.
let endormie = false;
function endormir() {
  toutRelacher();
  if (!$('liaison').hidden) { endormie = true; clearTimeout(minuteur); liaison.fermer(); oublierImage(); garderAllume(false); }
}
function reveiller() { if (endormie) { endormie = false; essais = 0; demarrer(); } }
document.addEventListener('visibilitychange', () => { if (document.hidden) endormir(); else reveiller(); });
addEventListener('pagehide', endormir);
addEventListener('pageshow', reveiller);
addEventListener('blur', toutRelacher);

// Empêche loupe, sélection, zoom et menu contextuel d'iOS.
$('bas').addEventListener('touchstart', (e) => {
  // Sauf Écran et Réglages : bloquer touchstart supprimerait aussi son « click ».
  if (!e.target.closest('#acces')) e.preventDefault();
}, { passive: false });
document.addEventListener('touchmove', (e) => {
  if (!e.target.closest?.('#reglages')) e.preventDefault();
}, { passive: false });
for (const t of ['gesturestart', 'contextmenu', 'dblclick', 'selectstart'])
  document.addEventListener(t, (e) => { if (!e.target.closest?.('input')) e.preventDefault(); });


$('ouvrir-reglages').addEventListener('click', () => { choixEcran(false); reglages(true); });
$('fermer-reglages').addEventListener('click', () => reglages(false));
for (const b of document.querySelectorAll('[data-pas]')) b.addEventListener('click', () => {
  const pas = Number(b.dataset.pas);
  choisirPli(pas ? pliActuel() + pas : null);
});

$('pleine-largeur').addEventListener('click', () => {
  pleineLargeur = !pleineLargeur;
  try { localStorage.setItem(CLE_LARGEUR, pleineLargeur ? 'oui' : 'non'); } catch { /* stockage refusé */ }
  disposer();
});
function choixEcran(ouvert) {
  $('choix-ecran').hidden = !ouvert;
  for (const b of ['ouvrir-ecrans', 'barre-ecrans']) $(b).setAttribute('aria-expanded', String(ouvert));
}
function marquerEcran() {
  for (const b of document.querySelectorAll('[data-ecran]')) b.setAttribute('aria-pressed', String(Number(b.dataset.ecran) === ecran));
}
async function compterEcrans() {
  if (!liaison.reliee || document.hidden) return;
  const n = await nombreEcrans();
  if (n === ecrans) return;
  ecrans = n;
  for (const b of document.querySelectorAll('[data-ecran]')) b.hidden = n != null && Number(b.dataset.ecran) > n;
  $('choix-ecran').style.setProperty('--ecrans', Math.min(3, n ?? 3));
  if (n === 1) choixEcran(false);
  disposer();
}
setInterval(compterEcrans, 5000);   // un écran peut être branché en route
function diffuser(n) {
  toutRelacher();   // le raccourci de Sunshine exige exactement Ctrl + Alt + Maj
  for (const p of changerEcran(n)) liaison.envoyer(p);
}
// La barre reste ouverte : on peut essayer les écrans l'un après l'autre.
for (const b of document.querySelectorAll('[data-ecran]')) b.addEventListener('click', () => {
  ecran = Number(b.dataset.ecran);
  marquerEcran(); diffuser(ecran);
});
const inverser = () => { inverse = !inverse; choixEcran(false); disposer(); };
$('clavier-seul').addEventListener('click', inverser);
$('ouvrir-ecrans').addEventListener('click', () => {
  if (ecrans === 1 || document.body.classList.contains('clavier-seul')) inverser(); else choixEcran($('choix-ecran').hidden);
});
marquerEcran();
$('barre-ecrans').addEventListener('click', () => { if (ecrans === 1) inverser(); else choixEcran($('choix-ecran').hidden); });
$('barre-reglages').addEventListener('click', () => { choixEcran(false); reglages(true); });
$('barre-clavier').addEventListener('click', () => { avecClavier = !avecClavier; choixEcran(false); disposer(); });
const menuBarre = (ouvert) => {
  $('barre').classList.toggle('ouverte', ouvert); $('barre-menu').setAttribute('aria-expanded', String(ouvert));
};
$('barre-menu').addEventListener('click', () => {
  const oui = !$('barre').classList.contains('ouverte');
  choixEcran(false); menuBarre(oui);
  if (!epingle) return;
  colonneOuverte = oui;
  try { localStorage.setItem(CLE_COLONNE, oui ? 'oui' : 'non'); } catch { /* stockage refusé */ }
});
// Un menu ouvert : le premier toucher le referme, sans cliquer sur la Deck.
$('haut').addEventListener('pointerdown', (e) => {
  if (e.target !== $('surface') || ($('choix-ecran').hidden && (epingle || !$('barre').classList.contains('ouverte')))) return;
  e.stopPropagation(); choixEcran(false); if (!epingle) menuBarre(false);
}, true);
function choisirPouces(oui) {
  relacherPouces();
  document.body.classList.toggle('pouces', oui);
  $('pouces').setAttribute('aria-checked', String(oui));
  $('barre-pouces').setAttribute('aria-pressed', String(oui));
}
try { choisirPouces(localStorage.getItem(CLE_POUCES) === 'oui'); } catch { /* stockage refusé */ }
for (const b of ['pouces', 'barre-pouces']) $(b).addEventListener('click', () => {
  const oui = !document.body.classList.contains('pouces');
  choisirPouces(oui);
  try { localStorage.setItem(CLE_POUCES, oui ? 'oui' : 'non'); } catch { /* stockage refusé */ }
});
function choisirRangee(oui) {
  relacherRangee(); allume = null; montrerMode();
  document.body.classList.toggle('rangee', oui);
  $('barre-rangee').setAttribute('aria-pressed', String(oui));
}
try { choisirRangee(localStorage.getItem(CLE_RANGEE) === 'oui'); } catch { /* stockage refusé */ }
function choisirFocus(oui) {
  document.body.classList.toggle('focus', oui);
  $('barre-focus').setAttribute('aria-pressed', String(oui));
}
try { choisirFocus(localStorage.getItem(CLE_FOCUS) === 'oui'); } catch { /* stockage refusé */ }
$('barre-focus').addEventListener('click', () => {
  const oui = !document.body.classList.contains('focus');
  choisirFocus(oui); choixEcran(false); epingle = null; disposer();
  try { localStorage.setItem(CLE_FOCUS, oui ? 'oui' : 'non'); } catch { /* stockage refusé */ }
});
function choisirEtirer(oui) {
  document.body.classList.toggle('etirer', oui);
  $('barre-etirer').setAttribute('aria-pressed', String(oui));
  $('curseur').classList.remove('visible');
}
try { choisirEtirer(localStorage.getItem(CLE_ETIRER) === 'oui'); } catch { /* stockage refusé */ }
$('barre-etirer').addEventListener('click', () => {
  const oui = !document.body.classList.contains('etirer');
  choisirEtirer(oui);
  try { localStorage.setItem(CLE_ETIRER, oui ? 'oui' : 'non'); } catch { /* stockage refusé */ }
});
$('barre-rangee').addEventListener('click', () => {
  const oui = !document.body.classList.contains('rangee');
  choisirRangee(oui); disposer();
  try { localStorage.setItem(CLE_RANGEE, oui ? 'oui' : 'non'); } catch { /* stockage refusé */ }
});
$('curseur-direct').setAttribute('aria-checked', String(curseurDirect));
$('curseur-direct').addEventListener('click', () => {
  curseurDirect = !curseurDirect;
  try { localStorage.setItem(CLE_CURSEUR, curseurDirect ? 'oui' : 'non'); } catch { /* stockage refusé */ }
  $('curseur-direct').setAttribute('aria-checked', String(curseurDirect));
  $('curseur').classList.remove('visible');
});
for (const b of ['tactile', 'barre-tactile']) $(b).addEventListener('click', () => {
  choisirTactile(!tactile.actif);
  try { localStorage.setItem(CLE_TACTILE, tactile.actif ? 'oui' : 'non'); } catch { /* stockage refusé */ }
});
$('paysage-image').addEventListener('click', () => {
  paysageImage = !paysageImage; inverse = false;
  try { localStorage.setItem(CLE_PAYSAGE, paysageImage ? 'oui' : 'non'); } catch { /* stockage refusé */ }
  disposer();
});
$('limiter').addEventListener('click', () => {
  souris.libre = !souris.libre;
  try { localStorage.setItem(CLE_LIBRE, souris.libre ? 'oui' : 'non'); } catch { /* stockage refusé */ }
  $('limiter').setAttribute('aria-checked', String(!souris.libre));
});
$('limiter').setAttribute('aria-checked', String(!souris.libre));
$('economiser').addEventListener('click', () => {
  economie = !economie;
  try { localStorage.setItem(CLE_ECONOMIE, economie ? 'oui' : 'non'); } catch { /* stockage refusé */ }
  $('economiser').setAttribute('aria-checked', String(economie));
  // La qualité se choisit à l'ouverture : on rouvre la session.
  if (liaison.reliee) { toutRelacher(); essais = 0; demarrer(); }
});
$('economiser').setAttribute('aria-checked', String(economie));

// Le trait suit le doigt ; la position est gardée sur l'appareil.
let prise = null;
$('repere').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  try { $('repere').setPointerCapture(e.pointerId); } catch { /* déjà levé */ }
  prise = { id: e.pointerId, y: e.clientY, depart: pliActuel() };
});
$('repere').addEventListener('pointermove', (e) => {
  if (prise?.id !== e.pointerId) return;
  choisirPli(Math.round((prise.depart + e.clientY - prise.y) * 2) / 2);
});
for (const t of ['pointerup', 'pointercancel']) $('repere').addEventListener(t, (e) => {
  if (prise?.id === e.pointerId) prise = null;
});

addEventListener('resize', disposer);
addEventListener('orientationchange', () => setTimeout(disposer, 300));
window.visualViewport?.addEventListener('resize', disposer);
navigator.devicePosture?.addEventListener?.('change', disposer);
disposer();
demarrer();
