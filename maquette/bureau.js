// Faux bureau de 1280×800, taille réelle de l'écran eDP-1 de la Deck.
// Il sera remplacé par le flux vidéo à l'étape 4.
import { caractere } from './disposition.js?v=5';

const L = 1280, H = 800;
const CIRCONFLEXE = { a: 'â', e: 'ê', i: 'î', o: 'ô', u: 'û' };
const TREMA = { a: 'ä', e: 'ë', i: 'ï', o: 'ö', u: 'ü', y: 'ÿ' };

const creer = (parent, classe, texte = '', balise = 'div') => {
  const el = document.createElement(balise);
  if (classe) el.className = classe;
  el.textContent = texte;
  parent.append(el);
  return el;
};

export class Bureau {
  constructor(zone) {
    this.zone = zone;
    this.el = creer(zone, 'bureau');
    const notes = creer(this.el, 'fenetre notes');
    creer(notes, '', 'Bloc-notes', 'h3');
    this.texte = creer(notes, '', 'Tape ici : ', 'pre');
    const fichiers = creer(this.el, 'fenetre fichiers');
    creer(fichiers, '', 'Documents (fais défiler à deux doigts)', 'h3');
    this.liste = creer(fichiers, 'liste');
    for (let i = 1; i <= 30; i++) creer(this.liste, '', `Capture ${String(i).padStart(2, '0')}.png`);
    this.depot = creer(this.el, 'depot', 'Dépose un fichier ici');
    const taches = creer(this.el, 'taches');
    creer(taches, '', 'Bureau simulé', 'span');
    this.journal = creer(taches, '', 'Aucune touche', 'span');
    this.curseur = creer(this.el, 'curseur');
    this.curseur.innerHTML = '<svg viewBox="0 0 26 34"><path d="M2 2v25l6-6 5 11 5-2-5-11h9z" fill="#111" stroke="#fff" stroke-width="2"/></svg>';
    this.x = 500; this.y = 600;
    this.morte = null; this.porte = null; this.menu = null;
    this.ajuster(); this.#placer();
  }

  ajuster() {
    this.echelle = Math.min(this.zone.clientWidth / L, this.zone.clientHeight / H);
    this.el.style.transform = `scale(${this.echelle}) translate(-50%, var(--ancre, -50%))`;
  }

  #placer() {
    this.curseur.style.transform = `translate(${this.x}px, ${this.y}px)`;
    if (this.porte) {
      this.porte.el.style.left = `${this.x + 12}px`;
      this.porte.el.style.top = `${this.y + 12}px`;
      this.depot.classList.toggle('survol', this.#sous(this.depot));
    }
  }

  #sous(el) {
    const r = el.getBoundingClientRect(), b = this.el.getBoundingClientRect();
    const x = b.left + this.x * this.echelle, y = b.top + this.y * this.echelle;
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  souris(e) {
    if (e.type === 'deplacer') {
      // Un doigt parcourt la même distance que le curseur affiché.
      this.x = Math.min(L - 1, Math.max(0, this.x + e.dx / this.echelle));
      this.y = Math.min(H - 1, Math.max(0, this.y + e.dy / this.echelle));
    } else if (e.type === 'defiler') {
      this.liste.scrollTop -= e.dy / this.echelle;
    } else {
      this.journal.textContent = `Bouton ${e.bouton} ${e.bas ? 'enfoncé' : 'relâché'}`;
      if (e.bouton === 'droit' && e.bas) this.#ouvrirMenu();
      if (e.bouton === 'gauche') e.bas ? this.#prendre() : this.#lacher();
    }
    this.#placer();
  }

  #ouvrirMenu() {
    this.menu?.remove();
    this.menu = creer(this.el, 'menu');
    for (const t of ['Ouvrir', 'Copier', 'Renommer', 'Propriétés']) creer(this.menu, '', t);
    this.menu.style.left = `${Math.min(this.x, L - 200)}px`;
    this.menu.style.top = `${Math.min(this.y, H - 160)}px`;
  }

  #prendre() {
    this.menu?.remove(); this.menu = null;
    this.liste.querySelector('.choisi')?.classList.remove('choisi');
    if (!this.#sous(this.liste)) return;
    const f = [...this.liste.children].find((el) => this.#sous(el));
    if (!f) return;
    f.classList.add('choisi');
    this.porte = { el: creer(this.el, 'porte', f.textContent), nom: f.textContent };
  }

  #lacher() {
    if (!this.porte) return;
    if (this.#sous(this.depot)) this.depot.textContent = `${this.porte.nom} déposé`;
    this.depot.classList.remove('survol');
    this.porte.el.remove(); this.porte = null;
  }

  /** Une touche vient d'être enfoncée, ou se répète. */
  touche(touche, etat) {
    this.journal.textContent = `Position ${touche.code}${etat.combi ? `, avec ${etat.combi}` : ''}`;
    if (etat.raccourci) return;
    const t = this.texte;
    if (touche.code === 'Backspace') { t.textContent = t.textContent.slice(0, -1); return; }
    if (touche.code === 'Enter') { t.textContent += '\n'; return; }
    if (touche.code === 'Tab') { t.textContent += '    '; return; }
    const c = caractere(touche, etat);
    if (c == null) return;
    if (touche.options.morte && !etat.altgr && !this.morte) { this.morte = c; return; }
    let sortie = c;
    if (this.morte) {
      const table = this.morte === '^' ? CIRCONFLEXE : TREMA;
      const min = table[c.toLowerCase()];
      sortie = min ? (c === c.toLowerCase() ? min : min.toUpperCase()) : this.morte + (c === ' ' ? '' : c);
      this.morte = null;
    }
    t.textContent = (t.textContent + sortie).slice(-600);
  }
}
