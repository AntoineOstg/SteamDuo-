// Clavier seul : bouton, rotation, frappe, retour à l'image, perte de liaison.
// Usage : node tester-clavier-seul.cjs https://IP:8443 phrase journal-evdev [captures]
const { chromium } = require('playwright'); const fs = require('fs');
const [url, phrase, journal, S = require('os').tmpdir()] = process.argv.slice(2);
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log(v ? 'OK' : 'KO', n, d); };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 669, height: 951 }, hasTouch: true, isMobile: true, ignoreHTTPSErrors: true, deviceScaleFactor: 2 });
  const p = await c.newPage(); p.setDefaultTimeout(15000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const seul = () => p.evaluate(() => document.body.classList.contains('clavier-seul'));
  const zones = () => p.evaluate(() => Object.fromEntries(['clavier', 'trackpad', 'ouvrir-reglages'].map((i) => { const r = document.getElementById(i).getBoundingClientRect(); return [i, [r.left, r.top, r.width, r.height].map(Math.round)]; })));
  // Appuie sur la touche dont le centre est à (colonne, rang) en fractions du clavier.
  const lettreA = async () => {
    const avant = fs.readFileSync(journal, 'utf8').length;
    const r = await p.evaluate(() => { const t = [...document.querySelectorAll('.touche')].find((e) => e.textContent.trim() === 'A').getBoundingClientRect(); return [t.x + t.width / 2, t.y + t.height / 2]; });
    await p.touchscreen.tap(...r); await pause(400);
    return fs.readFileSync(journal, 'utf8').slice(avant).split('\n').filter((l) => /^1 /.test(l)).join(' | ');
  };
  await p.addInitScript(() => localStorage.setItem('steamduo-paysage-image', 'non'));   // l'image en grand est le choix par défaut
  await p.goto(url); await p.fill('#phrase', phrase);
  await p.setViewportSize({ width: 951, height: 669 }); await pause(300);
  ok('paysage sans liaison : connexion visible', !(await seul()) && await p.isVisible('#phrase'));
  await p.tap('#connexion button'); await p.waitForSelector('.clavier-seul'); await pause(1500);
  let z = await zones(); ok('paysage : clavier seul automatique', z.clavier[1] < 20 && z.clavier[2] > 930 && z.clavier[3] > 400, JSON.stringify(z));
  ok('frappe en paysage', (await lettreA()) === '1 16 1 | 1 16 0');
  await p.screenshot({ path: S + '/k-paysage.png' });
  await p.tap('#ouvrir-reglages'); ok('Réglages lisibles', !(await seul()) && await p.isVisible('#mesures')); await p.screenshot({ path: S + '/k-reglages.png' });
  await p.tap('#fermer-reglages'); ok('retour au clavier seul', await seul());
  await p.tap('#ouvrir-ecrans'); ok('bouton Image', !(await seul()) && await p.locator('#haut.en-image').count() === 1);
  await p.setViewportSize({ width: 669, height: 951 }); await pause(300); ok('redressé : image', !(await seul()));
  await p.tap('#ouvrir-ecrans'); await p.screenshot({ path: S + '/k-barre.png' }); await p.tap('#clavier-seul'); ok('bouton Clavier seul', await seul());
  ok('frappe en portrait', (await lettreA()) === '1 16 1 | 1 16 0'); await p.screenshot({ path: S + '/k-portrait.png' });
  await p.tap('#ouvrir-ecrans'); ok('retour à l’image', !(await seul()) && await p.locator('#haut.en-image').count() === 1);
  await p.setViewportSize({ width: 678, height: 461 }); await pause(300); z = await zones(); ok('Duo fermé, paysage', await seul() && z.clavier[3] > 270 && z['ouvrir-reglages'][1] + z['ouvrir-reglages'][3] <= 461, JSON.stringify(z));
  await p.screenshot({ path: S + '/k-ferme.png' });
  ok('aucune erreur', !errs.length, errs.join()); await b.close(); process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
