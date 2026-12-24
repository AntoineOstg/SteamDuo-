# SteamDuo

PWA qui transforme un iPhone Duo en « ordinateur portable » pour piloter une
Steam Deck en mode Bureau : l'écran de la Deck en haut, un clavier AZERTY et un
trackpad en bas.

> **État : étape 5 sur 5. Tout se lance d'un double-clic ou à l'ouverture du mode
> Bureau. L'étape 5 reste à essayer sur la Deck.**

| Étape | Contenu | État |
|---|---|---|
| 1 | Audit et architecture : [docs/01-audit-et-architecture.md](docs/01-audit-et-architecture.md) | Validée |
| 2 | Maquette de l'interface : [docs/02-maquette.md](docs/02-maquette.md) | Validée |
| 3 | Clavier et trackpad reliés : [docs/03-clavier-et-trackpad.md](docs/03-clavier-et-trackpad.md) | Validée |
| 4 | Image et choix de l'écran : [docs/04-image.md](docs/04-image.md) | Validée avec la préversion 2026.1222 de Sunshine |
| 5 | Icône, lancement automatique, désinstallation : [docs/05-lancement.md](docs/05-lancement.md) | Testée en laboratoire, à essayer sur la Deck |

## Règles de sécurité

- Réseau local uniquement, aucune redirection de port, aucun serveur STUN/TURN.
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
d'origine, plus `serveur/steamduo.patch`.
