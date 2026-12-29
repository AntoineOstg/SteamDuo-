# Étape 4 : l'image de la Deck

L'écran de la Deck s'affiche en direct dans la moitié haute.

**Analogie** : c'est un appel vidéo entre la Deck et l'iPhone, sans passer par
Internet. La Deck se filme avec sa puce vidéo, l'iPhone affiche chaque image dès
qu'elle arrive et renvoie tes gestes par la même ligne.

```mermaid
flowchart LR
  A["Écran eDP-1"] -- "portail de KDE<br>(tu choisis l'écran)" --> B["Sunshine<br>compresse en H.264"]
  B -- "127.0.0.1" --> C["Serveur SteamDuo"]
  C -- "vidéo chiffrée (WebRTC)<br>UDP 47800 à 47809" --> D["iPhone, moitié haute"]
```

Le son reste sur la Deck.

## Mettre à jour

Dans la fenêtre de SteamDuo : `Ctrl+C`. Puis :

```bash
curl -L https://github.com/AntoineOstg/SteamDuo-/archive/refs/heads/claude/amazing-wozniak-x6694m.tar.gz \
  | tar xz --strip-components=1 -C ~/steamduo-telechargement
~/steamduo-telechargement/deck/steamduo.sh installer
~/.local/share/steamduo/steamduo.sh demarrer
```

Le compte, l'association et le certificat sont gardés. Ferme complètement
SteamDuo sur l'iPhone et rouvre-la : Réglages doit afficher **Version 8**. La
phrase de passe est redemandée une dernière fois ; ensuite, la connexion survit
aux redémarrages de la Deck pendant 30 jours.

## « Pas de liaison »

L'app réessaie trois fois toute seule. Si ça continue, **laisse SteamDuo tourner**,
ouvre un deuxième onglet Konsole et lance :

```bash
~/.local/share/steamduo/steamduo.sh diagnostic
```

Cette commande ne modifie rien. Chaque ligne `NON` dit quoi faire.

| Message sous « Pas de liaison » | Cause probable |
|---|---|
| La Deck ne répond pas | Fenêtre `demarrer` fermée, Deck en veille ou autre Wi-Fi |
| Sunshine ne tourne pas | Sunshine n'est pas ouvert : il ne démarre pas encore seul |
| Sunshine n'est pas associé | Lance `associer` |
| Sunshine a refusé d'ouvrir le bureau | La Deck attend que tu choisisses un écran, ou une autre session est ouverte |
| La liaison directe ne s'ouvre pas | Pare-feu, ou isolation des appareils sur le Wi-Fi |

## Choisir l'écran

**Sur l'iPhone** : touche **Écran**, à côté de « Réglages », puis 1, 2 ou 3. Les
numéros vont en principe de gauche à droite, selon la disposition de KDE. Chaque
nouvelle liaison repart de l'écran 1. S'il n'y a que deux écrans autorisés, « Écran 3 »
affiche le deuxième.

**Une seule fois, sur la Deck**, il faut autoriser ces écrans :

```bash
~/.local/share/steamduo/steamduo.sh ecrans
```

**Analogie** : KDE est le portier. Il tient la liste des écrans que Sunshine peut
voir ; le bouton « Écran » choisit seulement parmi cette liste. Aujourd'hui, elle
ne contient sans doute qu'eDP-1.

La commande met de côté l'autorisation actuelle et redémarre Sunshine. KDE ouvre
alors une fenêtre : coche tous les écrans voulus et accepte de retenir ce choix si
KDE le propose. Sans réponse en deux minutes, l'ancienne autorisation est remise.

Un écran autorisé peut être affiché depuis l'iPhone à tout moment ; un écran non
coché reste invisible. Un écran 16:9 garde ses proportions, avec des bandes noires.

### Sunshine se bloque en changeant d'écran

Constaté sur la Deck le 24 décembre 2026 avec Sunshine 2026.914.233613 : 2 secondes
après l'ouverture, SteamDuo demandait un autre écran, puis Sunshine se figeait et
s'arrêtait (`Hang detected!`).

**Analogie** : Sunshine téléphone à KDE pour demander l'écran, mais ne décroche
qu'après avoir posé sa question. Si KDE répond trop vite, la réponse est perdue et
Sunshine attend pour toujours.

