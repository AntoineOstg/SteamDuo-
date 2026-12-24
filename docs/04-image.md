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
SteamDuo sur l'iPhone et rouvre-la : Réglages doit afficher **Version 7**. La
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
numéros vont en principe de gauche à droite, selon la disposition de KDE. Le
dernier choix est retenu. S'il n'y a que deux écrans autorisés, « Écran 3 »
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

## À vérifier toi-même

- [ ] L'image apparaît, sur toute la largeur et posée sur la charnière.
- [ ] Après `ecrans`, le bouton « Écran » passe bien d'un écran à l'autre.
- [ ] Sur chaque écran, le curseur suit le trackpad au bon endroit.
- [ ] Un écran non coché dans KDE n'apparaît jamais.
- [ ] Le texte de Kate ou de Firefox se lit.
- [ ] Le curseur visible dans l'image suit le trackpad sans retard gênant.
- [ ] Réglages : « Image reçue » indique 1280 × 800 et près de 60 par seconde
      quand quelque chose bouge.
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
1920 × 1080, environ 0,1 seconde, et choix retenu à la réouverture.

**Non testé** : Safari, l'encodage par la puce de la Deck et la fenêtre de KDE. La
commande `ecrans` n'a été essayée qu'avec une imitation de Flatpak.

## Changement dans le serveur

Les connexions étaient oubliées à chaque redémarrage. Elles sont maintenant
gardées dans `data.json`, lisible par toi seul, sous forme d'empreintes SHA-256 :
ce fichier ne permet pas de se connecter. `mot-de-passe` les supprime toutes.
