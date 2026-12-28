// Rangée 1 à 0, Ctrl et Ctrl+Maj en paysage. Usage : DISPLAY=… node tester-rangee.cjs https://IP:8443 phrase journal-evdev [captures]
const { chromium } = require('playwright'); const fs = require('fs'); const { execSync } = require('child_process');
const [url, phrase, journal, S = require('os').tmpdir()] = process.argv.slice(2);
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log(v ? 'OK' : 'KO', n, d); };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 951, height: 669 }, hasTouch: true, isMobile: true, ignoreHTTPSErrors: true, deviceScaleFactor: 2 });
  const p = await c.newPage(); p.setDefaultTimeout(15000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  // touchEnd reçoit les doigts qui se lèvent (aucun : tous).
  const cdp = await c.newCDPSession(p); const doigt = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const suite = async (n, f, attendu) => { const avant = fs.readFileSync(journal, 'utf8').length; await f(); await pause(400); const v = fs.readFileSync(journal, 'utf8').slice(avant).split('\n').filter((l) => /^1 /.test(l)).map((l) => l.slice(2)).join(); ok(n, v === attendu, v === attendu ? '' : v); };
  const centre = async (s) => { const r = await p.locator(s).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const ch = (n) => `#rangee button:nth-child(${n || 10})`;
  const image = () => p.evaluate(() => { const v = document.querySelector('#video'), r = v.getBoundingClientRect(), k = Math.min(r.width / v.videoWidth, r.height / v.videoHeight); return { bas: r.top + v.videoHeight * k, l: v.videoWidth * k, k, x: r.left + (r.width - v.videoWidth * k) / 2 }; });
  const croises = () => p.evaluate(() => { const l = ['#pouce-alt', '#pouce-tab', '#pouce-ctrl', '#pouce-ctrlmaj', '#rangee', '#barre'].map((s) => [s, document.querySelector(s).getBoundingClientRect()]); const f = l.filter(([, r]) => !r.width || r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth).map(([s]) => `${s} hors écran`); for (const [i, [a, q]] of l.entries()) for (const [z, r] of l.slice(i + 1)) if (q.left < r.right - .5 && q.right > r.left + .5 && q.top < r.bottom - .5 && q.bottom > r.top + .5) f.push(a + z); return f.join(' '); });
  const D = (n) => { const k = n || 10; return `${k + 1} 1,${k + 1} 0`; };
  const colonne = () => p.evaluate(() => { const b = [...document.querySelectorAll('#barre button')].filter((e) => e.offsetWidth && getComputedStyle(e).position !== 'fixed').map((e) => e.getBoundingClientRect()).sort((a, z) => a.top - z.top), t = document.querySelector('#pouce-ctrl').getBoundingClientRect(), bord = t.width ? t.left : innerWidth; return b.length > 5 && b.every((r, i) => r.left === b[0].left && r.height >= 34 && r.top >= 0 && (!i || r.top >= b[i - 1].bottom)) && bord - b[0].right >= 4 && bord - b[0].right <= 12; });
  await p.goto(url); await p.fill('#phrase', phrase); await p.tap('#connexion button'); await p.waitForSelector('.plein-ecran .en-image', { state: 'attached' }); await pause(1200);
  ok('absente par défaut', !(await p.isVisible('#rangee')) && !(await p.isVisible('#pouce-ctrl')));
  await p.tap('#barre-pouces'); await p.tap('#barre-rangee'); await pause(300); await p.screenshot({ path: S + '/r-ouvert.png' });
  { const i = await image(), r = await p.locator('#rangee').boundingBox(), q = await p.locator('#barre').boundingBox(); ok('rangée sous l’image, qui garde sa taille', r.y >= i.bas - 1 && Math.round(i.l) === 951 && r.y + r.height <= 669 && q.y + q.height <= r.y, `image ${Math.round(i.l)} de large, bas ${Math.round(i.bas)}, rangée ${r.y}, boutons ${q.y}`); }
  ok('rien ne se chevauche', !(await croises()), await croises()); ok('commandes en colonne, contre Ctrl', await colonne());
  { await p.tap('#barre-ecrans'); const e = await p.locator('#choix-ecran').boundingBox(), q = await p.locator('#barre').boundingBox(), r = await p.locator('#rangee').boundingBox(); ok('choix d’écran à gauche de la colonne', e.x + e.width <= q.x && e.y + e.height <= r.y, JSON.stringify(e)); await p.tap('#barre-ecrans'); }
  await suite('1 à 0', async () => { for (const n of '1234567890') await p.tap(ch(+n)); }, [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(D).join());
  await suite(') et =', async () => { await p.tap(ch(11)); await p.tap(ch(12)); }, '12 1,12 0,13 1,13 0');
  const C = [...await centre('#pouce-ctrl'), 0], M = [...await centre('#pouce-ctrlmaj'), 0], U = [...await centre(ch(1)), 1], T3 = [...await centre(ch(3)), 2];
  await suite('Ctrl tenu : Ctrl+1 deux fois', async () => { await doigt('touchStart', C); await pause(60); for (let i = 0; i < 2; i++) { await doigt('touchStart', C, U); await pause(50); await doigt('touchEnd', U); await pause(50); } await doigt('touchEnd'); }, '29 1,2 1,2 0,29 0,29 1,2 1,2 0,29 0');
  await suite('Ctrl lâché : 1 seul', () => p.tap(ch(1)), D(1));
  await p.tap('#pouce-ctrl'); ok('une tape allume Ctrl', await p.getAttribute('#pouce-ctrl', 'aria-pressed') === 'true' && await p.getAttribute(ch(1), 'data-avec') === 'Ctrl');
  await suite('allumé : Ctrl+1, Ctrl+0', async () => { await p.tap(ch(1)); await p.tap(ch(0)); }, `29 1,${D(1)},29 0,29 1,${D(0)},29 0`);
  await suite('Ctrl+Maj tenu par-dessus', async () => { await doigt('touchStart', M); await doigt('touchStart', M, U); await pause(50); await doigt('touchEnd', U); await doigt('touchEnd'); }, '29 1,42 1,2 1,2 0,42 0,29 0');
  ok('puis Ctrl de nouveau', await p.getAttribute('#pouce-ctrl', 'aria-pressed') === 'true');
  await p.tap('#pouce-ctrlmaj'); await p.screenshot({ path: S + '/r-ctrlmaj.png' }); await suite('Ctrl+Maj allumé remplace Ctrl', () => p.tap(ch(5)), '29 1,42 1,6 1,6 0,42 0,29 0');
  await suite('deux chiffres ensemble : Ctrl relâché à la fin', async () => { await doigt('touchStart', U); await doigt('touchStart', U, T3); await doigt('touchEnd', U); await pause(50); await doigt('touchEnd'); }, '29 1,42 1,2 1,4 1,2 0,4 0,42 0,29 0');
  await suite('clic sur l’image : sans Ctrl', () => p.touchscreen.tap(400, 300), '272 1,272 0');
  await suite('Ctrl+Maj avec ) et =', async () => { await p.tap(ch(11)); await p.tap(ch(12)); }, '29 1,42 1,12 1,12 0,42 0,29 0,29 1,42 1,13 1,13 0,42 0,29 0');
  await p.setViewportSize({ width: 678, height: 461 }); await pause(400); ok('Ctrl+Maj tient dans chaque touche, iPhone fermé', await p.evaluate(() => { const c = document.createElement('canvas').getContext('2d'), b = document.querySelector('#rangee button'), s = getComputedStyle(b, '::before'); c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; return c.measureText('Ctrl+Maj').width <= b.clientWidth - 2; })); await p.screenshot({ path: S + '/r-ferme-maj.png' }); await p.setViewportSize({ width: 951, height: 669 }); await pause(400);
  await p.tap('#pouce-ctrlmaj'); await suite('une tape éteint', () => p.tap(ch(2)), D(2));
  await p.tap('#barre-tactile'); { const i = await image(); await p.touchscreen.tap(i.x + 900 * i.k, 600 * i.k); await pause(400); const q = execSync('xdotool getmouselocation').toString().match(/\d+/g).slice(0, 2).map(Number); ok('tactile toujours juste', Math.abs(q[0] - 900) < 4 && Math.abs(q[1] - 600) < 4, q.join()); } await p.tap('#barre-tactile');
  await suite('rotation, chiffre tenu : tout est relâché', async () => { await p.tap('#pouce-ctrl'); await doigt('touchStart', U); await pause(60); await p.setViewportSize({ width: 669, height: 951 }); await pause(300); }, '29 1,2 1,2 0,29 0'); await doigt('touchEnd').catch(() => {});
  ok('iPhone droit : absente', !(await p.isVisible('#rangee'))); await p.setViewportSize({ width: 951, height: 669 }); await pause(400);
  await p.tap('#barre-clavier'); ok('avec le clavier : absente', !(await p.isVisible('#rangee'))); await p.tap('#barre-clavier');
  for (const [w, h] of [[678, 461], [852, 393], [932, 430]]) { await p.setViewportSize({ width: w, height: h }); await pause(400); const l = (await image()).l; if (!(await p.isVisible('#barre-reglages'))) await p.tap('#barre-menu'); const x = await croises(); ok(`${w} × ${h} : image entière, rien ne se chevauche`, !x && l >= Math.min(w, h * 1.6) - 1, x + ' ' + Math.round(l)); await p.screenshot({ path: `${S}/r-${w}.png` }); }
  for (const [w, h, cote] of [[951, 669, 0], [678, 461, 0], [852, 393, 59]]) {   // barre d'iOS et caméra
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 21, left: cote, right: cote } }); await p.setViewportSize({ width: w, height: h }); await pause(400);
    if (await p.isVisible('#barre-menu') && !(await p.isVisible('#barre-clavier'))) await p.tap('#barre-menu');
    const x = await croises(), r = await p.locator('#rangee').boundingBox(), l = Math.round((await image()).l); ok(`${w} × ${h} avec marges d’iOS`, !x && await colonne() && r.y + r.height <= h - 21, `${x} image ${l}`); await p.screenshot({ path: `${S}/ri-${w}.png` });
  }
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: {} });
  await p.setViewportSize({ width: 951, height: 669 }); await p.reload(); await p.waitForSelector('.plein-ecran .en-image', { state: 'attached' }); ok('choix gardé, Ctrl éteint', await p.isVisible('#rangee') && await p.getAttribute('#pouce-ctrl', 'aria-pressed') === 'false');
  await p.tap('#barre-rangee'); await pause(300); ok('cachée : image de nouveau pleine largeur', Math.round((await image()).l) === 951);
  ok('aucune erreur', !errs.length, errs.join()); await b.close(); process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