La description correspond à un défaut connu, corrigé dans les préversions suivantes
de Sunshine : [PR 6044](https://github.com/LizardByte/Sunshine/pull/6044).
Chaque bascule repose la question à KDE, donc reprend le risque. SteamDuo ne
bascule plus jamais tout seul.

**Sans changer Sunshine** : relance `ecrans` et coche **un seul** écran. Il s'affiche
alors sans bascule. Pour en changer, relance `ecrans`. Le défaut peut encore,
plus rarement, toucher une simple ouverture : rouvre alors Sunshine.

### Essayer la préversion corrigée de Sunshine

La version 2026.1222.190142 contient la correction. C'est une **version de test** ;
elle s'installe à côté de la version stable, sans `sudo` :

```bash
~/steamduo-telechargement/deck/sunshine-preversion.sh installer
```

Le script vérifie l'empreinte du fichier, copie la configuration de Sunshine et
impose le portail de KDE (`capture = portal`). Sans ce réglage, cette version
essaierait d'abord un accès direct à l'écran, sans passer par ta liste.

L'icône Sunshine du menu ouvre alors la préversion. Pour revenir en arrière :

```bash
~/steamduo-telechargement/deck/sunshine-preversion.sh retirer
```

La configuration d'avant est remise. Celle de l'essai reste à côté, dans un dossier
`sunshine.essai-…` que tu peux supprimer. Garde `~/steamduo-telechargement` pendant
l'essai. Si tu désinstalles SteamDuo, lance d'abord `retirer`.

Testé avec le vrai paquet et Flatpak : installation, fichier altéré refusé, retour en
arrière. **Non testé** : le démarrage de cette version, faute de Steam Deck et de KDE.

## En paysage

Tourne l'iPhone : l'image de la Deck prend tout l'écran. Touche-la pour la piloter.

| Bouton | Effet |
|---|---|
| **Clavier** | Affiche le clavier sous l'image, qui reste visible en entier |
| **Ranger** (jaune) | Range le clavier et remet l'image en grand |
| **Écran** | Choisit l'écran, ou « Clavier seul » |
| **Tactile** | Allumé : l'image est tactile. Éteint : c'est un trackpad |
| **Alt Tab** | Affiche ou cache les boutons Alt et Tab sous les pouces |
| **1 à 0** | Affiche ou cache la rangée 1 à 0, avec Ctrl et Ctrl+Maj |
| **Focus** | Image bord à bord, commandes repliées dans le point |
| **Réglages** | Ouvre les réglages |

Les boutons forment une colonne à portée du pouce droit : contre Tab, Ctrl et Ctrl+Maj s'ils
sont affichés, sinon contre le bord. **Clavier** et **Focus** sont tout en bas, au plus près du
pouce. Le **petit point en bas à droite** replie la colonne ou la
rouvre. iPhone ouvert, elle reste comme tu l'as laissée. iPhone fermé et en mode focus, elle est
repliée au départ, et toucher l'image la referme.

## Toucher l'image : trackpad ou tactile

Le choix vaut aussi iPhone droit, et il est gardé : bouton **Tactile** en paysage, ou
Réglages > **Image tactile**.

| Geste sur l'image | Trackpad (par défaut) | Tactile |
|---|---|---|
| Tape | Clic là où est le curseur | Clic là où tu touches |
| Glisser | Déplace le curseur | Glisser-déposer |
| Tape puis glisse | Glisser-déposer | |
| Deux tapes | Double-clic | Double-clic au même point |
| Appui long | | Clic droit |
| Tape à deux doigts | Clic droit | Clic droit |
| Deux doigts qui glissent | Défiler | Défiler |

Pendant une tape, un petit tremblement du doigt ne déplace pas le curseur : les deux clics
tombent au même endroit. L'app les espace de 60 ms, car Linux efface un deuxième clic qui
suit de trop près (moins de 25 ms), en le prenant pour un faux contact.

## Alt et Tab sous les pouces

En paysage, le bouton **Alt Tab** (ou Réglages > **Alt et Tab en paysage**) pose deux touches
rondes sur l'image : **Alt** en bas à gauche, **Tab** à droite à mi-hauteur. Elles restent
enfoncées aussi longtemps que le pouce. Pour changer de fenêtre, tiens Alt, tape Tab autant
de fois que nécessaire, puis lâche Alt.

Elles couvrent un peu l'image : recache-les pour toucher ce qui est dessous. Le choix est
gardé. Elles n'apparaissent ni iPhone droit ni quand le clavier est affiché, qui les a déjà.

## Rangée 1 à 0, Ctrl et Ctrl+Maj

Pour les barres d'action des jeux et les raccourcis. En paysage, le bouton **1 à 0** affiche
douze touches (`1` à `0`, `)` et `=`) sous l'image, et deux boutons sous Tab, à droite :

| Bouton du pouce droit | La rangée envoie |
|---|---|
| aucun | `1` à `0`, `)`, `=` |
| **Ctrl** | `Ctrl+1` à `Ctrl+0`, `Ctrl+)`, `Ctrl+=` |
| **Ctrl+Maj** | `Ctrl+Maj+1` à `Ctrl+Maj+0`, `Ctrl+Maj+)`, `Ctrl+Maj+=` |

Tenu, le bouton agit tant que le pouce est dessus. D'une tape, il reste allumé jusqu'à la
suivante. Il ne concerne que la rangée : toucher l'image fait toujours un clic simple.

La rangée envoie la touche physique du haut du clavier, comme l'attendent les jeux. Dans un
texte, en AZERTY, `1` écrit donc « & ».

iPhone ouvert, l'image rétrécit un peu si la place manque. Fermé, elle garde sa taille et la
rangée se pose sur le bas de l'image.

## Focus

L'image va d'un bord à l'autre et ne rétrécit plus pour laisser de la place à la rangée ;
l'heure et le réseau de l'iPhone peuvent se poser dessus. Les commandes se replient dans le
**petit point en bas à droite** : touche-le pour les ouvrir, touche l'image pour les refermer.

Pour en sortir : le point, puis **Focus**. Le choix est gardé.

L'image garde ses proportions : si l'écran de la Deck n'a pas la forme de l'iPhone, une bande
noire reste visible. Pour tout remplir : le point, puis **Étirer**. L'image est alors déformée,
et la rangée 1 à 0 en couvre le bas. **Étirer** n'agit qu'en mode focus, clavier rangé.

## iPhone en économie d'énergie

iOS bloque alors l'image au départ. L'app affiche « Touche l'écran pour afficher l'image » :
une touche n'importe où suffit. iOS peut aussi rendre l'image moins fluide dans ce mode.

## Curseur instantané

Le curseur visible dans l'image a toujours un léger retard : il doit faire l'aller-retour
jusqu'à la Deck. L'app dessine donc le sien, qui suit le doigt aussitôt. Une demi-seconde
après l'arrêt, il s'efface et laisse voir celui de la Deck, au même endroit et avec sa
vraie forme (main, barre de texte, redimensionnement).

Pendant un geste rapide, le curseur de la Deck se voit derrière, en retard : KDE l'incruste
dans l'image et Sunshine ne sait pas l'enlever. Si cela gêne, coupe Réglages > **Curseur
instantané**. Il ne marche qu'avec « Curseur limité à l'image » : en mode libre, l'app ne
connaît pas la position du curseur.

## Clavier seul

Le clavier et le trackpad prennent tout l'écran, pour une Deck branchée à une télé par
exemple. En paysage ou droit : **Écran** > **Clavier seul**, puis **Image** pour revenir.
Pour l'avoir d'office en paysage, coupe Réglages > **Paysage en grand**.

Si rien ne tourne, désactive le verrouillage de rotation d'iOS. Sunshine doit tourner
aussi dans ce mode, car c'est lui qui reçoit les touches.

## Écrans proposés

L'app ne montre que les écrans branchés et allumés, relus toutes les 5 secondes. S'il n'y
en a qu'un, le choix disparaît et le bouton mène directement au clavier seul. Un écran
présent mais non autorisé dans KDE reste proposé : lance `steamduo.sh ecrans`.

## À vérifier toi-même

- [ ] L'image apparaît, sur toute la largeur et posée sur la charnière.
- [ ] Après `ecrans`, le bouton « Écran » passe bien d'un écran à l'autre.
- [ ] Sur chaque écran, le curseur suit le trackpad au bon endroit.
- [ ] Un écran non coché dans KDE n'apparaît jamais.
- [ ] Le texte de Kate ou de Firefox se lit.
- [ ] Le curseur visible dans l'image suit le trackpad sans retard gênant.
- [ ] Réglages : « Image reçue » indique 1280 × 800 et près de 60 par seconde
      quand quelque chose bouge.
- [ ] En paysage, l'image est entière et les boutons ne sont pas coupés sur les bords.
- [ ] En mode tactile, le clic tombe là où tu touches, sur chacun de tes écrans.
- [ ] Avec un seul écran allumé, le choix de l'écran n'apparaît pas.
- [ ] Retour à l'accueil d'iOS puis dans l'app : l'image revient seule.
- [ ] `Ctrl+C` puis `demarrer` : l'iPhone se reconnecte sans redemander la phrase.
- [ ] « Toute la largeur » désactivé : l'heure ne couvre plus l'image.

Si l'image saccade, note les lignes « Attente » et « Paquets perdus » des Réglages.

## Ce qui a été testé

`outils/tester-image.cjs`, avec Sunshine 2026.914.233613 et Chromium : image
1280 × 800 à 60 par seconde, couleurs, position sur le pli, coupure
du serveur puis reprise automatique. Délai entre un changement à l'écran et son
affichage : 27 à 60 ms, **sans Wi-Fi et sur la même machine**. Ce sera plus sur le Duo.

`outils/tester-ecrans.cjs` : bascule entre un écran 1280 × 800 et un écran
1920 × 1080, environ 0,1 seconde, sans KDE.

`outils/tester-clavier-seul.cjs` : rotation, boutons, frappe et Réglages, Duo
ouvert et fermé.

**Non testé** : Safari, l'encodage par la puce de la Deck et la fenêtre de KDE. La
commande `ecrans` n'a été essayée qu'avec une imitation de Flatpak.

## Changement dans le serveur

Les connexions étaient oubliées à chaque redémarrage. Elles sont maintenant
gardées dans `data.json`, lisible par toi seul, sous forme d'empreintes SHA-256 :
ce fichier ne permet pas de se connecter. `mot-de-passe` les supprime toutes.
