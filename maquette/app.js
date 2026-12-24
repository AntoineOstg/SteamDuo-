import { Clavier } from './clavier.js';
import { Trackpad } from './trackpad.js';
import { Bureau } from './bureau.js';

const $ = (id) => document.getElementById(id);
const CLE = 'steamduo-decalage-pli';
const installee = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
let decalage = 0, ignorerRotation = false, maxDoigts = 0;
try { decalage = Number(localStorage.getItem(CLE)) || 0; } catch { /* stockage refusé */ }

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

function calculerPli() {
  const l = innerWidth, h = innerHeight;
  const s = segments();
  if (s?.length === 2 && s[1].top >= s[0].bottom - 1)
    return { pli: (s[0].bottom + s[1].top) / 2, source: 'Viewport Segments' };
  // iOS ne tourne pas toujours screen.width/height : on prend le bon côté.
  const cotes = [screen.width, screen.height].sort((a, b) => a - b);
  const hEcran = h >= l ? cotes[1] : cotes[0];
  const manque = hEcran - h;
  if (installee && manque >= 0 && manque < 120) {
    // En « black-translucent », la page commence tout en haut de l'écran :
    // s'il manque de la hauteur, c'est en bas. Le pli reste au vrai milieu.
    return { pli: hEcran / 2, source: 'milieu de l’écran' };
  }
  return { pli: h / 2, source: 'milieu de la page' };
}

/** Hauteur d'écran que la page ne couvre pas en bas, dans l'app installée. */
function calculerDebord() {
  const cotes = [screen.width, screen.height].sort((a, b) => a - b);
  const manque = (innerHeight >= innerWidth ? cotes[1] : cotes[0]) - innerHeight;
  return installee && manque > 0 && manque < 120 ? manque : 0;
}

function disposer() {
  document.documentElement.style.setProperty('--debord', `${calculerDebord()}px`);
  const { pli } = calculerPli();
  const p = Math.min(innerHeight * .75, Math.max(innerHeight * .25, pli + decalage));
  document.documentElement.style.setProperty('--pli', `${p}px`);
  const deTravers = innerWidth > innerHeight && matchMedia('(pointer: coarse)').matches;
  $('tourner').hidden = !deTravers || ignorerRotation;
  bureau.ajuster();
  if (!$('reglages').hidden) mesurer();
}

function mesurer() {
  const { pli, source } = calculerPli();
  const p = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pli'));
  const s = segments();
  const t = $('clavier').getBoundingClientRect().width / 15;
  const valeurs = {
    'Version': '3',
    'Page': `${innerWidth} × ${innerHeight}`,
    'Écran': `${screen.width} × ${screen.height}, densité ${devicePixelRatio}`,
    'Marges iOS': marges().join(' / '),
    'Pli': `${p} (${source}, réglage ${decalage > 0 ? '+' : ''}${decalage})`,
    'Moitiés': `${p} et ${innerHeight + calculerDebord() - p}`,
    'Débord en bas': String(calculerDebord()),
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
  decalage = pas ? decalage + pas : 0;
  try { localStorage.setItem(CLE, String(decalage)); } catch { /* stockage refusé */ }
  disposer();
});

// Le trait suit le doigt ; la position est gardée sur l'appareil.
let prise = null;
$('repere').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  try { $('repere').setPointerCapture(e.pointerId); } catch { /* déjà levé */ }
  prise = { id: e.pointerId, y: e.clientY, depart: decalage };
});
$('repere').addEventListener('pointermove', (e) => {
  if (prise?.id !== e.pointerId) return;
  decalage = Math.round(prise.depart + e.clientY - prise.y);
  disposer();
});
for (const t of ['pointerup', 'pointercancel']) $('repere').addEventListener(t, (e) => {
  if (prise?.id !== e.pointerId) return;
  prise = null;
  try { localStorage.setItem(CLE, String(decalage)); } catch { /* stockage refusé */ }
});

addEventListener('resize', disposer);
addEventListener('orientationchange', () => setTimeout(disposer, 300));
window.visualViewport?.addEventListener('resize', disposer);
navigator.devicePosture?.addEventListener?.('change', disposer);
disposer();
