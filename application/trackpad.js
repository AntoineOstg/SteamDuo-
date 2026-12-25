const TAPE_MS = 220, TAPE_PX = 8, DOUBLE_MS = 280;

/**
 * Trackpad multipoint. Envoie :
 *   { type: 'deplacer', dx, dy }, { type: 'defiler', dx, dy }
 *   { type: 'bouton', bouton: 'gauche' | 'droit', bas }
 *
 * Tape : clic gauche. Tape à deux doigts : clic droit. Deux doigts : défiler.
 * Tape puis glisse aussitôt : glisser-déposer (ou bouton gauche maintenu).
 */
export class Trackpad {
  constructor(zone, boutons, envoyer) {
    this.zone = zone;
    this.actif = true;
    this.envoyer = envoyer;
    this.doigts = new Map();
    this.max = 0; this.trajet = 0; this.debut = 0;
    this.attente = null;            // clic gauche en attente d'un éventuel glisser
    this.glisse = false;
    this.maintenus = new Map();     // bouton → pointerId
    zone.addEventListener('pointerdown', (e) => this.#poser(e));
    zone.addEventListener('pointermove', (e) => this.#bouger(e));
    zone.addEventListener('pointerup', (e) => this.#lever(e));
    zone.addEventListener('pointercancel', (e) => this.#lever(e, true));
    for (const [nom, el] of Object.entries(boutons)) this.#brancher(nom, el);
    this.boutons = boutons;
  }

  #brancher(nom, el) {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.maintenus.has(nom)) return;
      try { el.setPointerCapture(e.pointerId); } catch { /* déjà levé */ }
      this.#viderAttente();
      this.maintenus.set(nom, e.pointerId);
      el.classList.add('enfoncee');
      this.#bouton(nom, true);
    });
    const fin = (e) => {
      if (this.maintenus.get(nom) !== e.pointerId) return;
      this.maintenus.delete(nom);
      el.classList.remove('enfoncee');
      this.#bouton(nom, false);
    };
    el.addEventListener('pointerup', fin);
    el.addEventListener('pointercancel', fin);
  }

  #bouton(bouton, bas) { this.envoyer({ type: 'bouton', bouton, bas }); }
  #clic(bouton) { this.#bouton(bouton, true); this.#bouton(bouton, false); }
  #viderAttente() {
    if (!this.attente) return false;
    clearTimeout(this.attente); this.attente = null;
    this.#clic('gauche');
    return true;
  }

  #poser(e) {
    if (!this.actif) return;
    e.preventDefault();
    try { this.zone.setPointerCapture(e.pointerId); } catch { /* déjà levé */ }
    if (this.doigts.size === 0) {
      this.max = 0; this.trajet = 0; this.debut = performance.now();
      if (this.attente) {
        clearTimeout(this.attente); this.attente = null;
        this.glisse = true;
        this.zone.classList.add('glisse');
        this.#bouton('gauche', true);
      }
    }
    const rond = document.createElement('div');
    rond.className = 'doigt';
    this.zone.append(rond);
    const d = { x: e.clientX, y: e.clientY, rond };
    this.doigts.set(e.pointerId, d);
    this.max = Math.max(this.max, this.doigts.size);
    this.#placer(d);
  }

  #placer(d) {
    const r = this.zone.getBoundingClientRect();
    d.rond.style.left = `${d.x - r.left}px`;
    d.rond.style.top = `${d.y - r.top}px`;
  }

  #bouger(e) {
    const d = this.doigts.get(e.pointerId);
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    d.x = e.clientX; d.y = e.clientY;
    this.trajet += Math.hypot(dx, dy);
    this.#placer(d);
    if (this.doigts.size === 1 && (this.max === 1 || this.glisse)) {
      // Accélération douce : précis lentement, rapide sur les grands gestes.
      const k = 1.2 + Math.min(2, Math.hypot(dx, dy) / 12);
      this.envoyer({ type: 'deplacer', dx: dx * k, dy: dy * k });
    } else if (this.doigts.size === 2 && !this.glisse) {
      // Chaque doigt compte pour moitié.
      this.envoyer({ type: 'defiler', dx: dx / 2, dy: dy / 2 });
    }
  }

  #lever(e, annule = false) {
    const d = this.doigts.get(e.pointerId);
    if (!d) return;
    this.doigts.delete(e.pointerId);
    d.rond.remove();
    if (this.doigts.size) return;
    const tape = !annule && this.trajet < TAPE_PX * this.max && performance.now() - this.debut < TAPE_MS;
    if (this.glisse) {
      this.glisse = false;
      this.zone.classList.remove('glisse');
      this.#bouton('gauche', false);
      if (tape) this.#clic('gauche');            // vrai double-clic
    } else if (tape && this.max === 1) {
      this.attente = setTimeout(() => this.#viderAttente(), DOUBLE_MS);
    } else if (tape && this.max === 2) {
      this.#clic('droit');
    }
  }

  toutRelacher() {
    clearTimeout(this.attente); this.attente = null;
    for (const d of this.doigts.values()) d.rond.remove();
    this.doigts.clear();
    if (this.glisse) this.#bouton('gauche', false);
    this.glisse = false;
    this.zone.classList.remove('glisse');
    for (const nom of this.maintenus.keys()) {
      this.boutons[nom].classList.remove('enfoncee');
      this.#bouton(nom, false);
    }
    this.maintenus.clear();
  }
}
