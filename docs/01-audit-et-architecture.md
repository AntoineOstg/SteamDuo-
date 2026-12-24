# Étape 1 : audit et architecture

Audit du 24 décembre 2026, par lecture du code, sans exécuter le projet.

- `moonlight-web-stream` 3.1.1, commit `ba592cac02df8e5bb0ba18f63f50599c88087570`
- `moonlight-common-rust`, commit `a61d76c01a406cfc68dfa88cdeb2e653600089cd`
- Sunshine, commit `75d5886528dd11aece7153979f2592e2a3bd3621` (capture et clavier)

## Verdict

**Bonne base, à condition de garder le serveur, de durcir sa configuration et
de remplacer l'interface.** Je n'ai trouvé aucun code manifestement malveillant.

## Ce qui est suspect ou à corriger

| Gravité | Constat | Réponse prévue |
|---|---|---|
| Haute | Sans configuration, le serveur écoute en HTTP sur toutes les interfaces (`0.0.0.0:8080`) | HTTPS, écoute sur l'IP locale seulement |
| Haute | Le premier visiteur qui se connecte devient administrateur | Créer le compte en écoutant sur `127.0.0.1`, puis désactiver `first_login_create_admin` |
| Haute | Aucune limite aux essais de mot de passe | Phrase de passe longue générée sur la Deck ; limitation à ajouter au serveur |
| Moyenne | Des serveurs STUN de Google sont contactés par défaut et voient l'IP publique | Liste `ice_servers` vide |
| Moyenne | Cookie de session non marqué `Secure` par défaut | `session_cookie_secure: true` |
| Moyenne | Le port UDP de la vidéo écoute sur toutes les interfaces | Petite plage de ports fixe |
| Moyenne | 4 alertes `cargo audit` : `cookie`, `h2`, `rsa`, `url` | Mise à jour si possible, sinon analyse au cas par cas |
| Moyenne | La publication utilise des actions GitHub non figées, dont une sur `@main` ; Docker télécharge « latest » sans vérifier d'empreinte | Ne pas utiliser ces binaires : compiler un commit précis et publier son SHA-256 |
| Faible | 7 alertes `npm audit`, toutes dans les outils de construction | Aucune dans les dépendances livrées au navigateur |
| Faible | `libopus.js` contient du WebAssembly compilé, illisible à l'œil | Ne pas l'embarquer : WebRTC décode l'audio nativement |
| Faible | `ice_server_script` peut lancer un programme | Ne pas le configurer |
| Faible | Le script de certificat produit un certificat de 10 ans sans nom alternatif (SAN) | Ne pas l'utiliser : iOS le refuserait |

### Points positifs

- Mots de passe hachés (PBKDF2-SHA256, 600 000 itérations, sel aléatoire).
- Jetons de session aléatoires de 256 bits, cookie `HttpOnly` et `SameSite=Strict`.
- Données enregistrées avec les droits `0600`.
- Le certificat de Sunshine est mémorisé à l'appairage puis vérifié.
- Aucun script d'installation npm ; les 164 paquets viennent de npm avec empreinte.
- Aucune télémétrie trouvée.

### Limites de l'audit

J'ai lu les parties sensibles (authentification, réseau, configuration, scripts,
clavier) et cherché des motifs dangereux dans le reste. Je n'ai pas lu les 399
dépendances Rust une à une ni vérifié les binaires publiés.

## Architecture proposée

```mermaid
flowchart LR
  subgraph Duo["iPhone Duo : PWA SteamDuo"]
    V["Moitié haute<br/>vidéo"]
    K["Moitié basse<br/>AZERTY + trackpad"]
  end
  subgraph Deck["Steam Deck : tout dans le dossier personnel"]
    W["Serveur moonlight-web<br/>HTTPS + authentification"]
    S["Sunshine (Flatpak)"]
    P["Portail XDG / KWin<br/>un seul écran"]
    I["Clavier et souris virtuels"]
  end
  P -->|images| S
  S -->|vidéo H.264| W
  W -->|WebRTC chiffré| V
  K -->|canal de données WebRTC| W
  W -->|protocole Moonlight| S
  S --> I
```

| Option | Avantage | Inconvénient |
|---|---|---|
| **A. Serveur existant + interface SteamDuo (recommandée)** | Le code difficile (WebRTC, protocole) est déjà écrit | Licence GPL-3.0, versions à suivre |
| B. Garder aussi l'interface d'origine | Plus rapide | Son clavier est US, conçu pour la souris, une touche à la fois |
| C. Tout écrire | Contrôle total | Des mois de travail et davantage de risques de sécurité |

## Points techniques

### AZERTY

Le navigateur envoie la **position** d'une touche, pas une lettre. La Deck, en
disposition française, choisit le caractère :

```
Duo : touche « A »  →  code de position « Q » américain  →  KDE en français  →  a
```

La disposition de KDE doit donc être le français. Dans Sunshine, la touche `!`
demande une vérification : le code Windows `VK_OEM_8` n'est pas dans la table
Linux, il faut donc envoyer la position (`Slash`). Test réel à l'étape 3.

### Choix de l'écran

La version Flatpak de Sunshine ne prend pas en charge la capture KMS et
déconseille `kwin`. Il reste le **portail** : KDE demande quel écran partager.

Le diagnostic du 24 décembre 2026 (SteamOS 3.9.5, Sunshine 2026.914.233613)
précise la cause : au premier accord, KDE a remis à Sunshine un **jeton**, relu à
chaque démarrage. Dans le dernier journal, ce jeton ne donne accès qu'à `eDP-1`,
l'écran intégré. Changer `output_name` ne suffit donc pas : il faut effacer le
jeton (Sunshine > Troubleshooting > Reset XDG Portal Capture), puis choisir
l'écran dans la fenêtre de KDE.

**Choix retenu : `eDP-1`**, 1280 × 800. C'est l'écran déjà mémorisé, il n'y a donc
rien à réinitialiser. Depuis l'étape 4, on peut en autoriser plusieurs et passer de
l'un à l'autre : voir [04-image.md](04-image.md).

### Trackpad et plusieurs écrans

En déplacement relatif, le curseur peut sortir de l'écran diffusé. Je prévois un
curseur en position absolue, limité à cet écran, à tester à l'étape 3.

### HTTPS sur le réseau local

Un certificat public n'est pas prévu pour une adresse comme `192.168.1.98`. Je
propose une petite autorité de certification créée sur la Deck et approuvée sur
l'iPhone. Sa clé pourrait servir à imiter d'autres sites : elle sera limitée à
l'IP de la Deck si iOS l'accepte, puis supprimée après signature.

### Charnière

Le Duo tourné d'un quart de tour place la charnière à l'horizontale. La maquette
coupera l'écran au milieu en CSS standard et affichera les dimensions mesurées.
Viewport Segments et Device Posture ne serviront que si Safari les expose.

## Modifications du système

Rien n'est prévu hors du dossier personnel. Le diagnostic montre que
l'utilisateur `deck` a déjà accès à `/dev/uinput`, nécessaire au clavier et à la
souris virtuels, et que KDE est déjà réglé en français. Aucun `sudo` n'est donc
prévu à ce stade.

## Désinstallation prévue

1. Arrêter et supprimer le service utilisateur SteamDuo.
2. Supprimer son dossier, donc ses mots de passe et certificats.
3. Retirer l'appareil appairé dans Sunshine.
4. Sur l'iPhone, supprimer l'app et le profil de certificat.
