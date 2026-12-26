import * as P from './protocole.js?v=22';

const API = 'api';

/** Erreur dont le message peut être affiché tel quel. */
export class Souci extends Error {
  constructor(message, connexionRequise = false) { super(message); this.connexionRequise = connexionRequise; }
}

async function appeler(chemin, { methode = 'GET', json, corps, type, delai = 15000, ...reste } = {}) {
  let r;
  try {
    r = await fetch(chemin, {
      method: methode, credentials: 'same-origin', cache: 'no-store',
      headers: json ? { 'Content-Type': 'application/json' } : type ? { 'Content-Type': type } : {},
      body: json ? JSON.stringify(json) : corps, signal: AbortSignal.timeout(delai), ...reste,
    });
  } catch {
    throw new Souci('La Deck ne répond pas. Vérifie qu’elle est allumée, que SteamDuo tourne et que l’iPhone est sur le même Wi-Fi, ou que Tailscale y est activé.');
  }
  // 409 et 400 : ancienne session inconnue du serveur
  if (r.status === 401) throw new Souci('Entre la phrase de passe.', true);
  if (r.status === 403) throw new Souci('Sunshine ne reconnaît pas SteamDuo. Sur la Deck, lance « steamduo.sh associer ».');
  return r;
}

export async function dejaConnecte() {
  try { return (await appeler(`${API}/authenticate`)).ok; }
  catch (e) { if (e.connexionRequise) return false; throw e; }
}

export async function seConnecter(phrase) {
  let r;
  try {
    r = await appeler(`${API}/login`, { methode: 'POST', json: { name: 'deck', password: phrase } });
  } catch (e) {
    if (e.connexionRequise) throw new Souci('Phrase de passe incorrecte.', true);
    throw e;
  }
  if (r.status === 429) {
    const s = Number(r.headers.get('Retry-After')) || 60;
    const t = s < 90 ? `${s} secondes` : `${Math.ceil(s / 60)} minutes`;
    throw new Souci(`Trop d’essais. Réessaie dans ${t}.`, true);
  }
  if (!r.ok) throw new Souci('Phrase de passe incorrecte.', true);
}

export const seDeconnecter = () => appeler(`${API}/logout`, { methode: 'POST' }).catch(() => {});

/** Écrans branchés et allumés sur la Deck, ou null si on ne sait pas. */
export async function nombreEcrans() {
  try { const r = await appeler(`${API}/ecrans`); return r.ok ? (await r.json()).nombre : null; } catch { return null; }
}

/** Première machine Sunshine associée, et son application « Desktop ». */
async function trouverBureau() {
  // Réponse en plusieurs lignes JSON : l'état en mémoire, puis l'état vérifié.
  const lignes = (await (await appeler(`${API}/hosts`)).text()).trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const machines = new Map((lignes[0]?.hosts ?? []).map((h) => [h.host_id, h]));
  for (const h of lignes.slice(1)) machines.set(h.host_id, h);
  const machine = [...machines.values()].find((h) => h.paired === 'Paired');
  if (!machine) throw new Souci('Sunshine n’est pas associé. Sur la Deck, lance « steamduo.sh associer ».');
  if (!machine.server_state) throw new Souci('Sunshine ne tourne pas. Ouvre-le sur la Deck, puis réessaie.');
  const r = await appeler(`${API}/apps?host_id=${machine.host_id}`);
  if (!r.ok) throw new Souci('Sunshine n’a pas donné la liste de ses applications. Redémarre-le, puis réessaie.');
  const { apps } = await r.json();
  const app = apps.find((a) => /^(desktop|bureau)$/i.test(a.title.trim()));
  if (!app) throw new Souci('Il manque l’application « Desktop » dans Sunshine. Ajoute-la dans son onglet Applications.');
  return { machine: machine.host_id, app: app.app_id };
}

// Adresses 100.64.0.0/10 : celles de Tailscale.
const parTailscale = (ip) => { const [a, b] = ip.split('.').map(Number); return a === 100 && b >= 64 && b < 128; };

