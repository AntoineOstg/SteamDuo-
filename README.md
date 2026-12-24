# SteamDuo

PWA qui transforme un iPhone Duo en « ordinateur portable » pour piloter une
Steam Deck en mode Bureau : l'écran de la Deck en haut, un clavier AZERTY et un
trackpad en bas.

> **État : étape 1 sur 5 (audit et plan). Rien n'est encore installable.**

| Étape | Contenu | État |
|---|---|---|
| 1 | Audit et architecture : [docs/01-audit-et-architecture.md](docs/01-audit-et-architecture.md) | Rédigée, en attente d'accord |
| 2 | Maquette de l'interface, testée sur le Duo | À faire |
| 3 | Clavier et trackpad reliés à la Deck | À faire |
| 4 | Flux vidéo et choix de l'écran | À faire |
| 5 | Installation, lancement automatique, désinstallation | À faire |

## Règles de sécurité

- Réseau local uniquement, aucune redirection de port, aucun serveur STUN/TURN.
- HTTPS et authentification obligatoires.
- Aucun secret dans Git : ils sont créés sur la Deck et exclus par `.gitignore`.
- Aucune commande `sudo` sans explication ni accord préalable.

## Désinstallation

Rien n'est installé à ce stade. La procédure complète sera livrée avec
l'étape 5 ; son contenu prévu figure dans le document d'architecture.

## Licence

Le projet réutilisera du code de
[moonlight-web-stream](https://github.com/MrCreativ3001/moonlight-web-stream)
et sera donc distribué sous GPL-3.0-or-later.
