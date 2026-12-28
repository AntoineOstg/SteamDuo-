// Boutons Alt et Tab en paysage. Usage : node tester-pouces.cjs https://IP:8443 phrase journal-evdev [captures]
const { chromium } = require('playwright'); const fs = require('fs');
const [url, phrase, journal, S = require('os').tmpdir()] = process.argv.slice(2);
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log(v ? 'OK' : 'KO', n, d); };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 951, height: 669 }, hasTouch: true, isMobile: true, ignoreHTTPSErrors: true, deviceScaleFactor: 2 });
  const p = await c.newPage(); p.setDefaultTimeout(15000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  // touchEnd reçoit les doigts qui se lèvent (aucun : tous).
  const cdp = await c.newCDPSession(p); const doigt = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const lu = async (f) => { const avant = fs.readFileSync(journal, 'utf8').length; await f(); await pause(400); return fs.readFileSync(journal, 'utf8').slice(avant).split('\n').filter((l) => /^1 /.test(l)).map((l) => l.slice(2)).join(); };
  const suite = async (n, f, attendu) => { const v = await lu(f); ok(n, v === attendu, v === attendu ? '' : v); };
  const centre = async (s) => { const r = await p.locator(s).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const vus = () => p.isVisible('#pouce-alt');
  const chevauche = () => p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), b = r('#barre'); return ['#pouce-alt', '#pouce-tab'].some((s) => { const q = r(s); return q.left < b.right && q.right > b.left && q.top < b.bottom && q.bottom > b.top; }); });
  await p.goto(url); await p.fill('#phrase', phrase); await p.tap('#connexion button'); await p.waitForSelector('.plein-ecran .en-image', { state: 'attached' }); await pause(1200);
  ok('absents par défaut', !(await vus())); await p.tap('#barre-pouces'); ok('affichés par le bouton', await vus());
  const alt = await centre('#pouce-alt'), tab = await centre('#pouce-tab'); ok('Alt à gauche en bas, Tab à droite au milieu', alt[0] < 80 && alt[1] / 669 > .6 && tab[0] > 870 && Math.abs(tab[1] / 669 - .5) < .02, `${alt} / ${tab}`); await p.screenshot({ path: S + '/a-ouvert.png' });
  const A = [...alt, 0], T = [...tab, 1];
  await suite('Alt tenu, Tab deux fois', async () => { await doigt('touchStart', A); await pause(60); for (let i = 0; i < 2; i++) { await doigt('touchStart', A, T); await pause(60); await doigt('touchEnd', T); await pause(60); } await p.screenshot({ path: S + '/a-tenu.png' }); await doigt('touchEnd'); }, '56 1,15 1,15 0,15 1,15 0,56 0');
  await suite('Tab seul', () => p.touchscreen.tap(...tab), '15 1,15 0');
  await suite('Alt tenu et clic sur l’image', async () => { await doigt('touchStart', A); await doigt('touchStart', A, [450, 300, 2]); await pause(40); await doigt('touchEnd', [450, 300, 2]); await pause(500); await doigt('touchEnd'); }, '56 1,272 1,272 0,56 0');
  await suite('rotation pendant l’appui : Alt relâché', async () => { await doigt('touchStart', A); await pause(60); await p.setViewportSize({ width: 669, height: 951 }); await pause(300); }, '56 1,56 0'); await doigt('touchEnd').catch(() => {});
  ok('iPhone droit : absents', !(await vus())); await p.setViewportSize({ width: 951, height: 669 }); await pause(400);
  await p.tap('#barre-clavier'); ok('avec le clavier : absents', !(await vus())); await p.tap('#barre-clavier');
  for (const [w, h] of [[678, 461], [852, 393], [932, 430]]) { await p.setViewportSize({ width: w, height: h }); await pause(400); if (!(await p.isVisible('#barre-reglages'))) await p.tap('#barre-menu'); ok(`${w} × ${h} : rien ne se chevauche`, await vus() && !(await chevauche()), await p.getAttribute('#barre', 'class')); await p.screenshot({ path: `${S}/a-${w}.png` }); }
  await p.reload(); await p.waitForSelector('.plein-ecran .en-image', { state: 'attached' }); ok('choix gardé', await vus());
  ok('aucune erreur', !errs.length, errs.join()); await b.close(); process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