/** Les deux chemins sont essayés ; le tunnel ne sert que si le Wi-Fi direct ne répond pas. */
export const preferer = (sdp) => sdp.replace(/^(a=candidate:\S+ \d+ udp )(\d+)( (\S+) .*)$/gim,
  (ligne, debut, priorite, fin, ip) => (parTailscale(ip) ? `${debut}${Math.floor(priorite / 2)}${fin}` : ligne));

/**
 * Session avec la Deck. surEtat reçoit 'attente', 'reliee' ou 'coupee' (+ raison).
 * Rien n'est mis en file pendant une coupure : les touches ne partent jamais en retard.
 */
export class Liaison {
  #ronde = 0; #pair = null; #canal = null; #adresse = null; #numero = 0;

  constructor(surEtat, surPiste = () => {}) { this.surEtat = surEtat; this.surPiste = surPiste; }

  get reliee() { return this.#canal?.readyState === 'open'; }

  async ouvrir({ largeur = 1280, hauteur = 800, images = 60, debit = 15000 } = {}) {
    this.fermer();
    const numero = ++this.#numero;
    const perime = () => numero !== this.#numero;
    this.surEtat('attente');
    try {
      const { machine, app } = await trouverBureau();
      if (perime()) return;

      const pair = this.#pair = new RTCPeerConnection({ iceServers: [] });
      pair.addTransceiver('video', { direction: 'recvonly' });
      pair.addTransceiver('audio', { direction: 'recvonly' });
      pair.createDataChannel('dummy');       // sans lui, l'offre n'aurait pas de canal de données
      pair.addEventListener('track', ({ track, receiver }) => {
        if (perime() || track.kind !== 'video') return;     // le son reste sur la Deck
        // Afficher chaque image dès son arrivée, sans réserve.
        receiver.jitterBufferTarget = 0;
        if ('playoutDelayHint' in receiver) receiver.playoutDelayHint = 0;
        track.contentHint = 'detail';
        this.surPiste(track);
      });
      pair.addEventListener('datachannel', ({ channel }) => {
        if (channel.label !== 'moonlight.control') return;
        channel.binaryType = 'arraybuffer';
        const pret = () => { if (!perime()) { this.#canal = channel; this.surEtat('reliee'); this.#surveiller(perime); } };
        if (channel.readyState === 'open') pret(); else channel.addEventListener('open', pret);
        channel.addEventListener('close', () => { if (!perime()) this.#couper('La liaison avec la Deck s’est fermée.'); });
      });
      pair.addEventListener('connectionstatechange', () => {
        if (!perime() && pair.connectionState === 'failed') this.#couper('La liaison avec la Deck est perdue.');
      });

      const candidats = [];
      pair.addEventListener('icecandidate', ({ candidate }) => {
        if (candidate?.candidate) { candidats.push(candidate.candidate); this.#envoyerCandidats(candidats); }
      });
      await pair.setLocalDescription(await pair.createOffer());
      const options = {
        'app-id': app, 'mode': `${largeur}x${hauteur}x${images}`, 'bitrate': debit,
        // 1 = H.264 8 bits : décodé par la puce de l'iPhone, encodé par celle de la Deck.
        'preferred-codec': 1, 'hdr': 0, 'local-audio-play-mode': 1, 'host-id': machine,
      };
      // Attributs de session : après l'en-tête, avant le premier média.
      const sdp = pair.localDescription.sdp.replace(/\r\nm=/,
        `\r\n${Object.entries(options).map(([k, v]) => `a=x-moonlight-${k}:${v}`).join('\r\n')}\r\nm=`);
      const r = await appeler(`${API}/host/stream/webrtc`, { methode: 'POST', corps: sdp, type: 'application/sdp', delai: 60000 });
      if (perime()) {
        const oubliee = r.headers.get('Location');
        if (oubliee) appeler(oubliee, { methode: 'DELETE' }).catch(() => {});
        return;
      }
      if (!r.ok) throw new Souci(`Sunshine a refusé d’ouvrir le bureau. Regarde si la Deck demande quel écran partager, et ferme les autres sessions Moonlight. (code ${r.status})`);
      this.#adresse = r.headers.get('Location');
      await pair.setRemoteDescription({ type: 'answer', sdp: preferer(await r.text()) });
      this.#envoyerCandidats(candidats);
      setTimeout(() => { if (!perime() && !this.reliee) this.#couper('La Deck répond, mais la liaison directe ne s’ouvre pas (UDP 47800 à 47809).'); }, 15000);
    } catch (e) {
      if (!perime()) this.#couper(e instanceof Souci ? e.message : `Erreur inattendue : ${e.message}`, e.connexionRequise);
    }
  }

  #envoyerCandidats(candidats) {
    if (!this.#adresse || !candidats.length) return;
    const corps = candidats.splice(0).map((c) => `a=${c}`).join('\r\n');
    appeler(this.#adresse, { methode: 'PATCH', corps, type: 'application/trickle-ice-sdpfrag' }).catch(() => {});
  }

  /**
   * Si l'iPhone quitte le Wi-Fi de la maison en pleine session, il passe par le tunnel,
   * mais le serveur continue d'envoyer l'image au Wi-Fi : on rouvre la session.
   */
  #surveiller(perime) {
    let direct = false, vues = 0;
    clearInterval(this.#ronde);
    this.#ronde = setInterval(async () => {
      const m = await this.mesures().catch(() => null);
      if (perime() || !m) return;
      if (vues && m.decodees === vues && !document.hidden) this.figee++;   // une seconde sans image
      vues = m.decodees;
      if (m.chemin === 'Wi-Fi direct') direct = true;
      else if (direct && m.chemin === 'Tailscale') this.#couper('L’iPhone a changé de réseau.');
    }, 1000);
  }

  coupures = 0; figee = 0;   // depuis l'ouverture de l'app, pour les Réglages
  #couper(raison, connexionRequise = false) { if (this.#canal) this.coupures++; this.fermer(); this.surEtat('coupee', raison, connexionRequise); }

  /** Ferme la session. keepalive : la demande part même si iOS suspend l'app. */
  fermer() {
    this.#numero++; clearInterval(this.#ronde);
    const adresse = this.#adresse;
    this.#pair?.close();
    this.#pair = this.#canal = this.#adresse = null;
    if (adresse) appeler(adresse, { methode: 'DELETE', keepalive: true }).catch(() => {});
  }

  /** Ce que l'iPhone reçoit vraiment, pour les Réglages. */
  async mesures() {
    const stats = await this.#pair?.getStats();
    if (!stats) return null;
    const liste = [...stats.values()];
    const v = liste.find((s) => s.type === 'inbound-rtp' && s.kind === 'video');
    const choisie = liste.find((s) => s.type === 'transport')?.selectedCandidatePairId;
    const voie = stats.get(choisie) ?? liste.find((s) => s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded');
    const deck = stats.get(voie?.remoteCandidateId)?.address;
    return v && {
      largeur: v.frameWidth ?? 0, hauteur: v.frameHeight ?? 0, images: Math.round(v.framesPerSecond ?? 0),
      decodees: v.framesDecoded ?? 0, perdus: v.packetsLost ?? 0, reseau: Math.round((voie?.currentRoundTripTime ?? 0) * 1000),
      chemin: !deck ? 'inconnu' : parTailscale(deck) ? 'Tailscale' : 'Wi-Fi direct',
      recus: v.bytesReceived ?? 0,
      tampon: v.jitterBufferEmittedCount ? Math.round(v.jitterBufferDelay / v.jitterBufferEmittedCount * 1000) : 0,
    };
  }

  envoyer(paquet) {
    if (!this.reliee) return false;
    this.#canal.send(paquet);
    return true;
  }
}

/**
 * Traduit les gestes du trackpad. Par défaut le curseur est « placé » : il reste
 * dans l'écran diffusé. En mode libre, il est « poussé » et peut changer d'écran.
 */
export class Souris {
  // Unités dix fois plus fines que le pixel, pour des gestes lents bien lisses.
  static FIN = 10;
  // Linux (libinput) prend un « relâché puis appuyé » de moins de 25 ms pour un faux contact et
  // l'efface. On garde de la marge : le réseau peut resserrer deux paquets.
  static ENTRE_MS = 60; static APPUI_MS = 30;
  /** surCurseur reçoit la position voulue (de 0 à 1), avant même l'envoi. */
  constructor(envoyer, surCurseur = () => {}, largeur = 1280, hauteur = 800) {
    this.envoyer = envoyer; this.surCurseur = surCurseur; this.l = largeur; this.h = hauteur; this.libre = false;
    this.file = []; this.reprise = 0; this.boutons = {};   // bouton → { bas, t }
    this.recentrer();
  }
  recentrer() {
    clearTimeout(this.reprise); this.reprise = 0; this.file = []; this.boutons = {};
    this.x = this.l / 2; this.y = this.h / 2;
    this.dx = this.dy = this.vx = this.vy = 0; this.prevu = this.aPlacer = false;
  }
  #placer() { this.envoyer(P.placer(this.x * Souris.FIN, this.y * Souris.FIN, this.l * Souris.FIN, this.h * Souris.FIN)); }
  /** Millisecondes à attendre avant cet appui ou ce relâchement. */
  #delai(e) {
    const b = e.type === 'bouton' && this.boutons[e.bouton];
    return b && b.bas !== e.bas ? Math.max(0, b.t + (e.bas ? Souris.ENTRE_MS : Souris.APPUI_MS) - performance.now()) : 0;
  }
  /** apres : appelé une fois l'événement parti. L'ordre des gestes est toujours gardé. */
  recevoir(e, apres) {
    this.file.push([e, apres]);
    if (!this.reprise && !this.enCours) this.#avancer();
  }
  #avancer(tout = false) {
    clearTimeout(this.reprise); this.reprise = 0;
    while (this.file.length) {
      const [e, apres] = this.file[0], d = tout ? 0 : this.#delai(e);
      if (d > 0) { this.reprise = setTimeout(() => this.#avancer(), Math.ceil(d)); return; }
      this.file.shift(); this.#traiter(e);
      this.enCours = true; try { apres?.(); } finally { this.enCours = false; }
    }
  }
  /** Envoie tout de suite ce qui attend : avant une touche, une rotation, une mise en veille. */
  forcer() { if (!this.enCours) this.#avancer(true); this.vider(); }
  #traiter(e) {
    if (e.type === 'bouton') {
      this.vider(); this.envoyer(P.bouton(e.bouton, e.bas)); this.boutons[e.bouton] = { bas: e.bas, t: performance.now() };
      return;
    }
    if (e.type === 'placer') {      // image tactile : position directe
      this.x = Math.min(e.x * this.l, this.l - 1 / Souris.FIN); this.y = Math.min(e.y * this.h, this.h - 1 / Souris.FIN);
      this.dx = this.dy = 0; this.aPlacer = true;
    } else if (e.type === 'deplacer') { this.dx += e.dx; this.dy += e.dy; } else { this.vx += e.dx; this.vy += e.dy; }
    if (!this.libre && e.type !== 'defiler') {
      const borne = (v, max) => Math.min(max, Math.max(0, v));
      this.surCurseur(borne(this.x + this.dx, this.l) / this.l, borne(this.y + this.dy, this.h) / this.h);
    }
    // Un seul paquet par image, même si l'écran envoie plusieurs mouvements.
    if (!this.prevu) { this.prevu = true; requestAnimationFrame(() => this.vider()); }
  }
  vider() {
    this.prevu = false;
    if (this.aPlacer) { this.aPlacer = false; this.#placer(); }
    if (this.libre) {
      const x = Math.trunc(this.dx), y = Math.trunc(this.dy);
      if (x || y) { this.envoyer(P.deplacer(x, y)); this.dx -= x; this.dy -= y; }
    } else if (this.dx || this.dy) {
      this.x = Math.max(0, Math.min(this.l - 1 / Souris.FIN, this.x + this.dx));
      this.y = Math.max(0, Math.min(this.h - 1 / Souris.FIN, this.y + this.dy));
      this.dx = this.dy = 0;
      this.#placer();
    }
    // Le contenu suit les doigts. 120 = un cran, soit environ 30 points de geste.
    const v = Math.trunc(this.vy * 4), h = Math.trunc(-this.vx * 4);
    if (v) { this.envoyer(P.defilerV(v)); this.vy -= v / 4; }
    if (h) { this.envoyer(P.defilerH(h)); this.vx += h / 4; }
  }
}
