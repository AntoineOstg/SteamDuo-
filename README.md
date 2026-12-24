# SteamDuo

PWA qui transforme un iPhone Duo en « ordinateur portable » pour piloter une
Steam Deck en mode Bureau : l'écran de la Deck en haut, un clavier AZERTY et un
trackpad en bas.

> **État : étape 4 sur 5. L'image, le clavier et le trackpad sont reliés. SteamDuo
> se lance encore à la main.**

| Étape | Contenu | État |
|---|---|---|
| 1 | Audit et architecture : [docs/01-audit-et-architecture.md](docs/01-audit-et-architecture.md) | Validée |
| 2 | Maquette de l'interface : [docs/02-maquette.md](docs/02-maquette.md) | Validée |
| 3 | Clavier et trackpad reliés : [docs/03-clavier-et-trackpad.md](docs/03-clavier-et-trackpad.md) | Essayée sur la Deck ; « Pas de liaison » à éclaircir |
| 4 | Image et choix de l'écran : [docs/04-image.md](docs/04-image.md) | L'image arrive ; la bascule d'écran bloque Sunshine 2026.914 |
| 5 | Installation, lancement automatique, désinstallation | À faire |

## Règles de sécurité

- Réseau local uniquement, aucune redirection de port, aucun serveur STUN/TURN.
- HTTPS et authentification obligatoires.
- Aucun secret dans Git : ils sont créés sur la Deck et exclus par `.gitignore`.
- Aucune commande `sudo` sans explication ni accord préalable.

## Installation

Suis [docs/03-clavier-et-trackpad.md](docs/03-clavier-et-trackpad.md) ; pour mettre
à jour ou dépanner, [docs/04-image.md](docs/04-image.md). Aucun
`sudo` : tout tient dans `~/.local/share/steamduo`, et rien ne démarre tout seul.

## Dossiers

| Dossier | Contenu |
|---|---|
| `application/` | La PWA affichée sur l'iPhone |
| `deck/steamduo.sh` | Installe, associe, démarre et désinstalle sur la Deck |
| `serveur/` | Serveur compilé, son empreinte, le correctif et le script de construction |
| `outils/` | Tests automatiques |

## Désinstallation

```bash
~/.local/share/steamduo/steamduo.sh desinstaller
rm -r ~/steamduo-telechargement
rm -r ~/steamduo-maquette   # si tu avais essayé la maquette
```

Il reste à retirer l'appareil `SteamDuo` dans Sunshine, puis le profil et l'icône
SteamDuo sur l'iPhone.

## Licence

Le projet contient une version modifiée de
[moonlight-web-stream](https://github.com/MrCreativ3001/moonlight-web-stream)
et est donc distribué sous GPL-3.0-or-later. Source du serveur : commit `ba592cac`
d'origine, plus `serveur/steamduo.patch`.
