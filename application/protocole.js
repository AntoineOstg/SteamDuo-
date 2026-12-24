// Paquets du canal « moonlight.control », en JavaScript pur (sans WASM).
// Format : type (u16 LE), longueur (u16 LE), taille (u32 BE), action (u32 LE), données.
// Référence : moonlight-common-rust a61d76c, crates/types/src/control/packet.rs.

const TYPE_ENTREE = 0x0206;

function paquet(action, octets, remplir) {
  const v = new DataView(new ArrayBuffer(12 + octets));
  v.setUint16(0, TYPE_ENTREE, true);
  v.setUint16(2, 8 + octets, true);
  v.setUint32(4, 4 + octets);
  v.setUint32(8, action, true);
  remplir(v);
  return new Uint8Array(v.buffer);
}
const i16 = (n) => Math.max(-32768, Math.min(32767, Math.round(n)));

/** code = KeyboardEvent.code. Le champ « modificateurs » reste à 0 : Ctrl, Alt…
 *  sont envoyés comme de vraies touches, sinon Sunshine en rajouterait. */
export const touche = (code, bas) => paquet(bas ? 3 : 4, 6, (v) => v.setUint16(13, VK[code], true));
export const deplacer = (dx, dy) => paquet(7, 4, (v) => { v.setInt16(12, i16(dx)); v.setInt16(14, i16(dy)); });
export const placer = (x, y, l, h) => paquet(5, 10, (v) => {
  v.setInt16(12, i16(x)); v.setInt16(14, i16(y)); v.setInt16(18, l); v.setInt16(20, h);
});
export const BOUTONS = { gauche: 1, milieu: 2, droit: 3 };
export const bouton = (nom, bas) => paquet(bas ? 8 : 9, 1, (v) => v.setUint8(12, BOUTONS[nom]));
/** 120 = un cran de molette. Positif : vers le haut, ou vers la droite. */
export const defilerV = (n) => paquet(10, 6, (v) => { v.setInt16(12, i16(n)); v.setInt16(14, i16(n)); });
export const defilerH = (n) => paquet(0x55000001, 2, (v) => v.setInt16(12, i16(n)));

// Codes Windows que Sunshine traduit en POSITIONS de touches Linux. KDE applique
// ensuite sa disposition : la position « KeyQ » donne « a » en AZERTY.
export const VK = {
  Escape: 0x1b, PrintScreen: 0x2c, Backspace: 0x08, Tab: 0x09, Enter: 0x0d, CapsLock: 0x14,
  Space: 0x20, Delete: 0x2e, ArrowLeft: 0x25, ArrowUp: 0x26, ArrowRight: 0x27, ArrowDown: 0x28,
  ShiftLeft: 0xa0, ShiftRight: 0xa1, ControlLeft: 0xa2, ControlRight: 0xa3,
  AltLeft: 0xa4, AltRight: 0xa5, MetaLeft: 0x5b,
  Backquote: 0xc0, Minus: 0xbd, Equal: 0xbb, BracketLeft: 0xdb, BracketRight: 0xdd,
  Backslash: 0xdc, Semicolon: 0xba, Quote: 0xde, Comma: 0xbc, Period: 0xbe, Slash: 0xbf,
  IntlBackslash: 0xe2,
};
for (let i = 0; i < 26; i++) VK[`Key${String.fromCharCode(65 + i)}`] = 0x41 + i;
for (let i = 0; i < 10; i++) VK[`Digit${i}`] = 0x30 + i;
for (let i = 1; i <= 12; i++) VK[`F${i}`] = 0x6f + i;

/** Ctrl + Alt + Maj + F1…F12 : raccourci interne de Sunshine, jamais transmis à KDE.
 *  Il passe à l'écran n° i parmi ceux que le portail de KDE a autorisés. */
export const changerEcran = (i) => {
  const mods = ['ControlLeft', 'AltLeft', 'ShiftLeft'];
  return [...mods.map((c) => touche(c, true)), touche(`F${i}`, true), touche(`F${i}`, false),
    ...mods.reverse().map((c) => touche(c, false))];
};
