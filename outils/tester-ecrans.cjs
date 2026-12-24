// Bascule réelle entre deux écrans : le premier (1280×800) bleu, le second (1920×1080) rouge.
// Usage : node tester-ecrans.cjs https://IP:8443 phrase [captures]
const { chromium } = require('playwright');
const [url, phrase, S = require('os').tmpdir()] = process.argv.slice(2);
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log(v ? 'OK' : 'KO', n, d); };
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 669, height: 951 }, hasTouch: true, isMobile: true, ignoreHTTPSErrors: true, deviceScaleFactor: 2 });
  const p = await c.newPage(); p.setDefaultTimeout(20000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const image = () => p.waitForSelector('#haut.en-image', { state: 'attached' });
  // Attend la couleur voulue au centre de l'image, rend le temps passé.
  const teinte = (nom) => p.evaluate((nom) => new Promise((f) => {
    const t0 = Date.now(), k = document.createElement('canvas'); k.width = k.height = 1; const x = k.getContext('2d', { willReadFrequently: true });
    const t = () => {
      x.drawImage(document.querySelector('#video'), 640, 600, 1, 1, 0, 0, 1, 1); const [r, , bl] = x.getImageData(0, 0, 1, 1).data;
      if (nom === 'rouge' ? r > 150 && bl < 90 : bl > 150 && r < 90) f(Date.now() - t0); else if (Date.now() - t0 > 12000) f(null); else setTimeout(t, 20);
    }; t();
  }), nom);
  await p.goto(url); await p.fill('#phrase', phrase); await p.tap('#connexion button'); await image();
  let t = await teinte('bleu'); ok('départ sur l’écran 1', t !== null);
  await p.tap('#ouvrir-ecrans'); ok('barre ouverte', await p.isVisible('#choix-ecran'));
  await p.tap('[data-ecran="2"]'); t = await teinte('rouge'); ok('passage à l’écran 2', t !== null, `${t} ms`);
  await p.screenshot({ path: S + '/e-ecran2.png' });
  await p.tap('[data-ecran="1"]'); t = await teinte('bleu'); ok('retour à l’écran 1', t !== null, `${t} ms`);
  await p.tap('[data-ecran="2"]'); await teinte('rouge'); await p.tap('#ouvrir-ecrans'); ok('barre fermée', !(await p.isVisible('#choix-ecran')));
  await p.reload(); await image(); await new Promise((r) => setTimeout(r, 2500)); t = await teinte('bleu'); ok('réouverture sans bascule automatique', t !== null && t < 500, `${t} ms`);
  ok('image toujours là, aucune erreur', await p.locator('#haut.en-image').count() === 1 && !errs.length, errs.join());
  await b.close(); process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
