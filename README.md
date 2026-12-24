# SteamDuo

PWA qui transforme un iPhone Duo en « ordinateur portable » pour piloter une
Steam Deck en mode Bureau : l'écran de la Deck en haut, un clavier AZERTY et un
trackpad en bas.

> **État : étape 2 sur 5. La maquette s'essaie sur le Duo, mais ne pilote pas
> encore la Deck.**

| Étape | Contenu | État |
|---|---|---|
| 1 | Audit et architecture : [docs/01-audit-et-architecture.md](docs/01-audit-et-architecture.md) | Validée |
| 2 | Maquette de l'interface : [docs/02-maquette.md](docs/02-maquette.md) | Testée dans Chromium, à essayer sur le Duo |
| 3 | Clavier et trackpad reliés à la Deck | À faire |
| 4 | Flux vidéo et choix de l'écran | À faire |
| 5 | Installation, lancement automatique, désinstallation | À faire |

## Règles de sécurité

- Réseau local uniquement, aucune redirection de port, aucun serveur STUN/TURN.
- HTTPS et authentification obligatoires.
- Aucun secret dans Git : ils sont créés sur la Deck et exclus par `.gitignore`.
- Aucune commande `sudo` sans explication ni accord préalable.

## Désinstallation

La maquette n'installe rien : supprime le dossier `~/steamduo-maquette` sur la
Deck et l'icône SteamDuo sur l'iPhone. La procédure complète viendra avec
l'étape 5.

## Licence

Le projet réutilisera du code de
[moonlight-web-stream](https://github.com/MrCreativ3001/moonlight-web-stream)
et sera donc distribué sous GPL-3.0-or-later.
