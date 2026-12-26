// Curseur dessiné par l'app : immédiat, au bon endroit, effacé à l'arrêt. Usage : DISPLAY=… node tester-curseur.cjs https://IP:8443 phrase journal [captures]
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const [url, phrase, , S = require('os').tmpdir()] = process.argv.slice(2);
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log(v ? 'OK' : 'KO', n, d); };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 669, height: 951 }, hasTouch: true, isMobile: true, ignoreHTTPSErrors: true, deviceScaleFactor: 2 });
  const p = await c.newPage(); p.setDefaultTimeout(15000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const cdp = await c.newCDPSession(p); const doigt = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  // Pointe du curseur de l'app, en points de la Deck.
  const app = () => p.evaluate(() => { const s = document.querySelector('#curseur'), r = s.getBoundingClientRect(), v = document.querySelector('#video').getBoundingClientRect(); const plein = document.body.classList.contains('plein-ecran'), k = Math.min(v.width / 1280, v.height / 800), t = r.width / 24; return { vu: getComputedStyle(s).opacity === '1', x: Math.round((r.left + t - v.left - (v.width - 1280 * k) / 2) / k), y: Math.round((r.top + t - (plein ? v.top : v.bottom - 800 * k)) / k) }; });
  const deck = () => execSync('xdotool getmouselocation').toString().match(/\d+/g).slice(0, 2).map(Number);
  const colle = (a, d) => Math.abs(a.x - d[0]) <= 2 && Math.abs(a.y - d[1]) <= 2;
  const glisser = async (x, y, n, dx, dy) => { await doigt('touchStart', [x, y]); for (let i = 1; i <= n; i++) { await doigt('touchMove', [x + i * dx, y + i * dy]); await pause(16); } };
  await p.goto(url); await p.fill('#phrase', phrase); await p.tap('#connexion button'); await p.waitForSelector('#haut.en-image', { state: 'attached' }); await pause(1200);
  ok('rien au repos', !(await app()).vu);
  await glisser(300, 850, 15, 6, -3); let a = await app(); ok('visible pendant le geste', a.vu, JSON.stringify(a)); await p.screenshot({ path: S + '/c-droit.png' });
  await pause(200); a = await app(); ok('au même endroit que celui de la Deck', colle(a, deck()), `${a.x},${a.y} / ${deck()}`);
  await doigt('touchEnd'); await pause(800); ok('effacé à l’arrêt', !(await app()).vu);
  // Retard : du mouvement du doigt au changement affiché, app et image.
  const retard = await p.evaluate(async () => { const s = document.querySelector('#curseur'), z = document.querySelector('#trackpad'), d = []; const e = (t, x) => z.dispatchEvent(new PointerEvent(t, { pointerId: 77, clientX: x, clientY: 850, bubbles: true, pointerType: 'touch' })); e('pointerdown', 270); e('pointermove', 300); await new Promise((r) => setTimeout(r, 60)); for (let i = 1; i < 11; i++) { const avant = s.style.transform, t = performance.now(); e('pointermove', 300 + i * 8); while (s.style.transform === avant) await new Promise((r) => setTimeout(r)); d.push(performance.now() - t); await new Promise((r) => setTimeout(r, 30)); } e('pointerup', 380); return Math.max(...d); });
  ok('retard ajouté par l’app', retard < 8, `${retard.toFixed(1)} ms au pire`);
  await glisser(300, 850, 40, 8, 0); await doigt('touchEnd'); await glisser(200, 850, 40, 9, 0); await pause(200); a = await app(); ok('arrêté au bord comme sur la Deck', a.x >= 1278 && deck()[0] >= 1278, `${a.x} / ${deck()}`); await doigt('touchEnd');
  await p.setViewportSize({ width: 951, height: 669 }); await pause(500); await glisser(600, 300, 15, -10, 5); await pause(200); a = await app(); ok('paysage', a.vu && colle(a, deck()), `${a.x},${a.y} / ${deck()}`); await p.screenshot({ path: S + '/c-paysage.png' }); await doigt('touchEnd');
  await p.tap('#barre-clavier'); await pause(300); await glisser(500, 150, 10, 5, 5); await pause(200); a = await app(); ok('avec le clavier', a.vu && colle(a, deck()), `${a.x},${a.y} / ${deck()}`); await doigt('touchEnd'); await p.tap('#barre-clavier');
  await p.tap('#barre-tactile'); await p.touchscreen.tap(300, 200); await pause(150); a = await app(); ok('tactile', a.vu && colle(a, deck()), `${a.x},${a.y} / ${deck()}`);
  await p.tap('#barre-tactile'); await pause(700); await doigt('touchStart', [300, 200], [400, 200]); for (let i = 0; i < 8; i++) await doigt('touchMove', [300, 200 + i * 10], [400, 200 + i * 10]); ok('pas affiché en défilant', !(await app()).vu); await doigt('touchEnd');
  await p.tap('#barre-reglages'); await p.tap('#curseur-direct'); await p.tap('#fermer-reglages'); await glisser(300, 200, 5, 5, 0); ok('option coupée', !(await app()).vu); await doigt('touchEnd');
  ok('aucune erreur', !errs.length, errs.join()); await b.close(); process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
