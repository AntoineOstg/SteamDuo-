# Accès à distance

Une page web ne peut pas créer de VPN sur iOS. SteamDuo passe donc par **Tailscale**,
un réseau privé entre tes appareils, avec son app sur l'iPhone.

**Analogie** : une ligne téléphonique privée. La Deck garde le même numéro, même
quand elle déménage, et seuls tes appareils peuvent l'appeler.

```mermaid
flowchart LR
  I["iPhone"] -- "même Wi-Fi : vidéo, clavier, trackpad" --> S
  I -- "page, connexion, et tout le reste hors de la maison<br>tunnel chiffré Tailscale" --> T["Tunnel SteamDuo<br>sur la Deck"]
  T -- "8443, 47800-47809" --> S["Serveur SteamDuo"]
  S --> U["Sunshine"]
  T -. "tout autre port : refusé" .-> X["Page d'administration<br>de Sunshine, etc."]
```

La page n'écoute que derrière le tunnel. Sur le Wi-Fi, seule la vidéo d'une session déjà
ouverte avec la phrase de passe est proposée, chiffrée.

Aucun `sudo`, aucun port à ouvrir sur la box, et la phrase de passe reste exigée.

Le tunnel de la Deck ne demande jamais à la box d'ouvrir un port (UPnP, NAT-PMP et PCP
sont coupés). Si aucune liaison directe n'est possible, Tailscale passe par son relais
chiffré : cela marche, avec un peu plus de retard. L'app Tailscale de l'iPhone, elle, suit
ses propres réglages.

## Mise en place

**1. Sur l'iPhone** : installe **Tailscale** depuis l'App Store, crée ton compte et
active la connexion.

**2. Sur la Deck**, dans Konsole :

```bash
mkdir -p ~/steamduo-telechargement
curl -L https://github.com/AntoineOstg/SteamDuo-/archive/refs/heads/claude/amazing-wozniak-x6694m.tar.gz \
  | tar xz --strip-components=1 -C ~/steamduo-telechargement
~/steamduo-telechargement/deck/steamduo.sh installer
~/.local/share/steamduo/steamduo.sh distance oui
```

Un lien s'ouvre : connecte-toi avec **le même compte** que sur l'iPhone.

**3. Le certificat, une dernière fois** :

```bash
~/.local/share/steamduo/steamduo.sh certificat
```

Ouvre l'adresse affichée dans Safari, installe le profil après avoir comparé
l'empreinte, puis active-le dans Réglages > Général > Informations > Réglages des
certificats. Reviens dans Konsole et fais `Ctrl+C`.

**4.** Double-clique sur **SteamDuo**. Dans Safari, ouvre l'adresse donnée par
`distance oui` (`https://100.x.x.x:8443`), entre ta phrase de passe, puis Partager >
Sur l'écran d'accueil. Supprime l'ancienne icône.

**5. Pour ne pas être coupé dans six mois** : Tailscale redemande par défaut une
connexion tous les 180 jours. Sur <https://login.tailscale.com/admin/machines>, menu
« … » de `steamduo` > **Disable key expiry**.

## Utiliser

Laisse Tailscale activé sur l'iPhone, même à la maison : il sert à ouvrir la page et à
vérifier ta phrase de passe. iOS n'accepte qu'un VPN à la fois.

L'app choisit ensuite seule le chemin de l'image, du clavier et du trackpad :

| Où tu es | Chemin |
|---|---|
| Même Wi-Fi que la Deck | **Wi-Fi direct**, sans passer par le VPN |
| Ailleurs, en 5G | **Tailscale** |

Le chemin utilisé est affiché dans Réglages, ligne « Chemin ». Si tu quittes la maison
en pleine session, l'app se reconnecte seule (9 à 21 secondes en laboratoire). Un Wi-Fi
« invité », qui isole les appareils, fait rester sur Tailscale.

La Deck doit être allumée, en mode Bureau et connectée à Internet. Active le lancement
automatique et règle la mise en veille avant de partir.

**Image saccadée ?** Dans l'app : Réglages > **Économiser les données**. L'app demande
alors 30 images par seconde et 3,5 Mbit/s, au lieu de 60 et 15. Compte jusqu'à environ
1,5 Go par heure en économie, et 7 Go sinon ; un écran immobile consomme bien moins.

## Ce que voit Tailscale

Tes appareils, leurs adresses et leurs connexions, mais pas ton écran ni tes frappes,
qui sont chiffrés de bout en bout. Le tunnel n'envoie pas ses journaux à Tailscale.
Protège ton compte par une double authentification : il donne accès à la ligne.

## Revenir au Wi-Fi seul

```bash
~/.local/share/steamduo/steamduo.sh distance non
```

L'ancien certificat est repris si l'adresse Wi-Fi n'a pas changé. Retire ensuite
`steamduo` de la liste des machines Tailscale. Si tu réactives l'accès plus tard,
l'adresse sera nouvelle et le certificat à refaire. `desinstaller` retire aussi tout cela.

## Ce qui a été testé

Avec de vrais clients Tailscale et un serveur de coordination local (Headscale) :

| Situation | Résultat |
|---|---|
| Liaison directe | 60 images/s, 16 à 35 ms de délai |
| 5G simulée : 70 ms, 0,3 % de pertes, 12 Mbit/s | 59 images/s, 58 à 69 ms |
| Ligne à 4 Mbit/s | 8 images/s ; **30** avec l'économie |
| Relais seul, sans liaison directe | Image et réglages corrects |

Aussi : clavier et trackpad, ports fermés, reprise après coupure, relance après
plantage, changement de Wi-Fi, retour en arrière et désinstallation.

**Validé en vrai** : Steam Deck, iPhone et service Tailscale, en 5G. Les chiffres
ci-dessus viennent du laboratoire.

## À vérifier toi-même

- [x] Wi-Fi coupé, en 5G : l'image et le clavier marchent.
- [ ] À la maison, Réglages > « Chemin » affiche « Wi-Fi direct ».
- [ ] Après un changement de Wi-Fi de la Deck : l'iPhone se reconnecte.

## Le programme

`tunnel/` contient le code (Go, bibliothèque officielle `tailscale.com/tsnet` 1.106.8),
le programme compilé, son empreinte et `construire.sh`. Le client Tailscale habituel,
sans `sudo`, rendrait tous les ports locaux de la Deck visibles aux autres appareils
du compte ; celui-ci n'en transmet que deux, plus la vidéo. Il ne se met pas à jour
seul : il faut relancer `installer` après une nouvelle version de SteamDuo.

## Si l'image s'arrête en 5G

Ouvre **Réglages** juste après une coupure :

- **Coupures** : nombre de reprises de la liaison, et secondes sans image, depuis l'ouverture
  de l'app.
- **Chemin** : doit afficher « Tailscale » hors de la maison.
- **Attente** et **Paquets perdus** : s'ils montent, c'est le réseau. Allume **Économiser les
  données**.
