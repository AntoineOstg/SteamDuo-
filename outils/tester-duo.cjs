// Reproduit ce que le Duo annonce (iOS 27.3, app installée) : page 669 × 869,
// screen 461 × 678, marges 82 / 34, écran réel 669 × 951, ancien réglage +36.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 669, height: 951 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await c.addInitScript(() => {
    const fixe = (o, k, v) => Object.defineProperty(o, k, { get: () => v, configurable: true });
    fixe(navigator, 'standalone', true); fixe(window, 'innerHeight', 869);
    fixe(screen, 'width', 461); fixe(screen, 'height', 678);
    if (!sessionStorage.vu) { sessionStorage.vu = 1; localStorage.setItem('steamduo-decalage-pli', '36'); }
  });
  const p = await c.newPage(); p.setDefaultTimeout(3000);
  const err = []; p.on('pageerror', (e) => err.push(e.message));
  const s = await c.newCDPSession(p);
  await s.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 82, bottom: 34 } });
  let ko = 0;
  const lire = () => p.evaluate(() => Object.fromEntries(['haut', 'clavier', 'trackpad', 'ouvrir-reglages'].map((i) => {
    const r = document.getElementById(i).getBoundingClientRect(); return [i, [r.top, r.bottom, Math.round(r.height)]];
  })));
  const ok = (n, v) => { if (!v) ko++; console.log(v ? 'OK' : 'KO', n); };
  for (const tour of ['migration', 'relance']) {
    await p.goto('http://127.0.0.1:8123/'); await p.waitForTimeout(200);
    const m = await lire(); console.log(JSON.stringify(m));
    ok(`${tour} : pli gardé à 470.5`, m.haut[1] === 470.5);
    ok(`${tour} : trackpad jusqu'à 945 sur 951`, Math.round(m.trackpad[1]) === 945);
    ok(`${tour} : Réglages au-dessus de la barre d'iOS`, m['ouvrir-reglages'][1] <= 917);
  }
  await p.screenshot({ path: (process.argv[2] || require('os').tmpdir()) + '/duo.png' });
  const image = () => p.evaluate(() => { const r = document.querySelector('.bureau').getBoundingClientRect(); return [r.top, r.bottom, r.width].map(Math.round).join(); });
  console.log('image', await image());
  ok('image sur toute la largeur, posée sur le pli', await image() === '52,471,669');
  await p.tap('#ouvrir-reglages'); await p.screenshot({ path: (process.argv[2] || require('os').tmpdir()) + '/duo-reglages.png' });
  ok('tout le panneau est visible', await p.evaluate(() => { const r = document.getElementById('reglages'); return r.scrollHeight <= r.clientHeight; }));
  await p.tap('#pleine-largeur'); console.log('image', await image());
  ok('option coupée : sous la barre d\'état', Number((await image()).split(',')[0]) >= 82);
  await p.reload(); ok('option retenue', Number((await image()).split(',')[0]) >= 82);
  await p.tap('#ouvrir-reglages'); await p.tap('#pleine-largeur');
  ok('option remise', await image() === '52,471,669');
  await p.tap('[data-pas="0"]');
  ok('automatique = vrai milieu', (await lire()).haut[1] === 475.5);
  ok('aucune erreur', !err.length); if (err.length) console.log(err);
  await b.close(); process.exit(ko ? 1 : 0);
})();
