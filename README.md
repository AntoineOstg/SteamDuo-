# SteamDuo

PWA qui transforme un iPhone Duo en « ordinateur portable » pour piloter une
Steam Deck en mode Bureau : l'écran de la Deck en haut, un clavier AZERTY et un
trackpad en bas.

> **État : les cinq étapes sont faites. L'accès à distance, ajouté ensuite, est testé en
> laboratoire et reste à essayer sur la Deck et l'iPhone.**

| Étape | Contenu | État |
|---|---|---|
| 1 | Audit et architecture : [docs/01-audit-et-architecture.md](docs/01-audit-et-architecture.md) | Validée |
| 2 | Maquette de l'interface : [docs/02-maquette.md](docs/02-maquette.md) | Validée |
| 3 | Clavier et trackpad reliés : [docs/03-clavier-et-trackpad.md](docs/03-clavier-et-trackpad.md) | Validée |
| 4 | Image et choix de l'écran : [docs/04-image.md](docs/04-image.md) | Validée avec la préversion 2026.1222 de Sunshine |
| 5 | Icône, lancement automatique, désinstallation : [docs/05-lancement.md](docs/05-lancement.md) | Double-clic validé ; mode Jeu et veille à vérifier |
| + | Accès à distance par Tailscale : [docs/06-acces-a-distance.md](docs/06-acces-a-distance.md) | Testé en laboratoire, à essayer |

## Règles de sécurité

- Réseau local uniquement par défaut. L'accès à distance, facultatif, passe par un
  réseau privé Tailscale. Jamais de redirection de port.
- HTTPS et authentification obligatoires.
- Aucun secret dans Git : ils sont créés sur la Deck et exclus par `.gitignore`.
- Aucune commande `sudo` sans explication ni accord préalable.

## Installation

Suis [docs/05-lancement.md](docs/05-lancement.md). Pour dépanner l'image ou changer
d'écran : [docs/04-image.md](docs/04-image.md).

Aucun `sudo`. Tout tient dans ton dossier personnel, et le lancement automatique
n'est activé que si tu réponds oui.

## Dossiers

| Dossier | Contenu |
|---|---|
| `application/` | La PWA affichée sur l'iPhone |
| `deck/steamduo.sh` | Installe, associe, démarre et désinstalle sur la Deck |
| `deck/sunshine-preversion.sh` | Installe ou retire la préversion corrigée de Sunshine |
| `serveur/` | Serveur compilé, son empreinte, le correctif et le script de construction |
| `tunnel/` | Tunnel Tailscale limité aux ports de SteamDuo : code, programme et empreinte |
| `outils/` | Tests automatiques |

## Désinstallation

```bash
~/.local/share/steamduo/steamduo.sh desinstaller
rm -r ~/steamduo-telechargement
rm -r ~/steamduo-maquette   # si tu avais essayé la maquette
```

La liste exacte de ce qui est supprimé est dans [docs/05-lancement.md](docs/05-lancement.md).
Il reste à retirer l'appareil `SteamDuo` dans Sunshine, puis le profil et l'icône
SteamDuo sur l'iPhone.

## Licence

Le projet contient une version modifiée de
[moonlight-web-stream](https://github.com/MrCreativ3001/moonlight-web-stream)
et est donc distribué sous GPL-3.0-or-later. Source du serveur : commit `ba592cac`
d'origine, plus `serveur/steamduo.patch`. Le tunnel utilise la bibliothèque
[Tailscale](https://github.com/tailscale/tailscale) (BSD 3-Clause, © Tailscale Inc &
contributors).
