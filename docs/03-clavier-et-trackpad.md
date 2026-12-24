# Étape 3 : clavier et trackpad reliés à la Deck

L'iPhone pilote maintenant la vraie Deck, en HTTPS et avec une phrase de passe.
L'image arrive avec l'[étape 4](04-image.md).

```mermaid
flowchart LR
  A["iPhone Duo<br>clavier + trackpad"] -- "HTTPS + phrase de passe<br>TCP 8443" --> B["Serveur SteamDuo<br>(sur la Deck)"]
  A -- "touches chiffrées (WebRTC)<br>UDP 47800 à 47809" --> B
  B -- "127.0.0.1" --> C["Sunshine"]
  C -- "clavier et souris virtuels" --> D["KDE, disposition fr"]
```

**L'image à retenir pour l'AZERTY** : SteamDuo n'envoie pas « la lettre A », il
dit « le doigt a appuyé sur la première touche de la rangée du haut ». C'est KDE,
réglé en français, qui répond « ici, c'est un A ». Comme un clavier USB.

## Installer

Il faut que Sunshine soit ouvert et que tu connaisses les identifiants de sa page
`https://localhost:47990`. **Aucun sudo.** Dans Konsole :

```bash
mkdir -p ~/steamduo-telechargement
curl -L https://github.com/AntoineOstg/SteamDuo-/archive/refs/heads/claude/amazing-wozniak-x6694m.tar.gz \
  | tar xz --strip-components=1 -C ~/steamduo-telechargement
~/steamduo-telechargement/deck/steamduo.sh installer
```

Garde la phrase de passe affichée, puis relie SteamDuo à Sunshine :

```bash
~/.local/share/steamduo/steamduo.sh associer
```

Le code à 4 chiffres se tape sur la page de Sunshine, sur la Deck. Il faut y
choisir l'appareil en attente et donner le nom `SteamDuo`.

### Faire confiance au certificat (une fois)

