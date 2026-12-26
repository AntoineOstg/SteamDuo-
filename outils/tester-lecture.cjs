// iOS refuse la lecture automatique (économie d'énergie) mais livre une première image figée.
// Usage : node tester-lecture.cjs https://IP:8443 phrase journal [captures]
const { chromium } = require('playwright');
const [url, phrase, , S = require('os').tmpdir()] = process.argv.slice(2);
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log(v ? 'OK' : 'KO', n, d); };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 951, height: 669 }, hasTouch: true, isMobile: true, ignoreHTTPSErrors: true, serviceWorkers: 'block' });
  const p = await c.newPage(); p.setDefaultTimeout(8000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(url); await p.fill('#phrase', phrase); await p.tap('#connexion button'); await p.waitForSelector('#haut.en-image', { state: 'attached', timeout: 15000 });
  // Imite iOS : pas d'« autoplay », play() refusé hors d'un geste, première image livrée malgré tout.
  await p.route((u) => u.pathname === '/' || u.pathname.endsWith('/index.html'), async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()).replace('<video id="video" autoplay', '<video id="video"') }); });
  await p.addInitScript(() => {
    const jouer = HTMLMediaElement.prototype.play; window.__geste = false; window.__refus = 0;
    for (const t of ['touchend', 'click']) window.addEventListener(t, () => { window.__geste = true; setTimeout(() => { window.__geste = false; }); }, true);
    HTMLMediaElement.prototype.play = function () { if (window.__permis || window.__geste) { window.__permis = true; return jouer.call(this); } window.__refus++; return Promise.reject(new DOMException('bloqué', 'NotAllowedError')); };
    const vraie = HTMLVideoElement.prototype.requestVideoFrameCallback;
    HTMLVideoElement.prototype.requestVideoFrameCallback = function (f) { let fait = false; const g = () => { if (!fait) { fait = true; f(performance.now(), {}); } }; vraie.call(this, g); if (this.paused) setTimeout(g, 400); return 1; };
  });
  const bloquee = () => p.evaluate(() => document.querySelector('#video').paused && document.querySelector('#video').srcObject !== null);
  const enImage = () => p.evaluate(() => document.querySelector('#haut').classList.contains('en-image'));
  for (const [nom, w, h, x, y] of [['paysage', 951, 669, 475, 120], ['iPhone droit, trackpad', 669, 951, 334, 850]]) {
    await p.setViewportSize({ width: w, height: h }); await p.reload(); await p.waitForFunction(() => window.__refus > 0 && document.querySelector('#video').srcObject, null, { timeout: 15000 }); await pause(2500);
    ok(`${nom} : lecture bloquée, message affiché`, await bloquee() && !(await enImage()) && await p.isVisible('#titre') && await p.isVisible('#relier'), await p.textContent('#titre')); await p.screenshot({ path: `${S}/l-${w}.png` });
    await p.touchscreen.tap(x, y); await pause(1500); ok(`${nom} : une touche n’importe où lance l’image`, !(await bloquee()) && await enImage());
  }
  await p.evaluate(() => document.querySelector('#video').pause()); await pause(1500); ok('mise en pause par iOS : la lecture reprend seule', !(await bloquee()) && await enImage());
  await p.evaluate(() => { window.__permis = false; document.querySelector('#video').pause(); }); await pause(1500); ok('pause sans reprise permise : message', !(await enImage()) && await p.isVisible('#relier'));
  await p.tap('#relier'); await pause(1500); ok('le bouton relance', await enImage() && !(await bloquee()));
  // Réseau lent (5G) : la première image précède l'ouverture du canal.
  const q = await c.newPage(); q.on('pageerror', (e) => errs.push(e.message)); await p.close();
  await q.addInitScript(() => { const O = RTCPeerConnection; window.RTCPeerConnection = class extends O { addEventListener(t, f, o) { super.addEventListener(t, t !== 'datachannel' ? f : (e) => setTimeout(() => f(e), 2500), o); } }; });
  await q.goto(url); await q.waitForSelector('#haut.en-image', { state: 'attached', timeout: 15000 });
  let cachee = 0; for (let i = 0; i < 28; i++) { await pause(500); if (!(await q.evaluate(() => document.querySelector('#haut').classList.contains('en-image')))) cachee++; }
  ok('image avant la liaison : jamais cachée ensuite', !cachee && await q.evaluate(() => document.querySelector('#titre').textContent) === 'Relié à la Deck', `cachée ${cachee / 2} s`);
  // Un « mute » passager ne cache pas une image qui continue.
  await q.evaluate(() => document.querySelector('#video').srcObject.getVideoTracks()[0].dispatchEvent(new Event('mute'))); await pause(6500); ok('« mute » passager : image gardée', await q.evaluate(() => document.querySelector('#haut').classList.contains('en-image')));
  ok('aucune erreur', !errs.length, errs.join()); await b.close(); process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
