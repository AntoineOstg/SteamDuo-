// Mode focus en paysage. Usage : DISPLAY=… node tester-focus.cjs https://IP:8443 phrase journal-evdev [captures]
const { chromium } = require('playwright'); const fs = require('fs'); const { execSync } = require('child_process');
const [url, phrase, journal, S = require('os').tmpdir()] = process.argv.slice(2);
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log(v ? 'OK' : 'KO', n, d); };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 951, height: 669 }, hasTouch: true, isMobile: true, ignoreHTTPSErrors: true, deviceScaleFactor: 2 });
  const p = await c.newPage(); p.setDefaultTimeout(8000); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); const cdp = await c.newCDPSession(p);
  const lu = async (f) => { const avant = fs.readFileSync(journal, 'utf8').length; await f(); await pause(400); return fs.readFileSync(journal, 'utf8').slice(avant).split('\n').filter((l) => /^1 /.test(l)).map((l) => l.slice(2)).join(); };
  const image = () => p.evaluate(() => { const v = document.querySelector('#video'), r = v.getBoundingClientRect(), k = Math.min(r.width / v.videoWidth, r.height / v.videoHeight); return { x: r.left + (r.width - v.videoWidth * k) / 2, y: r.top, l: v.videoWidth * k, h: v.videoHeight * k, k }; });
  const croises = () => p.evaluate(() => { const l = ['#pouce-alt', '#pouce-tab', '#pouce-ctrl', '#pouce-ctrlmaj', '#rangee', '#barre-menu', ...[...document.querySelectorAll('#barre button:not(#barre-menu)')].filter((e) => e.offsetWidth).map((e) => '#' + e.id)].map((s) => [s, document.querySelector(s).getBoundingClientRect()]).filter(([, r]) => r.width); const f = l.filter(([, r]) => r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth).map(([s]) => `${s} hors écran`); for (const [i, [a, q]] of l.entries()) for (const [z, r] of l.slice(i + 1)) if (q.left < r.right - .5 && q.right > r.left + .5 && q.top < r.bottom - .5 && q.bottom > r.top + .5) f.push(a + z); return f.join(' '); });
  const options = () => p.isVisible('#barre-reglages');
  const colonne = () => p.evaluate(() => { const b = [...document.querySelectorAll('#barre button')].filter((e) => e.offsetWidth && getComputedStyle(e).position !== 'fixed').map((e) => e.getBoundingClientRect()).sort((a, z) => a.top - z.top), t = document.querySelector('#pouce-ctrl').getBoundingClientRect(), bord = t.width ? t.left : innerWidth; return b.length > 5 && b.every((r, i) => r.left === b[0].left && r.height >= 34 && r.top >= 0 && (!i || r.top >= b[i - 1].bottom)) && bord - b[0].right >= 4 && bord - b[0].right <= 12; });
  await p.goto(url); await p.fill('#phrase', phrase); await p.tap('#connexion button'); await p.waitForSelector('.plein-ecran .en-image', { state: 'attached', timeout: 15000 }); await pause(1200);
  await p.tap('#barre-pouces'); await p.tap('#barre-rangee'); const avant = await image(); await p.tap('#barre-focus'); await pause(300);
  let i = await image(); ok('image sur toute la largeur', i.l >= avant.l && Math.round(i.l) === 951 && i.y === 0, `${Math.round(avant.l)} → ${Math.round(i.l)}`);
  ok('options cachées, point visible', !(await options()) && await p.isVisible('#barre-menu')); const r = await p.locator('#rangee').boundingBox(); ok('rangée tout en bas, sous l’image', r.y >= i.h && 669 - r.y - r.height <= 5, JSON.stringify(r)); ok('rien ne se chevauche', !(await croises()), await croises()); await p.screenshot({ path: S + '/f-ouvert.png' });
  { const q = await p.locator('#barre-menu').boundingBox(); const [x, y] = [951 - q.x - q.width / 2, 669 - q.y - q.height / 2]; ok('point hors de l’arrondi du coin', Math.hypot(55 - x, 55 - y) < 50, `${x},${y}`); }
  ok('rangée : touche =', (await lu(() => p.tap('#rangee button:last-child'))) === '13 1,13 0');
  ok('le point ouvre les options, sans clic sur la Deck', (await lu(() => p.tap('#barre-menu'))) === '' && await options()); await pause(200); await p.screenshot({ path: S + '/f-menu.png' });
  ok('toucher l’image les referme', (await lu(() => p.touchscreen.tap(300, 200))) === '' && !(await options()));
  ok('tape = clic', (await lu(() => p.touchscreen.tap(300, 200))) === '272 1,272 0');
  await p.tap('#barre-menu'); await p.tap('#barre-tactile'); await p.touchscreen.tap(300, 100); await pause(200); await p.touchscreen.tap(i.x + 900 * i.k, 700 * i.k); await pause(400); { const q = execSync('xdotool getmouselocation').toString().match(/\d+/g).slice(0, 2).map(Number); ok('tactile juste', Math.abs(q[0] - 900) < 4 && Math.abs(q[1] - 700) < 4, q.join()); }
  await p.tap('#barre-menu'); await p.tap('#barre-tactile'); await p.tap('#barre-ecrans'); await pause(200); ok('choix de l’écran', await p.isVisible('[data-ecran="1"]')); await p.screenshot({ path: S + '/f-ecrans.png' }); await p.touchscreen.tap(300, 100);
  await p.tap('#barre-menu'); await p.tap('#barre-clavier'); await pause(300); ok('clavier : Ranger visible', await p.isVisible('#clavier') && await p.isVisible('#barre-clavier')); await p.screenshot({ path: S + '/f-clavier.png' }); await p.tap('#barre-clavier'); await pause(300); ok('rangé : retour au focus', !(await options()) && Math.round((await image()).l) === 951);
  for (const [w, h, cote, bas] of [[951, 669, 0, 21], [678, 461, 0, 0], [678, 461, 0, 21], [852, 393, 59, 21], [932, 430, 0, 0]]) {
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: bas, left: cote, right: cote, top: 24 } }); await p.setViewportSize({ width: w, height: h }); await pause(400); i = await image();
    const q = await p.locator('#rangee').boundingBox(), f = await croises() + (Math.abs(h - bas - 4 - q.y - q.height) > 1 ? ' rangée mal placée' : '')
      + (await p.evaluate(() => ['tab', 'ctrl', 'ctrlmaj'].every((n) => Math.abs(innerWidth - 4 - document.querySelector(`#pouce-${n}`).getBoundingClientRect().right) < 1)) ? '' : ' pouce droit loin du bord'); await p.tap('#barre-menu'); const o = await croises() + (await colonne() ? '' : ' pas en colonne'); await pause(200); await p.screenshot({ path: `${S}/f-${w}-${bas}.png` }); await p.tap('#barre-menu');
    ok(`${w} × ${h}, marges ${cote}/${bas} : bord à bord`, !f && !o && i.y === 0 && Math.abs(i.l - Math.min(w, h * 1.6)) < 1.5, `${f} | ${o} | ${Math.round(i.l)}`);
  }
  // Étirer : l'écran entier, et le clic toujours juste.
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: {} }); const souris = () => execSync('xdotool getmouselocation').toString().match(/\d+/g).slice(0, 2).map(Number);
  await p.tap('#barre-menu'); await p.tap('#barre-etirer'); await p.tap('#barre-tactile'); await p.tap('#barre-menu');
  for (const [w, h] of [[678, 461], [951, 669]]) {
    await p.setViewportSize({ width: w, height: h }); await pause(400); const v = await p.evaluate(() => { const v = document.querySelector('#video'), r = v.getBoundingClientRect(); return [getComputedStyle(v).objectFit, r.x, r.y, r.width, r.height].join(); }); ok(`${w} × ${h} : étirée sur tout l’écran`, v === `fill,0,0,${w},${h}`, v);
    let juste = true, d = ''; for (const [X, Y] of [[300, 90], [640, 400], [900, 640]]) { await p.touchscreen.tap(X * w / 1280, Y * h / 800); await pause(120); const c = await p.evaluate(() => { const r = document.querySelector('#curseur').getBoundingClientRect(); return [r.left + r.width / 24, r.top + r.width / 24]; }); await pause(300); const q = souris(); if (Math.abs(q[0] - X) > 3 || Math.abs(q[1] - Y) > 3 || Math.abs(c[0] - X * w / 1280) > 2 || Math.abs(c[1] - Y * h / 800) > 2) juste = false; d += `${q} (${c.map(Math.round)}) `; }
    ok(`${w} × ${h} : clic et curseur justes`, juste, d); await p.screenshot({ path: `${S}/f-etire-${w}.png` });
  }
  await p.tap('#barre-menu'); await p.tap('#barre-clavier'); await pause(300); ok('avec le clavier : non déformée', await p.evaluate(() => getComputedStyle(document.querySelector('#video')).objectFit) === 'contain' && !(await p.isVisible('#barre-etirer'))); await p.tap('#barre-clavier');
  await p.setViewportSize({ width: 669, height: 951 }); await pause(400); ok('iPhone droit : vue habituelle', await p.isVisible('#trackpad') && !(await p.isVisible('#barre')));
  await p.setViewportSize({ width: 951, height: 669 }); await p.reload(); await p.waitForSelector('.plein-ecran .en-image', { state: 'attached', timeout: 15000 }); await pause(300); ok('choix gardé', await p.getAttribute('#barre-etirer', 'aria-pressed') === 'true' && !(await options()) && await p.isVisible('#barre-menu'));
  await p.tap('#barre-menu'); await p.tap('#barre-focus'); await pause(300); ok('Focus coupé : options de retour, image non déformée', await p.evaluate(() => getComputedStyle(document.querySelector('#video')).objectFit) === 'contain' && await options() && await p.isVisible('#barre-menu'));
  ok('aucune erreur', !errs.length, errs.join()); await b.close(); process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
