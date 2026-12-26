// Double-clic avec un doigt qui tremble. Usage : DISPLAY=… node tester-double-clic.cjs https://IP:8443 phrase journal-evdev
const { chromium } = require('playwright'); const fs = require('fs'); const { execSync } = require('child_process');
const [url, phrase, journal] = process.argv.slice(2);
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log(v ? 'OK' : 'KO', n, d); };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 951, height: 669 }, hasTouch: true, isMobile: true, ignoreHTTPSErrors: true });
  const p = await c.newPage(); p.setDefaultTimeout(15000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  // Chaque bouton de souris envoyé, avec son heure.
  await p.addInitScript(() => { window.__b = []; const s = RTCDataChannel.prototype.send; RTCDataChannel.prototype.send = function (d) { const v = new DataView(d.buffer ?? d, d.byteOffset ?? 0, d.byteLength), t = v.byteLength >= 12 ? v.getUint32(8, true) : 0; if (t === 8 || t === 9) window.__b.push([t === 8, performance.now()]); return s.call(this, d); }; });
  const cdp = await c.newCDPSession(p); const doigt = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const souris = () => execSync('xdotool getmouselocation').toString().match(/\d+/g).slice(0, 2).map(Number);
  // Tape qui tremble : va-et-vient de 4 points, bien moins qu'un vrai geste.
  const tape = async (x, y, ms = 60) => { await doigt('touchStart', [x, y]); for (const [a, b] of [[3, 2], [-1, 3], [4, -1], [1, 2]]) { await pause(ms / 5); await doigt('touchMove', [x + a, y + b]); } await pause(ms / 5); await doigt('touchEnd'); };
  const double = async (nom, x, y, { entre = 80, ms = 60, ms2 = ms, ex = 0 } = {}) => {
    await pause(700); await p.evaluate(() => { window.__b.length = 0; }); const avant = fs.readFileSync(journal, 'utf8').length, a = souris();
    await tape(x, y, ms); await pause(entre); await tape(x + ex, y + ex, ms2); await pause(700);
    const t = await p.evaluate(() => window.__b), z = souris(), recus = fs.readFileSync(journal, 'utf8').slice(avant).split('\n').filter((l) => /^1 272/.test(l)).length;
    const trous = t.slice(1).map((e, i) => Math.round(e[1] - t[i][1])), appuis = t.filter((e) => e[0]).map((e) => e[1]);
    ok(nom, recus === 4 && t.map((e) => +e[0]).join('') === '1010' && trous[1] >= 55 && trous[0] >= 28 && trous[2] >= 28 && appuis[1] - appuis[0] < 400, `écarts ${trous.join('/')} ms, appui à appui ${Math.round(appuis[1] - appuis[0])} ms`);
    return [a, z];
  };
  const fixe = ([a, z]) => a[0] === z[0] && a[1] === z[1];
  await p.goto(url); await p.fill('#phrase', phrase); await p.tap('#connexion button'); await p.waitForSelector('.plein-ecran .en-image', { state: 'attached' }); await pause(1200);
  ok('  curseur immobile', fixe(await double('paysage : double tape', 400, 300)));
  ok('  curseur immobile', fixe(await double('paysage : tapes rapides', 400, 300, { entre: 30, ms: 35 })));
  ok('  curseur immobile', fixe(await double('paysage : seconde tape à côté, plus lente', 400, 300, { entre: 90, ms2: 160, ex: 25 })));
  { await pause(700); const a = souris(), avant = fs.readFileSync(journal, 'utf8').length; await doigt('touchStart', [400, 300]); await doigt('touchMove', [408, 300]); await pause(30); await doigt('touchEnd'); await pause(600); const n = fs.readFileSync(journal, 'utf8').slice(avant).split('\n').filter((l) => /^1 272/.test(l)).length; ok('tape qui glisse de 8 points : clic, curseur revenu', n === 2 && souris().every((v, i) => Math.abs(v - a[i]) <= 1), `${a} → ${souris()}`); }
  { await pause(500); const a = souris(); await doigt('touchStart', [400, 300]); for (let i = 1; i <= 6; i++) { await doigt('touchMove', [400 + i, 300]); await pause(70); } await doigt('touchEnd'); await pause(300); const z = souris(); ok('petit geste lent : toujours transmis', z[0] - a[0] >= 6 && z[0] - a[0] <= 9, `${z[0] - a[0]} px`); }
  { await pause(500); const avant = fs.readFileSync(journal, 'utf8').length, a = souris(); await tape(400, 300); await pause(80); await doigt('touchStart', [400, 300]); for (let i = 1; i <= 12; i++) { await doigt('touchMove', [400 + i * 8, 300]); await pause(16); } await doigt('touchEnd'); await pause(300); const r = fs.readFileSync(journal, 'utf8').slice(avant).split('\n').filter((l) => /^1 /.test(l)).join(); ok('tape puis glisse : toujours un glisser-déposer', r === '1 272 1,1 272 0' && souris()[0] - a[0] > 90, `${r} ${souris()[0] - a[0]} px`); }
  await p.tap('#barre-tactile'); { const [, z] = await double('tactile : double tape imprécise', 400, 300, { ex: 20 }); ok('  au point de la première tape', Math.abs(z[0] - 400 / .743) < 4 && Math.abs(z[1] - 300 / .743) < 4, z.join()); } await p.tap('#barre-tactile');
  await p.setViewportSize({ width: 669, height: 951 }); await pause(500); ok('  curseur immobile', fixe(await double('iPhone droit, trackpad', 334, 850)));
  ok('aucune erreur', !errs.length, errs.join()); await b.close(); process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
