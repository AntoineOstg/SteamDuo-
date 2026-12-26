const BOUGE_PX = 12, LONG_MS = 500, DOUBLE_MS = 400, DOUBLE_PX = 40;

/**
 * Image tactile : le curseur va là où le doigt se pose. Envoie :
 *   { type: 'placer', x, y } (de 0 à 1 dans l'image), { type: 'defiler', dx, dy }
 *   { type: 'bouton', bouton: 'gauche' | 'droit', bas }
 *
 * Tape : clic. Appui long, ou tape à deux doigts : clic droit.
 * Glisser : glisser-déposer. Deux doigts : défiler.
 */
export class Tactile {
  constructor(zone, versImage, envoyer) {
    this.zone = zone; this.versImage = versImage; this.envoyer = envoyer;
    this.actif = false;
    this.doigts = new Map();
    this.derniere = null;      // tape précédente, pour viser juste au double-clic
    this.#oublier();
    zone.addEventListener('pointerdown', (e) => this.#poser(e));
    zone.addEventListener('pointermove', (e) => this.#bouger(e));
    zone.addEventListener('pointerup', (e) => this.#lever(e));
    zone.addEventListener('pointercancel', (e) => this.#lever(e, true));
  }

  #oublier() { clearTimeout(this.long); this.depart = null; this.max = 0; this.tient = this.fini = false; this.trajet = 0; }
  #bouton(bouton, bas) { this.envoyer({ type: 'bouton', bouton, bas }); }
  #clic(bouton) { this.#bouton(bouton, true); this.#bouton(bouton, false); }
  #placer({ x, y }) { const p = this.versImage(x, y); this.envoyer({ type: 'placer', x: p.x, y: p.y }); }

  #poser(e) {
    if (!this.actif) return;
    e.preventDefault();
    if (!this.doigts.size) {
      if (!this.versImage(e.clientX, e.clientY).dedans) return;   // bande noire autour de l'image
      this.#oublier();
      const d = this.derniere;
      const double = d && performance.now() - d.t < DOUBLE_MS && Math.hypot(e.clientX - d.x, e.clientY - d.y) < DOUBLE_PX;
      this.depart = double ? { x: d.x, y: d.y } : { x: e.clientX, y: e.clientY };
      this.#placer(this.depart);
      this.long = setTimeout(() => { this.fini = true; this.#clic('droit'); }, LONG_MS);
    } else clearTimeout(this.long);
    try { this.zone.setPointerCapture(e.pointerId); } catch { /* déjà levé */ }
    this.doigts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
    this.max = Math.max(this.max, this.doigts.size);
  }

  #bouger(e) {
    const d = this.doigts.get(e.pointerId);
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    d.x = e.clientX; d.y = e.clientY;
    this.trajet = Math.max(this.trajet, Math.hypot(d.x - d.x0, d.y - d.y0));
    if (this.fini) return;
    if (this.tient) { if (this.doigts.size === 1) this.#placer(d); return; }
    if (this.max === 1) {
      if (this.trajet < BOUGE_PX) return;
      clearTimeout(this.long);
      this.tient = true;               // le bouton descend au point de départ, puis suit le doigt
      this.#bouton('gauche', true);
      this.#placer(d);
    } else if (this.doigts.size === 2) this.envoyer({ type: 'defiler', dx: dx / 2, dy: dy / 2 });
  }

  #lever(e, annule = false) {
    if (!this.doigts.delete(e.pointerId)) return;
    clearTimeout(this.long);
    if (this.doigts.size) return;
    if (this.tient) this.#bouton('gauche', false);
    else if (!annule && !this.fini && this.trajet < BOUGE_PX) {
      if (this.max === 1) { this.#clic('gauche'); this.derniere = { ...this.depart, t: performance.now() }; }
      else if (this.max === 2) this.#clic('droit');
    }
    this.#oublier();
  }

  toutRelacher() {
    if (this.tient) this.#bouton('gauche', false);
    this.doigts.clear(); this.derniere = null;
    this.#oublier();
  }
}
