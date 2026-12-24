// Essai de bout en bout : application → serveur SteamDuo → Sunshine → clavier virtuel → texte.
// Usage : node tester-liaison.cjs https://IP:8443 phrase fichier-tapé journal-evdev autorite.crt [captures]
// Le laboratoire (Sunshine + serveur X en disposition fr) est décrit dans docs/03-clavier-et-trackpad.md.
const { chromium } = require('playwright'); const fs = require('fs'), os = require('os');
const { execFileSync } = require('child_process');
const [url, phrase, tape, journal, ca, S = os.tmpdir()] = process.argv.slice(2);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const curseur = () => execFileSync('xdotool', ['getmouselocation']).toString().match(/x:(\d+) y:(\d+)/).slice(1).map(Number);
let ko = 0;
const ok = (n, a, e) => { const g = JSON.stringify(a) === JSON.stringify(e); if (!g) ko++; console.log(g ? 'OK' : 'KO', n, g ? '' : `${JSON.stringify(a)} attendu ${JSON.stringify(e)}`); };
(async () => {
  // Vraie validation du certificat, contre l'autorité installée sur l'iPhone.
  const r = await new Promise((f) => require('https').get(url + '/', { ca: fs.readFileSync(ca) }, f).on('error', (e) => f({ statusCode: e.message, headers: {} })));
  ok('HTTPS reconnu par l’autorité', r.statusCode, 200);
  ok('page non encadrable', r.headers['x-frame-options'], 'DENY');

  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 669, height: 951 }, hasTouch: true, isMobile: true, ignoreHTTPSErrors: true, deviceScaleFactor: 2 });
  const p = await c.newPage(); p.setDefaultTimeout(8000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/401|429/.test(m.text()) && errs.push(m.text()));
  await p.goto(url); await p.waitForSelector('#connexion:not([hidden])');
  await p.screenshot({ path: S + '/l-connexion.png' });
  ok('API fermée sans connexion', await p.evaluate(async () => (await fetch('api/hosts')).status), 401);
  await p.fill('#phrase', 'mauvaise'); await p.tap('#connexion button');
  await p.waitForFunction(() => document.querySelector('#erreur').textContent);
  ok('mauvaise phrase refusée', await p.textContent('#erreur'), 'Phrase de passe incorrecte.');
  await p.fill('#phrase', phrase); await p.tap('#connexion button');
  const relie = () => p.waitForFunction(() => /^(Relié|Pas de)/.test(document.querySelector('#titre').textContent), null, { timeout: 25000 });
  await relie(); ok('liaison', await p.textContent('#titre'), 'Relié à la Deck');
  if (await p.textContent('#titre') !== 'Relié à la Deck') { console.log(await p.textContent('#detail')); process.exit(1); }
  const k = await c.cookies(); ok('cookie', [k[0].secure, k[0].httpOnly, k[0].sameSite], [true, true, 'Strict']);
  await pause(1500);

  const pos = (s) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, s);
  const pts = new Map();
  const ev = (t, id, x, y) => p.evaluate(([t, id, x, y]) => { window.__c ??= {}; const el = t === 'pointerdown' ? (window.__c[id] = document.elementFromPoint(x, y)) : window.__c[id]; el.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'touch' })); }, [t, id, x, y]);
  const bas = (id, x, y) => { pts.set(id, [x, y]); return ev('pointerdown', id, x, y); };
  const va = (id, x, y) => { pts.set(id, [x, y]); return ev('pointermove', id, x, y); };
  const haut = (id) => ev('pointerup', id, ...pts.get(id));
  const T = async (id, code) => bas(id, ...await pos(`[data-code=${code}]`));
  const tapes = async (l) => { for (const x of l.split(' ')) { await T(1, x); await haut(1); } };
  const lu = async (n, attendu) => {
    const avant = lu.n ?? fs.readFileSync(tape).length;
    await tapes('Enter'); await pause(400);
    const tout = fs.readFileSync(tape); lu.n = tout.length;
    ok(n, tout.subarray(avant).toString().replace(/\n$/, ''), attendu);
  };
  const vide = async () => { await tapes('Enter'); await pause(300); lu.n = fs.readFileSync(tape).length; };
  await vide();
  await tapes('KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP'); await lu('rangée A', 'azertyuiop');
  await tapes('KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Backslash'); await lu('rangée Q', 'qsdfghjklmù*');
  await tapes('IntlBackslash KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash'); await lu('rangée W', '<wxcvbn,;:!');
  await tapes('Backquote Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal BracketRight Space KeyQ'); await lu('chiffres et accents', '²&é"\'(-è_çà)=$ a');
  await T(5, 'ShiftLeft'); await tapes('Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal BracketRight Quote Backslash IntlBackslash KeyM Comma Period Slash KeyQ'); await haut(5);
  await lu('Maj', '1234567890°+£%µ>?./§A');
  await T(5, 'AltRight'); await tapes('Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal KeyE BracketRight'); await haut(5);
  // En « fr », ~ et ` sont directes ou mortes selon la version de xkeyboard-config : on ajoute un espace.
  const altgr = fs.readFileSync(tape).length; await tapes('Enter'); await pause(400);
  console.log('   AltGr brut :', JSON.stringify(fs.readFileSync(tape).subarray(lu.n).toString())); lu.n = fs.readFileSync(tape).length;
  await T(5, 'AltRight'); await tapes('Digit3 Digit4 Digit5 Digit6 Digit8 Digit9 Digit0 Minus Equal KeyE'); await haut(5); await lu('AltGr', '#{[|\\^@]}€');
  await tapes('BracketLeft KeyE'); await T(5, 'ShiftLeft'); await tapes('BracketLeft'); await haut(5); await tapes('KeyI'); await lu('touches mortes', 'êï');
  await tapes('ShiftLeft KeyQ KeyQ'); await lu('Maj armée', 'Aa');
  await tapes('CapsLock KeyQ CapsLock KeyQ'); await lu('Verr', 'Aa');
  await tapes('KeyQ KeyW Backspace KeyE'); await lu('Effacer', 'ae');
  await T(1, 'KeyQ'); await T(2, 'KeyS'); await T(3, 'KeyD'); await haut(1); await haut(2); await haut(3); await lu('trois doigts', 'asd');
  await vide(); await T(1, 'KeyQ'); await pause(1200); await haut(1); await tapes('Enter'); await pause(300);
  const rep = fs.readFileSync(tape).subarray(lu.n).toString().trim(); lu.n = fs.readFileSync(tape).length; ok('répétition, puis arrêt', /^a{3,60}$/.test(rep), true);

  // Toutes les touches : une position Linux exacte, appuyée puis relâchée.
  const EV = { Escape: 1, F1: 59, F2: 60, F3: 61, F4: 62, F5: 63, F6: 64, F7: 65, F8: 66, F9: 67, F10: 68, F11: 87, F12: 88, PrintScreen: 99, Tab: 15, Delete: 111, ArrowUp: 103, ArrowDown: 108, ArrowLeft: 105, ArrowRight: 106, ControlLeft: 29, ControlRight: 97, AltLeft: 56, AltRight: 100, MetaLeft: 125, ShiftLeft: 42, ShiftRight: 54 };
  const J = () => fs.readFileSync(journal, 'utf8').trim().split('\n').filter((l) => l.startsWith('1 ')).map((l) => l.slice(2));
  for (const [code, n] of Object.entries(EV)) {
    const d = J().length; await T(1, code); await pause(320); await haut(1); await pause(30);
    const r = J().slice(d); if (JSON.stringify(r) !== JSON.stringify([`${n} 1`, `${n} 0`])) ok(code, r, [`${n} 1`, `${n} 0`]);
  }
  ok(`${Object.keys(EV).length} touches spéciales`, true, true);
  let d = J().length; await T(5, 'ControlLeft'); await T(6, 'AltLeft'); await T(1, 'Delete'); await haut(1); await haut(5); await haut(6); await pause(100);
  ok('Ctrl + Alt + Suppr', J().slice(d), ['29 1', '56 1', '111 1', '111 0', '29 0', '56 0']);

  // Souris
  const [tx, ty] = await pos('#trackpad');
  const glisse = async (dx, dy, n = 10) => { await bas(1, tx, ty); for (let i = 1; i <= n; i++) await va(1, tx + dx * i / n, ty + dy * i / n); await pause(60); await haut(1); await pause(150); };
  await glisse(20, 0); const a = curseur(); await glisse(60, -30); const z = curseur();
  ok('curseur : droite et haut', [z[0] > a[0] + 50, z[1] < a[1] - 25], [true, true]);
  for (let i = 0; i < 6; i++) await glisse(180, 60, 4); ok('curseur retenu au bord', curseur(), [1279, 799]);
  for (let i = 0; i < 6; i++) await glisse(-180, -60, 4); ok('coin opposé', curseur(), [0, 0]);
  d = J().length; await bas(1, tx, ty); await haut(1); await pause(400); ok('tape = clic gauche', J().slice(d), ['272 1', '272 0']);
  d = J().length; await bas(1, tx - 30, ty); await bas(2, tx + 30, ty); await haut(1); await haut(2); await pause(100); ok('deux doigts = clic droit', J().slice(d), ['273 1', '273 0']);
  d = J().length; await bas(9, ...await pos('#clic-gauche')); await glisse(40, 40); await haut(9); await pause(100); ok('glisser-déposer', J().slice(d), ['272 1', '272 0']);
  const mol = () => fs.readFileSync(journal, 'utf8').split('\n').filter((l) => l.startsWith('2 11 ')).reduce((s, l) => s + Number(l.split(' ')[2]), 0);
  const m = mol(); await bas(1, tx - 30, ty); await bas(2, tx + 30, ty); for (let i = 1; i <= 10; i++) { await va(1, tx - 30, ty - i * 5); await va(2, tx + 30, ty - i * 5); } await pause(60); await haut(1); await haut(2); await pause(100);
  ok('défilement vers le bas', mol() - m, -200);
  await p.tap('#ouvrir-reglages'); await p.screenshot({ path: S + '/l-reglages.png' }); await p.tap('#limiter'); await p.tap('#fermer-reglages');
  const l0 = curseur(); await glisse(50, 25); ok('curseur libre', curseur()[0] > l0[0] + 30, true);
  await p.tap('#ouvrir-reglages'); await p.tap('#limiter'); await p.tap('#fermer-reglages');
  await p.screenshot({ path: S + '/l-relie.png' });

  // Rien ne reste enfoncé : app masquée, puis onglet tué net.
  d = J().length; await T(5, 'ShiftLeft'); await T(1, 'KeyQ');
  const masquer = (h) => p.evaluate((h) => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, h);
  await masquer(true); await pause(700); ok('app masquée : tout relâché', J().slice(d).filter((x) => x.endsWith(' 0')).sort(), ['16 0', '42 0']);
  await masquer(false); await relie(); ok('retour : relié de nouveau', await p.textContent('#titre'), 'Relié à la Deck');
  await pause(1500); await vide(); await tapes('KeyQ Digit2'); await lu('tape après retour', 'aé');
  d = J().length; await T(5, 'ControlLeft'); await pause(200); await p.close({ runBeforeUnload: false }); await pause(1000);
  ok('page fermée net : Ctrl relâché', J().slice(d), ['29 1', '29 0']);
  console.log('erreurs', errs, 'échecs', ko); await b.close(); process.exit(ko || errs.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