**Analogie** : le certificat est la pièce d'identité de la Deck. Le profil, c'est
toi qui dis à l'iPhone « j'ai vérifié, c'est bien elle ». Personne d'autre ne peut
fabriquer une telle pièce : le tampon (la clé de l'autorité) est détruit aussitôt.

```bash
~/.local/share/steamduo/steamduo.sh certificat
```

Sur l'iPhone :

1. Ouvre dans **Safari** l'adresse affichée et autorise le téléchargement.
2. Réglages > **Profil téléchargé** > Plus de détails : compare l'empreinte
   SHA-256 avec celle de Konsole. Différente ? N'installe pas.
3. Installe le profil.
4. Réglages > Général > Informations > **Réglages de confiance des certificats** :
   active « SteamDuo ».
5. Dans Konsole : `Ctrl+C`.

### Démarrer

```bash
~/.local/share/steamduo/steamduo.sh demarrer
```

1. Sur l'iPhone, supprime l'ancienne icône de la maquette.
2. Ouvre `https://192.168.1.98:8443` dans Safari. Aucun avertissement ne doit
   apparaître ; s'il y en a un, arrête-toi là.
3. Partager > **Sur l'écran d'accueil**, puis ouvre l'icône et entre la phrase.

La Deck peut demander quel écran partager : choisis **eDP-1**.

## À vérifier toi-même

- [ ] Pas d'avertissement de certificat, et « Relié à la Deck » s'affiche.
- [ ] Dans Kate, tape :
      `azertyuiop qsdfghjklm wxcvbn`, puis `é è ç à ù`, puis `& " ' ( - _ ) = , ; : ! < * $`
- [ ] Avec Maj : `1234567890 ° + % µ £ ? . / § >`
- [ ] Avec AltGr : `~ # { [ | \ ^ @ ] } €` et l'accent grave.
- [ ] `^` puis `e` donne `ê` ; `¨` (Maj + `^`) puis `i` donne `ï`.
- [ ] Ctrl + C, Ctrl + V, Alt + Tab, et Win ouvre le menu.
- [ ] Une lettre maintenue se répète, puis s'arrête quand tu lèves le doigt.
- [ ] Le curseur suit le doigt et reste sur l'écran de la Deck (eDP-1).
- [ ] Clic gauche, clic droit (tape à deux doigts), défilement, glisser-déposer.
- [ ] Maintiens Maj, reviens à l'accueil d'iOS, puis tape sur un vrai clavier :
      rien n'est resté en majuscules.

## Si ça coince

| Ce que tu vois | À faire |
|---|---|
| « La Deck ne répond pas » | Même Wi-Fi ? La fenêtre Konsole est-elle ouverte ? |
| « Sunshine n'est pas associé » | `steamduo.sh associer` |
| « La liaison directe ne s'ouvre pas » | Pare-feu ou « isolation des clients » du Wi-Fi |
| De mauvaises lettres | Réglages de KDE > Clavier : « Français » doit être actif |
| Le curseur va sur un mauvais écran | Dis-le-moi, avec la sortie de `kscreen-doctor -o`. En attendant : Réglages > désactive « Curseur limité à l'image » |
| L'adresse de la Deck a changé | Réserve-la dans ta box, sinon relance `installer` depuis le dossier téléchargé, puis `certificat` |

## Ce qui est installé

Tout est dans `~/.local/share/steamduo`, lisible par toi seul : le serveur,
l'application, le certificat, la configuration et le compte (phrase hachée).
Rien ne démarre tout seul : fermer Konsole arrête SteamDuo.

| Commande | Effet |
|---|---|
| `installer` | Installe ou met à jour ; garde le compte et l'association |
| `associer` | Relie SteamDuo à Sunshine |
| `certificat` | Propose le certificat public à l'iPhone, le temps de la commande |
| `ecrans` | Autorise les écrans à afficher (redémarre Sunshine) |
| `diagnostic` | Cherche ce qui bloque, sans rien modifier |
| `lancer`, `arreter`, `automatique oui` ou `non` | Voir l'[étape 5](05-lancement.md) |
| `demarrer` | Lance SteamDuo ; `Ctrl+C` l'arrête |
| `mot-de-passe` | Nouvelle phrase ; toutes les connexions sont coupées |
| `desinstaller` | Supprime tout |

## Désinstaller

```bash
~/.local/share/steamduo/steamduo.sh desinstaller
rm -r ~/steamduo-telechargement
```

Puis :

- Sunshine > Troubleshooting : retire l'appareil `SteamDuo`.
- iPhone > Réglages > Général > VPN et gestion de l'appareil : supprime le
  profil SteamDuo.
- Supprime l'icône SteamDuo.

## Sécurité

- Écoute seulement sur l'adresse locale de la Deck, jamais sur toutes les
  interfaces. Aucun serveur STUN/TURN, aucune redirection de port.
- Après 5 erreurs, l'adresse qui se trompe attend 30 secondes, puis le double à
  chaque fois, jusqu'à une heure.
- Le compte est créé avec un serveur limité à `127.0.0.1` ; ensuite, plus aucun
  compte ne peut être créé sans être connecté.
- La connexion est retenue 30 jours sur l'iPhone. IPhone perdu : `mot-de-passe`.
- **Quiconque a la phrase de passe contrôle la Deck**, comme avec un vrai clavier.

### Le serveur

`serveur/steamduo-serveur.gz` est compilé depuis moonlight-web-stream 3.1.1
(commit `ba592cac`) et [`steamduo.patch`](../serveur/steamduo.patch) :

- limite des essais de connexion ;
- HTTP/2 retiré, car la version de `h2` utilisée a une faille connue ;
- bibliothèque `url` mise à jour ;
- connexions gardées après un redémarrage, sous forme d'empreintes ;
- en-têtes interdisant d'encadrer la page ou d'y charger du code extérieur.

`serveur/construire.sh` refait la compilation. L'empreinte SHA-256 détecte un
fichier abîmé ; elle ne protège pas d'un dépôt GitHub piraté.

Alertes restantes de `cargo audit` : `rsa` (RUSTSEC-2023-0071, mesure de temps
sur la clé d'association, sans correctif stable ; l'échange reste interne à la
Deck) et `cookie` (RUSTSEC-2026-0594, touche les cookies chiffrés, que ce serveur
n'utilise pas).

## Ce qui a été testé, et ce qui ne l'a pas été

`outils/tester-liaison.cjs` joue les gestes dans Chromium et lit le texte obtenu à
l'autre bout. Il passe avec **Sunshine 2026.914.233613**, la version de la Deck :
tous les caractères AZERTY, touches mortes, modificateurs, 27 touches spéciales,
souris, retour après mise en arrière-plan, coupure brutale.

Ce laboratoire remplace trois choses que seule ta Deck possède : `/dev/uinput`
est simulé, un serveur X en disposition `fr` tient lieu de KDE Wayland, et il n'a
qu'un écran. **Restent donc à confirmer** : Safari sur le Duo, le profil de
certificat, KDE Wayland, le Wi-Fi réel et le curseur avec trois écrans.
