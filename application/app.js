import { Clavier } from './clavier.js?v=6';
import { Trackpad } from './trackpad.js?v=6';
import { Liaison, Souris, Souci, dejaConnecte, seConnecter, seDeconnecter } from './liaison.js?v=6';
import { touche } from './protocole.js?v=6';

const $ = (id) => document.getElementById(id);
const VERSION = '6';
const CLE_LIBRE = 'steamduo-curseur-libre';
const ANCIENNE_CLE = 'steamduo-decalage-pli';
const installee = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
let pliChoisi = null, ignorerRotation = false, maxDoigts = 0;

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
  const deTravers = innerWidth > innerHeight && matchMedia('(pointer: coarse)').matches;
  $('tourner').hidden = !deTravers || ignorerRotation;
  if (!$('reglages').hidden) mesurer();
}

function mesurer() {
  const p = pliActuel(), h = hauteurReelle();
  const s = segments();
  const t = $('clavier').getBoundingClientRect().width / 15;
  const valeurs = {
    'Version': VERSION,
    'Page': `${innerWidth} × ${innerHeight}`,
    'Écran': `${screen.width} × ${screen.height}, densité ${devicePixelRatio}`,
    'Marges iOS': marges().join(' / '),
    'Hauteur réelle': String(h),
    'Pli': `${p} (${lirePli() == null ? 'automatique' : 'réglé à la main'})`,
    'Moitiés': `${p} et ${h - p}`,
    'Touche': `${t.toFixed(1)} de large`,
    'Liaison': liaison.reliee ? 'ouverte' : 'fermée',
    'Doigts en même temps': String(maxDoigts),
    'Ouverte depuis': installee ? 'l’écran d’accueil' : 'le navigateur',
    'Safari': navigator.userAgent.match(/Version\/([\d.]+)/)?.[1] ?? 'inconnu',
    'Segments': s ? s.map((r) => `${r.width}×${r.height}`).join(' + ') : 'non disponible',
    'Posture': navigator.devicePosture?.type ?? 'non disponible',
  };
  $('mesures').replaceChildren(...Object.entries(valeurs).flatMap(([k, v]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = k; dd.textContent = v;
    return [dt, dd];
  }));
}

function reglages(ouvert) {
  $('reglages').hidden = !ouvert;
  $('repere').hidden = !ouvert;
  if (ouvert) mesurer();
}

// ── Assemblage ──────────────────────────────────────────────────
const souris = new Souris((p) => liaison.envoyer(p));
try { souris.libre = localStorage.getItem(CLE_LIBRE) === 'oui'; } catch { /* stockage refusé */ }

const clavier = new Clavier($('clavier'), ({ code, bas }) => {
  // Un clic ou un geste en attente doit partir avant la touche.
  souris.vider();
  const parti = liaison.envoyer(touche(code, bas));
  if (bas && parti) {
    const l = clavier.touches.get(code).legende;
    $('trace').hidden = false;
    $('trace').textContent = `Dernière touche envoyée : ${Array.isArray(l) ? l[0] : l.trim() || 'Espace'}`;
  }
}, (liste) => {
  $('etat').textContent = liste.length ? `${liste.join(' + ')} actif` : '';
});

const trackpad = new Trackpad($('trackpad'),
  { gauche: $('clic-gauche'), droit: $('clic-droit') },
  (e) => {
    souris.recevoir(e);
    if (e.type === 'bouton' && !e.bas) clavier.consommer();
  });

// Aucune touche ne doit rester enfoncée sur la Deck.
const toutRelacher = () => { clavier.toutRelacher(); trackpad.toutRelacher(); };

// ── Liaison avec la Deck ────────────────────────────────────────
function montrer(titre, detail, reessayer = false) {
  $('connexion').hidden = true;
  $('liaison').hidden = false;
  $('titre').textContent = titre;
  $('detail').textContent = detail;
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
    montrer('Relié à la Deck', 'Tape et regarde l’écran de la Deck. Son image s’affichera ici à l’étape 4.');
  } else {
    toutRelacher();
    if (connexionRequise) demanderPhrase(raison); else montrer('Pas de liaison', raison, true);
  }
});

async function demarrer() {
  montrer('Liaison en cours', 'SteamDuo cherche la Deck.');
  try {
    if (await dejaConnecte()) await liaison.ouvrir(); else demanderPhrase();
  } catch (e) {
    montrer('Pas de liaison', e instanceof Souci ? e.message : `Erreur inattendue : ${e.message}`, true);
  }
}

$('connexion').addEventListener('submit', async (e) => {
  e.preventDefault();
  const b = $('connexion').querySelector('button');
  b.disabled = true; $('erreur').textContent = '';
  try {
    await seConnecter($('phrase').value.trim());
    $('phrase').value = ''; $('phrase').blur();
    await liaison.ouvrir();
  } catch (err) { demanderPhrase(err.message); }
  b.disabled = false;
});
$('relier').addEventListener('click', demarrer);
$('deconnecter').addEventListener('click', async () => {
  toutRelacher(); liaison.fermer(); reglages(false);
  await seDeconnecter();
  demanderPhrase();
});

// App en arrière-plan : on relâche tout et on ferme la session ; elle rouvre au retour.
let endormie = false;
function endormir() {
  toutRelacher();
  if (!$('liaison').hidden) { endormie = true; liaison.fermer(); }
}
function reveiller() { if (endormie) { endormie = false; demarrer(); } }
document.addEventListener('visibilitychange', () => { if (document.hidden) endormir(); else reveiller(); });
addEventListener('pagehide', endormir);
addEventListener('pageshow', reveiller);
addEventListener('blur', toutRelacher);

// Empêche loupe, sélection, zoom et menu contextuel d'iOS.
$('bas').addEventListener('touchstart', (e) => {
  // Sauf Réglages : bloquer touchstart supprimerait aussi son « click ».
  if (!e.target.closest('#ouvrir-reglages')) e.preventDefault();
}, { passive: false });
document.addEventListener('touchmove', (e) => {
  if (!e.target.closest?.('#reglages')) e.preventDefault();
}, { passive: false });
for (const t of ['gesturestart', 'contextmenu', 'dblclick', 'selectstart'])
  document.addEventListener(t, (e) => { if (!e.target.closest?.('input')) e.preventDefault(); });

const doigts = new Set();
addEventListener('pointerdown', (e) => {
  doigts.add(e.pointerId);
  maxDoigts = Math.max(maxDoigts, doigts.size);
  if (!$('reglages').hidden) mesurer();
}, true);
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => doigts.delete(e.pointerId), true);

$('ouvrir-reglages').addEventListener('click', () => reglages(true));
$('fermer-reglages').addEventListener('click', () => reglages(false));
$('ignorer-rotation').addEventListener('click', () => { ignorerRotation = true; disposer(); });
for (const b of document.querySelectorAll('[data-pas]')) b.addEventListener('click', () => {
  const pas = Number(b.dataset.pas);
  choisirPli(pas ? pliActuel() + pas : null);
});

$('limiter').addEventListener('click', () => {
  souris.libre = !souris.libre;
  try { localStorage.setItem(CLE_LIBRE, souris.libre ? 'oui' : 'non'); } catch { /* stockage refusé */ }
  $('limiter').setAttribute('aria-checked', String(!souris.libre));
});
$('limiter').setAttribute('aria-checked', String(!souris.libre));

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
