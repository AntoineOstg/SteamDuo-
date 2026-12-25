// Image tactile et image trackpad, en paysage et droit. Usage : DISPLAY=… node tester-tactile.cjs https://IP:8443 phrase journal-evdev [captures]
const { chromium } = require('playwright'); const fs = require('fs'); const { execSync } = require('child_process');
const [url, phrase, journal, S = require('os').tmpdir()] = process.argv.slice(2);
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log(v ? 'OK' : 'KO', n, d); };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 951, height: 669 }, hasTouch: true, isMobile: true, ignoreHTTPSErrors: true, deviceScaleFactor: 2 });
  const p = await c.newPage(); p.setDefaultTimeout(15000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const lu = async (f, filtre = /^1 /) => { const avant = fs.readFileSync(journal, 'utf8').length; await f(); await pause(500); return fs.readFileSync(journal, 'utf8').slice(avant).split('\n').filter((l) => filtre.test(l)).join(); };
  const curseur = () => execSync('xdotool getmouselocation').toString().match(/\d+/g).slice(0, 2).map(Number);
  const pres = ([x, y], X, Y) => Math.abs(x - X) <= 3 && Math.abs(y - Y) <= 3;
  const cdp = await c.newCDPSession(p); const doigt = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const G = '1 272 1,1 272 0', D = '1 273 1,1 273 0';
  await p.goto(url); await p.fill('#phrase', phrase); await p.tap('#connexion button'); await p.waitForSelector('.plein-ecran .en-image', { state: 'attached' }); await pause(1200);
  const k = 951 / 1280, en = (x, y) => [x * k, y * k];
  const c0 = curseur(); ok('trackpad par défaut : tape sans déplacer', (await lu(() => p.touchscreen.tap(...en(200, 200)))) === G && pres(curseur(), ...c0));
  await p.tap('#barre-tactile'); await p.screenshot({ path: S + '/t-paysage.png' });
  ok('tape = clic à l’endroit touché', (await lu(() => p.touchscreen.tap(...en(900, 600)))) === G && pres(curseur(), 900, 600), curseur().join());
  await p.touchscreen.tap(...en(30, 20)); await pause(400); ok('coin en haut à gauche', pres(curseur(), 30, 20), curseur().join());
  await pause(500); ok('double tape imprécise = double-clic au même point', (await lu(async () => { await p.touchscreen.tap(...en(500, 300)); await pause(60); await p.touchscreen.tap(...en(512, 309)); })) === `${G},${G}` && pres(curseur(), 500, 300), curseur().join());
  ok('appui long = clic droit', (await lu(async () => { await doigt('touchStart', en(700, 400)); await pause(650); await doigt('touchEnd'); })) === D && pres(curseur(), 700, 400));
  ok('deux doigts = clic droit', (await lu(async () => { await doigt('touchStart', en(300, 400)); await doigt('touchStart', en(300, 400), en(400, 400)); await doigt('touchEnd'); })) === D);
  ok('glisser-déposer', (await lu(async () => { await doigt('touchStart', en(200, 500)); for (let i = 1; i <= 10; i++) await doigt('touchMove', en(200 + i * 40, 500)); await doigt('touchEnd'); })) === G && pres(curseur(), 600, 500), curseur().join());
  const m = await lu(async () => { await doigt('touchStart', en(300, 400), en(400, 400)); for (let i = 1; i <= 10; i++) await doigt('touchMove', en(300, 400 - i * 20), en(400, 400 - i * 20)); await doigt('touchEnd'); }, /^[12] /);
  ok('deux doigts = défiler, sans clic', /2 (8|11) /.test(m) && !/^1 |,1 /.test(m), m.slice(0, 60));
  ok('bande noire : rien', (await lu(() => p.touchscreen.tap(100, 640))) === '');
  await p.tap('#barre-ecrans'); ok('menu ouvert : la tape le referme sans cliquer', (await lu(() => p.touchscreen.tap(300, 100))) === '' && !(await p.isVisible('#choix-ecran')));
  await p.tap('#barre-clavier'); await pause(300); { const q = 321.12 / 800; await p.touchscreen.tap(951 / 2 + (800 - 640) * q, 400 * q); await pause(400); } ok('avec le clavier', pres(curseur(), 800, 400), curseur().join()); await p.screenshot({ path: S + '/t-clavier.png' }); await p.tap('#barre-clavier');
  await p.setViewportSize({ width: 669, height: 951 }); await pause(500);
  { const q = 669 / 1280; await p.touchscreen.tap(1000 * q, 470.5 - (800 - 700) * q); await pause(400); ok('iPhone droit', pres(curseur(), 1000, 700), curseur().join()); }
  await p.tap('#ouvrir-reglages'); await p.screenshot({ path: S + '/t-reglages.png' }); await p.tap('#limiter'); await p.tap('#fermer-reglages'); await p.touchscreen.tap(669 / 2, 470.5 - 209); await pause(400); ok('curseur libre : toujours juste', pres(curseur(), 640, 400), curseur().join());
  await p.tap('#ouvrir-reglages'); await p.tap('#limiter'); await p.tap('#fermer-reglages');
  await p.reload(); await p.waitForSelector('#haut.en-image', { state: 'attached' }); ok('choix gardé', await p.getAttribute('#tactile', 'aria-checked') === 'true');
  ok('aucune erreur', !errs.length, errs.join()); await b.close(); process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
