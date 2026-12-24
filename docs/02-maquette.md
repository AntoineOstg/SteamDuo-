# Étape 2 : essayer la maquette sur le Duo

La maquette montre l'interface complète avec un **faux bureau** de 1280 × 800.
Elle n'envoie rien à la Deck : elle s'affiche seulement depuis elle.

## Lancer

Sur la Deck, dans Konsole :

```bash
mkdir -p ~/steamduo-maquette
curl -L https://github.com/AntoineOstg/SteamDuo-/archive/refs/heads/claude/amazing-wozniak-x6694m.tar.gz \
  | tar xz --strip-components=1 -C ~/steamduo-maquette
python3 -m http.server 8420 --bind 192.168.1.98 --directory ~/steamduo-maquette/maquette
```

Laisse Konsole ouvert. `Ctrl+C` arrête tout.

Ce petit serveur est en HTTP, sans mot de passe : il ne publie que les fichiers
de la maquette, déjà publics, et seulement sur l'adresse locale. HTTPS et
l'authentification arrivent à l'étape 3, avant tout accès au clavier de la Deck.

Sur l'iPhone, avec le même Wi-Fi :

1. Ouvre `http://192.168.1.98:8420` dans **Safari**.
2. Partager > **Sur l'écran d'accueil**, en gardant l'ouverture comme app web.
3. Lance SteamDuo depuis l'icône, ouvre le Duo et tourne-le pour que la
   charnière soit horizontale.

## Mettre à jour

Relance la commande `curl` ci-dessus, puis ferme complètement SteamDuo et
rouvre-la. Réglages affiche le numéro de version.

## À vérifier

- [ ] La coupure tombe sur la charnière. Sinon : Réglages, puis glisse
      le trait safran dessus. La position est retenue.
- [ ] Pas de barre Safari, rien de caché par la caméra ou la barre du bas.
- [ ] Les touches sont assez grandes pour taper sans regarder à chaque fois.
- [ ] Maintenir Ctrl + Maj + Alt et une lettre : les quatre s'allument.
- [ ] Un appui bref sur Maj l'arme, deux la verrouillent, trois la relâchent.
- [ ] `é è ç à ù`, puis `^` suivi de `e` pour `ê`.
- [ ] Un doigt déplace, deux font défiler, une tape à deux doigts ouvre le menu.
- [ ] Glisser un fichier : bouton gauche maintenu, ou tape puis glisse aussitôt.
- [ ] Le trackpad va jusqu'en bas ; y faire défiler ne ramène pas à l'accueil.
- [ ] L'image prend toute la largeur ; l'heure ne gêne pas trop. Sinon :
      Réglages > Toute la largeur.
- [ ] Le texte du faux bureau reste lisible.
- [ ] Aucun geste d'iOS ne se déclenche par erreur (zoom, loupe, sélection).

## Supprimer

`Ctrl+C` dans Konsole, puis `rm -r ~/steamduo-maquette`. Sur l'iPhone, supprime
l'icône SteamDuo.

## Tests automatiques

`outils/tester-maquette.cjs` vérifie la frappe AZERTY, les modificateurs, les
gestes et la coupure dans Chromium, en 669 × 951. Il ne prouve rien sur Safari,
la charnière ou le confort de frappe.

## Mesures relevées sur le Duo

iOS avec Safari 27.3, app ouverte depuis l'écran d'accueil, charnière horizontale :

| Mesure | Valeur | Remarque |
|---|---|---|
| Page annoncée | 669 × 869 | Trop courte de 82 points |
| Écran réel | 669 × 951 | 869 + la marge haute de 82 |
| `screen` | 461 × 678 | Écran extérieur, inutilisable ici |
| Marges haut et bas | 82 et 34 | |
| Pli réglé à la main | 470,5 | Milieu théorique : 475,5 |
| Viewport Segments, Device Posture | Non disponibles | La coupure n'en dépend pas |

`outils/tester-duo.cjs` reproduit ces valeurs.
