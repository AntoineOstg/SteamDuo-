# Étape 5 : lancer SteamDuo d'un double-clic

L'icône **SteamDuo** du bureau lance Sunshine et SteamDuo, sans fenêtre Konsole.

**Analogie** : c'est le bouton d'allumage d'une chaîne hi-fi. Un seul geste, et tous
les appareils s'allument dans le bon ordre. Si l'un s'éteint, il se rallume.

```mermaid
flowchart LR
  A["Double-clic"] --> C["steamduo.sh lancer"]
  B["Ouverture du mode Bureau<br>(si tu l'as choisi)"] --> C
  C --> D["Sunshine<br>s'il n'est pas déjà ouvert"]
  C --> E["Serveur SteamDuo"]
  D -. "plantage : relance après 5 s" .-> D
  E -. "plantage : relance après 5 s" .-> E
```

## Installer ou mettre à jour

```bash
mkdir -p ~/steamduo-telechargement
curl -L https://github.com/AntoineOstg/SteamDuo-/archive/refs/heads/claude/amazing-wozniak-x6694m.tar.gz \
  | tar xz --strip-components=1 -C ~/steamduo-telechargement
~/steamduo-telechargement/deck/steamduo.sh installer
```

L'installation pose l'icône et demande si SteamDuo doit se lancer tout seul en mode
Bureau. Lors de la toute première installation, lance ensuite `associer` puis
`certificat`, comme expliqué dans [03-clavier-et-trackpad.md](03-clavier-et-trackpad.md).

## Utiliser

| Geste | Effet |
|---|---|
| Double-clic sur l'icône | Lance tout ; une notification dit « Prêt » |
| Double-clic quand ça tourne | Propose d'arrêter |
| Clic droit sur l'icône du menu | Arrêter, choisir les écrans, diagnostic |

Pour changer d'avis sur le démarrage automatique :

```bash
~/.local/share/steamduo/steamduo.sh automatique oui   # ou : non
```

Il ne concerne que le mode Bureau. En passant au mode Jeu, SteamDuo et le Sunshine
qu'il a lancé doivent s'arrêter. Un Sunshine ouvert autrement n'est pas touché.

## Changer l'icône sur l'iPhone

iOS garde en général l'image du jour où l'app a été ajoutée. Pour voir la nouvelle :
vérifie d'abord que ta phrase de passe est dans l'app Mots de passe, supprime
SteamDuo de l'écran d'accueil, ouvre `https://192.168.1.98:8443` dans Safari, puis
Partager > Sur l'écran d'accueil. Le certificat reste en place.

L'icône est dessinée par `outils/icone.py` et rendue par `outils/icone.cjs`.

## Si ça coince

- **« L'adresse de la Deck a changé »** : le certificat est lié à l'adresse. L'[accès à
  distance](06-acces-a-distance.md) supprime ce problème. Sinon, réserve
  `192.168.1.98` à la Deck dans ta box (bail DHCP fixe), ou relance `installer` puis
  `certificat`.
- **« Sunshine ne répond pas »** : KDE attend peut-être que tu choisisses un écran.
- Après cinq plantages en deux minutes, la relance s'arrête. Double-clique à nouveau.

## Désinstaller

```bash
~/.local/share/steamduo/steamduo.sh desinstaller
```

La commande arrête SteamDuo, affiche ce qu'elle va supprimer et demande ton accord :

- `~/.local/share/steamduo`
- l'icône du bureau et `~/.local/share/applications/steamduo.desktop`
- `~/.config/autostart/steamduo.desktop`
- `~/.config/systemd/user/steamduo.service` et `steamduo-sunshine.service`

Si tu as installé la préversion de Sunshine, retire-la d'abord :
`~/steamduo-telechargement/deck/sunshine-preversion.sh retirer`.

## À vérifier toi-même

- [ ] Le double-clic affiche « Prêt », puis l'iPhone se connecte.
- [ ] Un second double-clic propose d'arrêter.
- [ ] Après un redémarrage de la Deck en mode Bureau, tout se lance seul (si choisi).
- [ ] Après un passage en mode Jeu puis un retour, l'iPhone se reconnecte.
- [ ] Après une mise en veille de la Deck, l'iPhone se reconnecte.

## Ce qui a été testé

Avec un vrai systemd utilisateur : lancement, relance après plantage des deux
programmes, arrêt, fin de session, démarrage automatique, Sunshine déjà ouvert,
changement d'adresse, mise à jour en marche, `ecrans` et désinstallation sans reste.

**Imités** : Sunshine et les fenêtres de KDE. **Non testé** : l'icône dans Plasma, le
mode Jeu et la mise en veille.
