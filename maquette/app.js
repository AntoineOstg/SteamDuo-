import { Clavier } from './clavier.js?v=5';
import { Trackpad } from './trackpad.js?v=5';
import { Bureau } from './bureau.js?v=5';

const $ = (id) => document.getElementById(id);
const VERSION = '5';
const CLE_LARGEUR = 'steamduo-pleine-largeur';
const ANCIENNE_CLE = 'steamduo-decalage-pli';
const installee = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
let pleineLargeur = true;
try { pleineLargeur = localStorage.getItem(CLE_LARGEUR) !== 'non'; } catch { /* stockage refusé */ }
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
  $('haut').classList.toggle('pleine-largeur', pleineLargeur);
  $('pleine-largeur').setAttribute('aria-checked', String(pleineLargeur));
  bureau.ajuster();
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
    'Image de la Deck': `${Math.round(bureau.echelle * 100)} % de sa taille`,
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
const bureau = new Bureau($('ecran'));
let repetition = null, noms = [];

function finRepetition() { clearTimeout(repetition?.minuteur); repetition = null; }

const clavier = new Clavier($('clavier'), ({ code, bas }) => {
  const touche = clavier.touches.get(code);
  if (touche.options.modificateur) return;
  if (!bas) { if (repetition?.code === code) finRepetition(); return; }
  finRepetition();
  const jouer = () => {
    const a = (c) => clavier.actif(c);
    const ctrl = a('ControlLeft') || a('ControlRight');
    bureau.touche(touche, {
      maj: a('ShiftLeft') || a('ShiftRight'), altgr: a('AltRight'), verr: clavier.verr,
      raccourci: ctrl || a('AltLeft') || a('MetaLeft'), combi: noms.join(' + '),
    });
  };
  jouer();
  if (code === 'CapsLock' || code === 'Escape') return;
  const repeter = () => { jouer(); repetition.minuteur = setTimeout(repeter, 40); };
  repetition = { code, minuteur: setTimeout(repeter, 450) };
}, (liste) => {
  noms = liste;
  $('etat').textContent = liste.length ? `${liste.join(' + ')} actif` : 'Maquette, non reliée à la Deck';
  $('etat').classList.toggle('actif', liste.length > 0);
});


const trackpad = new Trackpad($('trackpad'),
  { gauche: $('clic-gauche'), droit: $('clic-droit') },
  (e) => {
    bureau.souris(e);
    if (e.type === 'bouton' && !e.bas) clavier.consommer();
  });

const toutRelacher = () => { finRepetition(); clavier.toutRelacher(); trackpad.toutRelacher(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) toutRelacher(); });
addEventListener('pagehide', toutRelacher);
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
  document.addEventListener(t, (e) => e.preventDefault());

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

$('pleine-largeur').addEventListener('click', () => {
  pleineLargeur = !pleineLargeur;
  try { localStorage.setItem(CLE_LARGEUR, pleineLargeur ? 'oui' : 'non'); } catch { /* stockage refusé */ }
  disposer();
});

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
