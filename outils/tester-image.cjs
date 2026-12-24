// Essai de l'image de bout en bout. Même laboratoire que tester-liaison.cjs.
// Usage : node tester-image.cjs https://IP:8443 phrase journal-evdev "commande qui relance le serveur" [captures]
const { chromium } = require('playwright'); const fs = require('fs'); const { execSync } = require('child_process');
const [url, phrase, journal, relancer, S = require('os').tmpdir()] = process.argv.slice(2);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log(v ? 'OK' : 'KO', n, d); };
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 669, height: 951 }, hasTouch: true, isMobile: true, ignoreHTTPSErrors: true, deviceScaleFactor: 2 });
  const p = await c.newPage(); p.setDefaultTimeout(8000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(url); await p.fill('#phrase', phrase); await p.tap('#connexion button');
  const visible = (t = 25000) => p.waitForSelector('#haut.en-image', { timeout: t, state: 'attached' });
  const boite = () => p.evaluate(() => {
    const v = document.querySelector('#video'), r = v.getBoundingClientRect(), k = Math.min(r.width / v.videoWidth, r.height / v.videoHeight);
    return { video: [v.videoWidth, v.videoHeight], image: [v.videoWidth * k, v.videoHeight * k].map(Math.round), bas: r.bottom, haut: Math.round(r.bottom - v.videoHeight * k) };
  });
  // Couleur du fond du bureau, en bas à droite de l'image reçue.
  await p.evaluate(() => { window.couleur = () => { const k = document.createElement('canvas'); k.width = k.height = 1; const x = k.getContext('2d'); x.drawImage(document.querySelector('#video'), 1200, 740, 1, 1, 0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3); }; });
  execSync('xsetroot -solid "#0000ff"');
  await visible(); await pause(1500);
  const g = await boite(); ok('image 1280 × 800', g.video.join() === '1280,800', JSON.stringify(g));
  ok('toute la largeur, posée sur la charnière', g.image[0] === 669 && g.bas === 470.5);
  const teinte = await p.evaluate(() => couleur()); ok('couleur du bureau', teinte[2] > 200 && teinte[0] < 60, teinte.join());
  await p.screenshot({ path: S + '/i-image.png' });
  const delais = [];
  for (let i = 0; i < 8; i++) {
    const rouge = i % 2 === 0;
    const vu = p.evaluate((rouge) => new Promise((f) => { const t = () => { const [r, , b] = couleur(); if (rouge ? r > 150 && b < 100 : b > 150 && r < 100) f(Date.now()); else setTimeout(t, 2); }; t(); }), rouge);
    await pause(200); const t0 = Date.now(); execSync(`xsetroot -solid "${rouge ? '#ff0000' : '#0000ff'}"`); delais.push(await vu - t0);
  }
  ok('délai écran → image', delais.every((d) => d < 400), delais.join(' ') + ' ms');
  await p.tap('#ouvrir-reglages'); await pause(1300); await p.screenshot({ path: S + '/i-reglages.png' });
  console.log('  ', (await p.textContent('#mesures')).replace(/\s+/g, ' '));
  const avant = fs.readFileSync(journal, 'utf8').length; await p.tap('#fermer-reglages'); await p.tap('#ouvrir-ecrans'); await p.tap('[data-ecran="1"]'); await pause(1500); await p.tap('#ouvrir-ecrans'); await p.tap('#ouvrir-reglages');
  const touches = fs.readFileSync(journal, 'utf8').slice(avant).split('\n').filter((l) => /^1 /.test(l));
  ok('changement d’écran : F1 gardé par Sunshine, rien d’enfoncé', !touches.some((l) => l.startsWith('1 59')) && touches.length === 6, touches.join(' | '));
  ok('image toujours là', await p.locator('#haut.en-image').count() === 1);
  await p.tap('#pleine-largeur'); ok('option coupée', await p.locator('#haut.pleine-largeur').count() === 0);
  await p.tap('#pleine-largeur'); await p.tap('#fermer-reglages');
  execSync(relancer.replace('RELANCE', 'arret')); await p.waitForSelector('#haut:not(.en-image)', { timeout: 25000, state: 'attached' }); await pause(300);
  await p.screenshot({ path: S + '/i-coupure.png' }); console.log('  ', await p.textContent('#titre'), '/', await p.textContent('#detail'));
  execSync(relancer.replace('RELANCE', 'marche')); await visible(30000); ok('reprise automatique après coupure', true);
  ok('aucune erreur', !errs.length, errs.join()); await b.close(); process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
