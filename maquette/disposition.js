// Disposition Windows AZERTY (France), sur 15 unités de large.
// « code » suit KeyboardEvent.code : il désigne la POSITION de la touche,
// nommée d'après le clavier américain. La lettre dépend de la Deck.
// Format : [code, largeur, légende, options]
//   légende = "a" (lettre), ["base", "maj", "altgr"] ou texte de fonction.
const f = { fonction: true };
const mod = { fonction: true, modificateur: true };

export const RANGEES = [
  [['Escape', 1.5, 'Échap', f],
   ...Array.from({ length: 12 }, (_, i) => [`F${i + 1}`, 1, `F${i + 1}`, f]),
   ['PrintScreen', 1.5, 'Impr', f]],
  [['Backquote', 1, ['²']], ['Digit1', 1, ['&', '1']], ['Digit2', 1, ['é', '2', '~']],
   ['Digit3', 1, ['"', '3', '#']], ['Digit4', 1, ["'", '4', '{']], ['Digit5', 1, ['(', '5', '[']],
   ['Digit6', 1, ['-', '6', '|']], ['Digit7', 1, ['è', '7', '`']], ['Digit8', 1, ['_', '8', '\\']],
   ['Digit9', 1, ['ç', '9', '^']], ['Digit0', 1, ['à', '0', '@']], ['Minus', 1, [')', '°', ']']],
   ['Equal', 1, ['=', '+', '}']], ['Backspace', 2, 'Effacer', f]],
  [['Tab', 1.5, 'Tab', f],
   ['KeyQ', 1, 'a'], ['KeyW', 1, 'z'], ['KeyE', 1, ['e', 'E', '€']], ['KeyR', 1, 'r'], ['KeyT', 1, 't'],
   ['KeyY', 1, 'y'], ['KeyU', 1, 'u'], ['KeyI', 1, 'i'], ['KeyO', 1, 'o'], ['KeyP', 1, 'p'],
   ['BracketLeft', 1, ['^', '¨'], { morte: true }], ['BracketRight', 1, ['$', '£', '¤']],
   ['Enter', 1.5, 'Entrée', { fonction: true, entree: true }]],
  [['CapsLock', 1.75, 'Verr', f],
   ['KeyA', 1, 'q'], ['KeyS', 1, 's'], ['KeyD', 1, 'd'], ['KeyF', 1, 'f'], ['KeyG', 1, 'g'],
   ['KeyH', 1, 'h'], ['KeyJ', 1, 'j'], ['KeyK', 1, 'k'], ['KeyL', 1, 'l'], ['Semicolon', 1, 'm'],
   ['Quote', 1, ['ù', '%']], ['Backslash', 1, ['*', 'µ']]],
  [['ShiftLeft', 1, 'Maj', mod], ['IntlBackslash', 1, ['<', '>']],
   ['KeyZ', 1, 'w'], ['KeyX', 1, 'x'], ['KeyC', 1, 'c'], ['KeyV', 1, 'v'], ['KeyB', 1, 'b'], ['KeyN', 1, 'n'],
   ['KeyM', 1, [',', '?']], ['Comma', 1, [';', '.']], ['Period', 1, [':', '/']], ['Slash', 1, ['!', '§']],
   ['ShiftRight', 1, 'Maj', mod], ['ArrowUp', 1, '▲', f], ['Delete', 1, 'Sup', f]],
  [['ControlLeft', 1.5, 'Ctrl', mod], ['MetaLeft', 1.25, 'Win', mod], ['AltLeft', 1.25, 'Alt', mod],
   ['Space', 5.5, ' ', {}], ['AltRight', 1.25, 'AltGr', mod], ['ControlRight', 1.25, 'Ctrl', mod],
   ['ArrowLeft', 1, '◀', f], ['ArrowDown', 1, '▼', f], ['ArrowRight', 1, '▶', f]],
];

export const NOMS = {
  ShiftLeft: 'Maj', ShiftRight: 'Maj', ControlLeft: 'Ctrl', ControlRight: 'Ctrl',
  AltLeft: 'Alt', AltRight: 'AltGr', MetaLeft: 'Win',
};

// Sert seulement à la maquette. À l'étape 3, c'est KDE qui choisira le caractère.
export function caractere(touche, { maj, altgr, verr }) {
  const l = touche.legende;
  if (touche.options.fonction) return null;
  if (typeof l === 'string') return altgr ? null : (maj !== verr ? l.toUpperCase() : l);
  if (altgr) return l[2] ?? null;
  if (/^[a-z]$/.test(l[0])) return maj !== verr ? l[1] : l[0];
  return maj ? (l[1] ?? null) : l[0];
}
