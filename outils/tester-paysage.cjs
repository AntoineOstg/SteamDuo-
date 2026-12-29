// Paysage : image en grand, gestes sur l'image, boutons, clavier, réglage par défaut.
// Usage : node tester-paysage.cjs https://IP:8443 phrase journal-evdev [captures] [faux /sys/class/drm, lu par le serveur]
const { chromium } = require('playwright'); const fs = require('fs');
const [url, phrase, journal, S = require('os').tmpdir(), drm] = process.argv.slice(2);
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log(v ? 'OK' : 'KO', n, d); };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 951, height: 669 }, hasTouch: true, isMobile: true, ignoreHTTPSErrors: true, deviceScaleFactor: 2 });
  const p = await c.newPage(); p.setDefaultTimeout(15000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const classe = (n) => p.evaluate((n) => document.body.classList.contains(n), n);
  const lu = async (f, filtre = /^1 /) => { const avant = fs.readFileSync(journal, 'utf8').length; await f(); await pause(600); return fs.readFileSync(journal, 'utf8').slice(avant).split('\n').filter((l) => filtre.test(l)); };
  const image = () => p.evaluate(() => { const v = document.querySelector('#video'), r = v.getBoundingClientRect(), k = Math.min(r.width / v.videoWidth, r.height / v.videoHeight), l = v.videoWidth * k; return { x: r.left + (r.width - l) / 2, y: r.top, l, h: v.videoHeight * k }; });
  const boite = (s) => p.locator(s).boundingBox();
  const libre = async (s) => { const i = await image(), r = await boite(s); return r.y >= i.y + i.h - 1 || r.x >= i.x + i.l - 1; };
  const colonne = () => p.evaluate(() => { const b = [...document.querySelectorAll('#barre button')].filter((e) => e.offsetWidth && getComputedStyle(e).position !== 'fixed').map((e) => e.getBoundingClientRect()).sort((a, z) => a.top - z.top), t = document.querySelector('#pouce-ctrl').getBoundingClientRect(), bord = t.width ? t.left : innerWidth; return b.length > 5 && b.every((r, i) => r.left === b[0].left && r.height >= 34 && r.top >= 0 && (!i || r.top >= b[i - 1].bottom)) && bord - b[0].right >= 4 && bord - b[0].right <= 12; });
  await p.goto(url); ok('sans liaison : connexion visible', await p.isVisible('#phrase') && !(await classe('plein-ecran')));
  await p.fill('#phrase', phrase); await p.tap('#connexion button'); await p.waitForSelector('.plein-ecran .en-image'); await pause(1200);
  let i = await image(); ok('image sur toute la largeur', Math.round(i.l) === 951 && !(await p.isVisible('#clavier')), JSON.stringify(i));
  ok('boutons en colonne au bord droit', await colonne()); ok('textes sur une ligne, à l’écran', await p.evaluate(() => { const b = document.querySelector('#barre').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && [...document.querySelectorAll('#barre button')].filter((e) => e.offsetWidth).every((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getClientRects().length === 1; }); })); await p.screenshot({ path: S + '/p-image.png' });
  { const q = async () => p.isVisible('#barre-reglages'); await p.tap('#barre-menu'); const a = await q(); await p.touchscreen.tap(400, 300); await p.reload(); await p.waitForSelector('.plein-ecran .en-image', { state: 'attached' }); await pause(800); const b = await q(); await p.tap('#barre-menu'); await p.touchscreen.tap(400, 300); await pause(400); ok('le point replie la colonne, choix gardé, puis la rouvre', !a && !b && await q()); }
  ok('Clavier et Focus en bas de la colonne', await p.evaluate(() => [...document.querySelectorAll('#barre button:not(#barre-menu)')].filter((e) => e.offsetWidth).sort((a, z) => a.getBoundingClientRect().top - z.getBoundingClientRect().top).slice(-2).map((e) => e.id).join()) === 'barre-clavier,barre-focus');
  ok('tape = clic gauche', (await lu(() => p.touchscreen.tap(400, 300))).join() === '1 272 1,1 272 0');
  const cdp = await c.newCDPSession(p); const doigt = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  ok('glisser = curseur', (await lu(async () => { await doigt('touchStart', [300, 300]); for (let k = 1; k < 9; k++) await doigt('touchMove', [300 + k * 10, 300]); await doigt('touchEnd'); }, /^[23] /)).length > 0);
  ok('deux doigts = clic droit', (await lu(async () => { await doigt('touchStart', [300, 300], [380, 300]); await doigt('touchEnd'); })).join() === '1 273 1,1 273 0');
  await p.tap('#barre-ecrans'); ok('choix de l’écran', await p.isVisible('[data-ecran="2"]')); await p.screenshot({ path: S + '/p-ecrans.png' });
  await p.touchscreen.tap(300, 100); ok('toucher l’image referme le choix', !(await p.isVisible('#choix-ecran')));
  await p.tap('#barre-clavier'); await pause(300); i = await image(); const k = await boite('#clavier');
  ok('clavier sous l’image entière', k.y >= i.y + i.h - 1 && k.height > 280, JSON.stringify([i, k])); ok('boutons à côté', await libre('#barre'));
  const a = await p.evaluate(() => { const t = [...document.querySelectorAll('.touche')].find((e) => e.textContent.trim() === 'A').getBoundingClientRect(); return [t.x + t.width / 2, t.y + t.height / 2]; });
  ok('frappe', (await lu(() => p.touchscreen.tap(...a))).join() === '1 16 1,1 16 0'); await p.screenshot({ path: S + '/p-clavier.png' });
  ok('bouton Ranger visible', await p.isVisible('#barre-clavier') && await p.textContent('#barre-clavier') === 'Ranger');
  await p.tap('#barre-clavier'); ok('clavier rangé', !(await p.isVisible('#clavier')));
  await p.tap('#barre-ecrans'); await p.tap('#clavier-seul'); ok('clavier seul', await classe('clavier-seul') && !(await classe('plein-ecran')));
  await p.tap('#ouvrir-ecrans'); ok('retour à l’image', await classe('plein-ecran'));
  await p.tap('#barre-reglages'); ok('Réglages', await p.isVisible('#mesures')); await p.screenshot({ path: S + '/p-reglages.png' });
  await p.tap('#paysage-image'); await p.tap('#fermer-reglages'); ok('option coupée : clavier seul par défaut', await classe('clavier-seul'));
  await p.tap('#ouvrir-reglages'); await p.tap('#paysage-image'); await p.tap('#fermer-reglages'); ok('option remise', await classe('plein-ecran'));
  if (drm) {
    const allumer = (n) => { for (const [i, e] of ['eDP-1', 'DP-4', 'DP-5'].entries()) { fs.mkdirSync(`${drm}/card0-${e}`, { recursive: true }); fs.writeFileSync(`${drm}/card0-${e}/status`, i < n ? 'connected\n' : 'disconnected\n'); fs.writeFileSync(`${drm}/card0-${e}/enabled`, i < n ? 'enabled\n' : 'disabled\n'); } return pause(6000); };
    await allumer(2); await p.tap('#barre-ecrans'); ok('deux écrans : 1 et 2 seulement', await p.isVisible('[data-ecran="2"]') && !(await p.isVisible('[data-ecran="3"]'))); await p.screenshot({ path: S + '/p-deux.png' });
    await allumer(1); ok('un seul écran : aucun choix', !(await p.isVisible('#choix-ecran')) && await p.textContent('#barre-ecrans') === 'Clavier seul'); await p.screenshot({ path: S + '/p-un.png' });
    await p.tap('#barre-ecrans'); ok('un seul écran : clavier seul direct', await classe('clavier-seul')); await p.screenshot({ path: S + '/p-seul.png' }); await p.tap('#ouvrir-ecrans');
    await allumer(3); ok('troisième écran branché en route', await p.textContent('#barre-ecrans') === 'Écran');
  }
  await p.setViewportSize({ width: 678, height: 461 }); await pause(400); await p.screenshot({ path: S + '/p-ferme.png' }); console.log('   Duo fermé :', await p.getAttribute('#barre', 'class'));
  ok('Duo fermé : boutons repliés', await p.isVisible('#barre-menu') && !(await p.isVisible('#barre-clavier')));
  await p.tap('#barre-menu'); await p.screenshot({ path: S + '/p-ferme-menu.png' }); await p.tap('#barre-clavier'); await pause(300); await p.screenshot({ path: S + '/p-ferme-clavier.png' }); ok('Duo fermé : clavier et Ranger', await p.isVisible('#clavier') && await p.textContent('#barre-clavier') === 'Ranger' && await libre('#barre-clavier'));
  await p.setViewportSize({ width: 669, height: 951 }); await pause(400); ok('redressé : vue habituelle', !(await classe('plein-ecran')) && !(await classe('clavier-seul')) && await p.isVisible('#trackpad') && !(await p.isVisible('#barre')));
  ok('aucune erreur', !errs.length, errs.join()); await b.close(); process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
