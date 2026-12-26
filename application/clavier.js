import { RANGEES, NOMS } from './disposition.js?v=15';

const HAUTEURS = [0.72, 1, 1, 1, 1, 1];
const TOTAL = HAUTEURS.reduce((a, b) => a + b);
const APPUI_BREF = 300;

/**
 * Clavier multipoint. Envoie envoyer({ code, bas }) à chaque changement.
 *
 * Modificateurs : maintenus sous le doigt, ils agissent comme sur un vrai
 * clavier. Un appui bref les arme pour la prochaine touche, un deuxième les
 * verrouille, un troisième les relâche. Win fait exception : un appui bref
 * ouvre le menu de KDE.
 */
export class Clavier {
  constructor(racine, envoyer, surEtat = () => {}) {
    this.racine = racine;
    this.envoyer = envoyer;
    this.surEtat = surEtat;
    this.touches = new Map();
    this.doigts = new Map();        // pointerId → { code, debut, utilise }
    this.comptes = new Map();       // code → nombre de doigts dessus
    this.modes = new Map();         // modificateur → 'armee' | 'verrouillee'
    this.verr = false;
    this.#construire();
    racine.addEventListener('pointerdown', (e) => this.#poser(e));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'])
      racine.addEventListener(t, (e) => this.#lever(e, t === 'pointercancel'));
  }

  #construire() {
    let y = 0;
    RANGEES.forEach((rangee, r) => {
      let x = 0;
      for (const [code, largeur, legende, options = {}] of rangee) {
        const h = options.entree ? HAUTEURS[r] + HAUTEURS[r + 1] : HAUTEURS[r];
        const el = document.createElement('div');
        el.className = 'touche';
        el.dataset.code = code;
        if (r === 0) el.classList.add('rang-f');
        if (options.fonction) el.classList.add('fonction');
        if (options.entree) el.classList.add('entree');
        Object.assign(el.style, {
          left: `${x / 15 * 100}%`, width: `${largeur / 15 * 100}%`,
          top: `${y / TOTAL * 100}%`, height: `${h / TOTAL * 100}%`,
        });
        const cap = document.createElement('div');
        cap.className = 'cap';
        if (Array.isArray(legende)) {
          el.classList.add('multi');
          const lettre = /^[a-z]$/.test(legende[0]);
          ['base', 'maj', 'altgr'].forEach((nom, i) => {
            if (!legende[i] || (lettre && i === 1)) return;
            const s = document.createElement(i ? 'i' : 'b');
            s.className = nom;
            s.textContent = lettre && i === 0 ? legende[0].toUpperCase() : legende[i];
            if (lettre && i === 0) s.className = 'base maj-aussi';
            cap.append(s);
          });
        } else {
          el.classList.add('simple');
          const b = document.createElement('b');
          b.textContent = options.fonction ? legende : legende.toUpperCase();
          cap.append(b);
        }
        el.append(cap);
        this.racine.append(el);
        this.touches.set(code, { code, legende, options, el, x, y, l: largeur, h });
        x += largeur;
      }
      y += HAUTEURS[r];
    });
  }

  // Calcul par position : aucun espace mort entre les touches.
  #trouver(e) {
    const r = this.racine.getBoundingClientRect();
    const x = Math.min(14.999, Math.max(0, (e.clientX - r.left) / r.width * 15));
    const y = Math.min(TOTAL - .001, Math.max(0, (e.clientY - r.top) / r.height * TOTAL));
    for (const t of this.touches.values())
      if (!t.options.entree && x >= t.x && x < t.x + t.l && y >= t.y && y < t.y + t.h) return t;
    return this.touches.get('Enter');
  }

  #poser(e) {
    e.preventDefault();
    try { this.racine.setPointerCapture(e.pointerId); } catch { /* déjà levé */ }
    const t = this.#trouver(e);
    this.doigts.set(e.pointerId, { code: t.code, debut: performance.now(), utilise: false });
    const n = (this.comptes.get(t.code) ?? 0) + 1;
    this.comptes.set(t.code, n);
    if (!t.options.modificateur) for (const d of this.doigts.values()) d.utilise = true;
    if (n === 1 && !this.modes.has(t.code)) this.envoyer({ code: t.code, bas: true });
    if (t.code === 'CapsLock' && n === 1) this.verr = !this.verr;
    this.#dessiner();
  }

  #lever(e, annule = false) {
    const d = this.doigts.get(e.pointerId);
    if (!d) return;
    this.doigts.delete(e.pointerId);
    const n = this.comptes.get(d.code) - 1;
    if (n > 0) { this.comptes.set(d.code, n); return; }
    this.comptes.delete(d.code);

    const t = this.touches.get(d.code);
    if (!t.options.modificateur) {
      this.envoyer({ code: d.code, bas: false });
      this.consommer();
    } else {
      const bref = !annule && !d.utilise && performance.now() - d.debut < APPUI_BREF;
      const mode = this.modes.get(d.code);
      if (bref && d.code !== 'MetaLeft' && mode !== 'verrouillee') {
        this.modes.set(d.code, mode === 'armee' ? 'verrouillee' : 'armee');
      } else {
        this.modes.delete(d.code);
        this.envoyer({ code: d.code, bas: false });
      }
    }
    this.#dessiner();
  }

  /** Relâche les modificateurs armés, après une touche ou un clic. */
  consommer() {
    for (const d of this.doigts.values()) d.utilise = true;
    for (const [code, mode] of this.modes) {
      if (mode !== 'armee') continue;
      this.modes.delete(code);
      if (!this.comptes.has(code)) this.envoyer({ code, bas: false });
    }
    this.#dessiner();
  }

  /** Aucune touche ne doit rester enfoncée si l'app passe en arrière-plan. */
  toutRelacher() {
    for (const code of new Set([...this.comptes.keys(), ...this.modes.keys()]))
      this.envoyer({ code, bas: false });
    this.doigts.clear(); this.comptes.clear(); this.modes.clear();
    this.#dessiner();
  }

  actif(code) { return this.comptes.has(code) || this.modes.has(code); }

  #dessiner() {
    for (const [code, { el }] of this.touches) {
      const mode = this.modes.get(code);
      el.classList.toggle('enfoncee', this.comptes.has(code));
      el.classList.toggle('armee', mode === 'armee');
      el.classList.toggle('verrouillee', mode === 'verrouillee' || (code === 'CapsLock' && this.verr));
    }
    const altgr = this.actif('AltRight');
    this.racine.classList.toggle('mode-altgr', altgr);
    this.racine.classList.toggle('mode-maj', !altgr && (this.actif('ShiftLeft') || this.actif('ShiftRight')));
    this.surEtat([...new Set(Object.keys(NOMS).filter((c) => this.actif(c)).map((c) => NOMS[c]))]);
  }
}
