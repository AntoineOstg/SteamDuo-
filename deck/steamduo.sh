#!/usr/bin/env bash
# SteamDuo sur la Steam Deck. Aucun sudo : tout reste dans ton dossier personnel.
set -euo pipefail
umask 077

ICI=$(cd -- "$(dirname -- "$(readlink -f -- "${BASH_SOURCE[0]}")")/.." && pwd)
DONNEES=${STEAMDUO_DONNEES:-$HOME/.local/share/steamduo}
PORT=8443            # HTTPS (TCP)
PORT_CERTIFICAT=8124 # seulement pendant « certificat »
PORT_REGLAGE=18443   # seulement pendant l'installation, sur 127.0.0.1
UDP_MIN=47800 UDP_MAX=47809
DISTANCE=$DONNEES/distance   # accès à distance (Tailscale), s'il est activé
SERVEUR_PID='' TUNNEL_PID='' TRAVAIL='' FENETRE=''
SUNSHINE=dev.lizardbyte.app.Sunshine
UNITES=${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user
AUTODEMARRAGE=${XDG_CONFIG_HOME:-$HOME/.config}/autostart/steamduo.desktop
MENU=${XDG_DATA_HOME:-$HOME/.local/share}/applications/steamduo.desktop

dire()   { printf '%s\n' "$*"; }
titre()  { printf '\n\033[1m%s\033[0m\n' "$*"; }
erreur() {
  printf '\033[31mErreur :\033[0m %s\n' "$*" >&2
  # Lancé par l'icône, il n'y a pas de terminal : le message s'affiche dans une fenêtre.
  if [[ -n $FENETRE ]] && command -v kdialog >/dev/null; then kdialog --title SteamDuo --error "$*" >/dev/null 2>&1 || true; fi
  exit 1
}
nettoyer() {
  if [[ -n $SERVEUR_PID ]]; then kill "$SERVEUR_PID" 2>/dev/null || true; wait "$SERVEUR_PID" 2>/dev/null || true; fi
  arreter_tunnel
  if [[ -n $TRAVAIL ]]; then rm -rf -- "$TRAVAIL"; fi
}
trap nettoyer EXIT
trap 'exit 130' INT TERM HUP

adresse_locale() {
  local ip=${STEAMDUO_IP:-}
  [[ -n $ip ]] || ip=$(ip -4 route get 192.0.2.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p')
  case $ip in
    10.*|192.168.*|172.1[6-9].*|172.2[0-9].*|172.3[01].*) printf '%s' "$ip" ;;
    *) erreur "pas d'adresse de réseau local (trouvé : « ${ip:-rien} »). Vérifie le Wi-Fi et coupe un éventuel VPN." ;;
  esac
}
distant() { [[ -s $DISTANCE/adresse ]]; }
# À distance, le serveur n'écoute que sur la Deck elle-même : seul le tunnel l'atteint.
ecoute() { if distant; then printf 127.0.0.1; else cat "$DONNEES/adresse"; fi; }
installe() { [[ -f $DONNEES/config.json ]] || erreur "SteamDuo n'est pas installé. Lance d'abord : steamduo.sh installer"; }
port_libre() { ! (exec 3<>"/dev/tcp/$1/$2") 2>/dev/null; }

# ── Configuration ───────────────────────────────────────────────
# ecrire_config fichier adresse port premier_compte(true|false) https(true|false) [adresse Tailscale]
ecrire_config() {
  python3 -I - "$1" "$2" "$3" "$4" "$5" "${6:-}" "$DONNEES" "$UDP_MIN" "$UDP_MAX" <<'PY'
import json, os, sys
fichier, ip, port, premier, https, tunnel, d, umin, umax = sys.argv[1:]
https = https == "true"
config = {
    "data_storage": {"type": "json", "path": f"{d}/data.json",
                     "session_expiration_check_interval": {"secs": 300, "nanos": 0}},
    # Aucun serveur STUN/TURN : la liaison se fait en local, ou par le tunnel Tailscale.
    # Avec le tunnel, 127.0.0.1 est annoncée sous l'adresse Tailscale. Le serveur propose
    # aussi l'adresse Wi-Fi : à la maison, la vidéo ne passe alors pas par le VPN.
    "webrtc": {"ice_servers": [], "include_loopback_candidates": bool(tunnel),
               "nat_1to1": {"ips": [f"{tunnel}/127.0.0.1"], "ice_candidate_type": "host"} if tunnel else None,
               "port_range": {"min": int(umin), "max": int(umax)}},
    "web_server": {
        "bind_address": f"{ip}:{port}",
        "certificate": {"private_key_pem": f"{d}/serveur.key", "certificate_pem": f"{d}/serveur.crt"} if https else None,
        "session_cookie_secure": https,
        "session_cookie_expiration": {"secs": 30 * 86400, "nanos": 0},
        "first_login_create_admin": premier == "true",
        "first_login_assign_global_hosts": True,
        "forwarded_header": None,
    },
    "moonlight": {"default_http_port": 47989, "pair_device_name": "SteamDuo"},
    "log": {"level_filter": "WARN", "file_path": f"{d}/serveur.log" if https else None},
}
with open(fichier + ".tmp", "w") as f:
    json.dump(config, f, indent=2)
os.replace(fichier + ".tmp", fichier)
PY
}

garder_certificat() { # un exemplaire par adresse, pour revenir en arrière sans toucher à l'iPhone
  local d; d=$DONNEES/certificats/$(cat "$DONNEES/adresse")
  mkdir -p -- "$d"; cp -- "$DONNEES/serveur.key" "$DONNEES/serveur.crt" "$DONNEES/steamduo-autorite.crt" "$d/"
}
utiliser_certificat() {
  local ip=$1 d=$DONNEES/certificats/$1
  if [[ -f $DONNEES/serveur.crt && -f $DONNEES/adresse ]]; then
    [[ $(cat "$DONNEES/adresse") != "$ip" ]] || return 0
    garder_certificat
  fi
  if [[ -f $d/serveur.key ]] && openssl verify -CAfile "$d/steamduo-autorite.crt" "$d/serveur.crt" >/dev/null 2>&1; then
    cp -- "$d/serveur.key" "$d/serveur.crt" "$d/steamduo-autorite.crt" "$DONNEES/"
    printf '%s' "$ip" > "$DONNEES/adresse"; dire "Certificat déjà connu, repris pour $ip"
  else creer_certificat "$ip"; dire "Certificat créé pour $ip : lance « certificat » pour l'iPhone"; fi
}
creer_certificat() {
  local ip=$1
  TRAVAIL=$(mktemp -d)
  # Autorité à usage unique : elle signe un seul certificat, puis sa clé est détruite.
  openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -sha256 -days 800 \
    -subj "/CN=SteamDuo $(date +%F)" -keyout "$TRAVAIL/ca.key" -out "$TRAVAIL/ca.crt" \
    -addext 'basicConstraints=critical,CA:TRUE,pathlen:0' -addext 'keyUsage=critical,keyCertSign' 2>/dev/null
  openssl req -new -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -subj "/CN=$ip" \
    -keyout "$TRAVAIL/serveur.key" -out "$TRAVAIL/serveur.csr" 2>/dev/null
  printf '%s\n' "subjectAltName=IP:$ip" 'basicConstraints=critical,CA:FALSE' \
    'keyUsage=critical,digitalSignature' 'extendedKeyUsage=serverAuth' > "$TRAVAIL/ext"
  openssl x509 -req -in "$TRAVAIL/serveur.csr" -CA "$TRAVAIL/ca.crt" -CAkey "$TRAVAIL/ca.key" \
    -set_serial "0x$(openssl rand -hex 16)" -days 799 -sha256 -extfile "$TRAVAIL/ext" -out "$TRAVAIL/serveur.crt" 2>/dev/null
  openssl verify -CAfile "$TRAVAIL/ca.crt" "$TRAVAIL/serveur.crt" >/dev/null || erreur 'certificat invalide'
  rm -f -- "$TRAVAIL/ca.key"
  cp -- "$TRAVAIL/serveur.key" "$TRAVAIL/serveur.crt" "$DONNEES/"
  cp -- "$TRAVAIL/ca.crt" "$DONNEES/steamduo-autorite.crt"
  printf '%s' "$ip" > "$DONNEES/adresse"
  rm -rf -- "$TRAVAIL"; TRAVAIL=''
}

# ── Dialogue avec le serveur, sur 127.0.0.1 seulement ───────────
lancer_reglage() { # premier_compte
  port_libre 127.0.0.1 "$PORT_REGLAGE" || erreur "le port $PORT_REGLAGE est déjà pris."
  ecrire_config "$DONNEES/reglage.json" 127.0.0.1 "$PORT_REGLAGE" "$1" false
  (cd "$DONNEES/programme" && exec ./steamduo-serveur --config-path "$DONNEES/reglage.json") > "$DONNEES/reglage.log" 2>&1 &
  SERVEUR_PID=$!
  for _ in $(seq 50); do
    port_libre 127.0.0.1 "$PORT_REGLAGE" || return 0
    kill -0 "$SERVEUR_PID" 2>/dev/null || { cat "$DONNEES/reglage.log" >&2; erreur 'le serveur ne démarre pas.'; }
    sleep .1
  done
  erreur 'le serveur ne répond pas.'
}
arreter_reglage() {
  kill "$SERVEUR_PID" 2>/dev/null || true; wait "$SERVEUR_PID" 2>/dev/null || true
  SERVEUR_PID=''; rm -f -- "$DONNEES/reglage.json" "$DONNEES/reglage.log"
}
# dialogue compte|associer : la phrase de passe passe par l'entrée standard, jamais en argument.
dialogue() {
  python3 -I - "$1" "http://127.0.0.1:$PORT_REGLAGE/api" 3<&0 <<'PY'
import json, os, sys, urllib.error, urllib.request
quoi, api = sys.argv[1:]
phrase = os.fdopen(3).readline().strip()
ouvreur = urllib.request.build_opener(urllib.request.ProxyHandler({}))
cookie = None
def appeler(methode, chemin, corps=None, delai=20):
    r = urllib.request.Request(api + chemin, method=methode, data=json.dumps(corps).encode() if corps is not None else None)
    r.add_header("Content-Type", "application/json")
    if cookie: r.add_header("Cookie", cookie)
    return ouvreur.open(r, timeout=delai)
def fin(message): print(message, file=sys.stderr); sys.exit(1)
try:
    cookie = appeler("POST", "/login", {"name": "deck", "password": phrase}).headers["Set-Cookie"].split(";")[0]
except urllib.error.HTTPError as e:
    fin("Phrase de passe incorrecte." if e.code == 401 else f"Connexion refusée ({e.code}).")
if quoi == "compte": sys.exit(0)

lignes = [json.loads(l) for l in appeler("GET", "/hosts").read().decode().splitlines() if l.strip()]
machines = {h["host_id"]: h for h in lignes[0]["hosts"]}
machines.update({h["host_id"]: h for h in lignes[1:]})
if any(h["paired"] == "Paired" for h in machines.values()):
    print("Sunshine et SteamDuo sont déjà associés."); sys.exit(0)
try:
    numero = next(iter(machines)) if machines else json.load(appeler("POST", "/host", {"address": "127.0.0.1", "http_port": 47989}))["host"]["host_id"]
except urllib.error.HTTPError:
    fin("Sunshine ne répond pas. Ouvre-le sur la Deck, puis relance : steamduo.sh associer")
with appeler("POST", "/pair", {"host_id": numero}, 180) as r:
    pin = json.loads(r.readline()).get("Pin")
    if not pin: fin("L'association n'a pas pu commencer.")
    print(f"\n  1. Sur la Deck, ouvre https://localhost:47990/pin\n"
          f"     (avertissement de certificat normal : c'est Sunshine, sur ta propre machine)\n"
          f"  2. Choisis l'appareil en attente, tape le code  {pin}  et le nom  SteamDuo\n\nJ'attends (3 minutes au plus)…", flush=True)
    try: suite = json.loads(r.readline() or "null")
    except TimeoutError: fin("Temps écoulé. Relance : steamduo.sh associer")
if not (isinstance(suite, dict) and "Paired" in suite): fin("Sunshine a refusé le code. Relance : steamduo.sh associer")
print("Associé.")
PY
}
nouvelle_phrase() {
  python3 -Ic "import secrets; a='abcdefghjkmnpqrstuvwxyz23456789'; print('-'.join(''.join(secrets.choice(a) for _ in range(4)) for _ in range(4)))"
}
creer_compte() { # affiche la phrase une seule fois
  local phrase; phrase=$(nouvelle_phrase)
  lancer_reglage true
  dialogue compte <<< "$phrase" || erreur 'compte non créé.'
  arreter_reglage
  titre 'Ta phrase de passe (elle ne sera plus affichée)'
  dire "  $phrase"
  dire 'Enregistre-la dans les mots de passe de ton iPhone à la première connexion.'
}

config_finale() {
  local t=''; if distant; then t=$(cat "$DISTANCE/adresse"); fi
  ecrire_config "$DONNEES/config.json" "$(ecoute)" "$PORT" false true "$t"
}

# ── Tunnel Tailscale ────────────────────────────────────────────
lancer_tunnel() {
  rm -f -- "$DISTANCE/etat.json"
  "$DONNEES/programme/steamduo-tunnel" -dossier "$DISTANCE" -https "$PORT" -certificat "$PORT_CERTIFICAT" \
    -udp-min "$UDP_MIN" -udp-max "$UDP_MAX" -coordination "${STEAMDUO_COORDINATION:-}" 2> "$DISTANCE/tunnel.log" &
  TUNNEL_PID=$!
}
arreter_tunnel() {
  [[ -n $TUNNEL_PID ]] || return 0
  kill "$TUNNEL_PID" 2>/dev/null || true; wait "$TUNNEL_PID" 2>/dev/null || true; TUNNEL_PID=''
}
etat_tunnel() { # etat | adresse | lien
  python3 -Ic 'import json,sys; print(json.load(open(sys.argv[1])).get(sys.argv[2], ""))' "$DISTANCE/etat.json" "$1" 2>/dev/null || true
}

# ── Commandes ───────────────────────────────────────────────────
installer() {
  [[ $(id -u) != 0 || -n ${STEAMDUO_ESSAI:-} ]] || erreur "lance ce script sans sudo."
  local o; for o in python3 openssl sha256sum gzip ip; do command -v "$o" >/dev/null || erreur "il manque « $o »."; done
  local ip; if distant; then ip=$(cat "$DISTANCE/adresse"); else ip=$(adresse_locale); fi

  titre 'Programme'
  mkdir -p -- "$DONNEES/programme"
  (cd "$ICI/serveur" && sha256sum --quiet -c steamduo-serveur.gz.sha256) || erreur 'empreinte SHA-256 incorrecte : fichier abîmé ou modifié.'
  gzip -dc "$ICI/serveur/steamduo-serveur.gz" > "$DONNEES/programme/serveur.neuf"
  chmod 700 "$DONNEES/programme/serveur.neuf"
  "$DONNEES/programme/serveur.neuf" --version >/dev/null || erreur 'ce SteamOS ne peut pas lancer le serveur.'
  mv -f -- "$DONNEES/programme/serveur.neuf" "$DONNEES/programme/steamduo-serveur"
  (cd "$ICI/tunnel" && sha256sum --quiet -c steamduo-tunnel.gz.sha256) || erreur 'empreinte SHA-256 incorrecte : fichier abîmé ou modifié.'
  gzip -dc "$ICI/tunnel/steamduo-tunnel.gz" > "$DONNEES/programme/tunnel.neuf"
  chmod 700 "$DONNEES/programme/tunnel.neuf"; mv -f -- "$DONNEES/programme/tunnel.neuf" "$DONNEES/programme/steamduo-tunnel"
  rm -rf -- "$DONNEES/programme/static"
  cp -r -- "$ICI/application" "$DONNEES/programme/static"
  cp -- "$ICI/deck/steamduo.sh" "$DONNEES/steamduo.sh.neuf"
  chmod 700 "$DONNEES/steamduo.sh.neuf"; mv -f -- "$DONNEES/steamduo.sh.neuf" "$DONNEES/steamduo.sh"
  dire "Copié dans $DONNEES"

  utiliser_certificat "$ip"
  if [[ ! -f $DONNEES/config.json ]]; then rm -f -- "$DONNEES/data.json"; creer_compte; fi
  # Écrit en dernier : le compte existe, plus personne ne peut en créer.
  config_finale

  creer_raccourcis
  [[ $(cat "$DONNEES/automatique" 2>/dev/null) != oui ]] || automatique oui >/dev/null
  if systemctl --user is-active --quiet steamduo.service 2>/dev/null; then
    systemctl --user restart steamduo.service; dire 'SteamDuo relancé avec cette version.'
  fi
  if [[ ! -f $DONNEES/automatique && -t 0 ]]; then
    local rep; read -rp "Lancer SteamDuo tout seul à l'ouverture du mode Bureau ? [o/N] " rep
    if [[ $rep == [oO] ]]; then automatique oui; else automatique non; fi
  fi

  titre 'Ensuite'
  if ! grep -q '"pair_info": *{' "$DONNEES/data.json" 2>/dev/null; then
    dire "  1. $DONNEES/steamduo.sh associer      (relie SteamDuo à Sunshine)"
    dire "  2. $DONNEES/steamduo.sh certificat    (une seule fois, pour l'iPhone)"
    dire '  3. Double-clique sur « SteamDuo » sur le bureau.'
  else
    dire '  Double-clique sur « SteamDuo » sur le bureau.'
  fi
}

associer() {
  installe
  local phrase; read -rsp 'Phrase de passe SteamDuo : ' phrase; dire
  lancer_reglage false
  dialogue associer <<< "$phrase"
  arreter_reglage
}

certificat() {
  installe
  local ip; ip=$(cat "$DONNEES/adresse")
  if distant; then
    if [[ $(etat_tunnel etat) != Running ]]; then lancer_tunnel; attendre_tunnel 30 || erreur 'Tailscale ne répond pas. Vérifie Internet, puis relance.'; fi
    dire "Sur l'iPhone, ouvre l'app Tailscale et active-la avant de continuer."
  fi
  TRAVAIL=$(mktemp -d); cp -- "$DONNEES/steamduo-autorite.crt" "$TRAVAIL/steamduo.crt"
  titre "Sur l'iPhone, dans Safari"
  dire "  http://$ip:$PORT_CERTIFICAT/steamduo.crt"
  dire
  dire 'Empreinte SHA-256, à comparer avec celle du profil (Réglages > Plus de détails) :'
  openssl x509 -in "$TRAVAIL/steamduo.crt" -noout -fingerprint -sha256 | sed 's/.*=/  /'
  dire; dire 'Quand le profil est téléchargé, reviens ici et appuie sur Ctrl+C.'
  # Ce dossier temporaire ne contient que le certificat public.
  (cd "$TRAVAIL" && python3 -Im http.server "$PORT_CERTIFICAT" --bind "$(ecoute)") || true
}

# ── Accès à distance ────────────────────────────────────────────
attendre_tunnel() { # secondes ; affiche le lien de connexion s'il en faut un
  local i lien vu=''
  for ((i = 0; i < $1; i++)); do
    kill -0 "$TUNNEL_PID" 2>/dev/null || { cat "$DISTANCE/tunnel.log" >&2; return 1; }
    if [[ $(etat_tunnel etat) == Running && -n $(etat_tunnel adresse) ]]; then return 0; fi
    lien=$(etat_tunnel lien)
    if [[ -n $lien && $lien != "$vu" ]]; then
      vu=$lien
      titre 'Relie la Deck à ton compte Tailscale'
      dire "  $lien"
      dire "Ouvre ce lien et connecte-toi avec le même compte que sur l'iPhone. J'attends (5 minutes au plus)…"
      if command -v xdg-open >/dev/null; then (xdg-open "$lien" >/dev/null 2>&1 &); fi
    fi
    sleep 1
  done
  return 1
}

distance() {
  installe
  [[ ${1:-} == oui || ${1:-} == non ]] || erreur 'précise : distance oui, ou distance non'
  local ip actif='' rep
  if [[ $1 == oui ]]; then
    dire "SteamDuo s'ouvrira par ton réseau privé Tailscale, à la maison comme ailleurs."
    dire "Sur le même Wi-Fi, l'image et le clavier passent en direct. Rien n'est ouvert sur ta box, et la phrase de passe reste exigée."
  else
    distant || { dire "L'accès à distance n'est pas activé."; return; }
    dire 'SteamDuo ne sera plus joignable que sur le Wi-Fi de la Deck.'
  fi
  read -rp 'Continuer ? [o/N] ' rep
  [[ $rep == [oO] ]] || { dire 'Rien de changé.'; return; }
  [[ $1 == oui ]] || ip=$(adresse_locale)
  if systemctl --user is-active --quiet steamduo.service 2>/dev/null; then actif=1; systemctl --user stop steamduo.service; fi
  port_libre "$(ecoute)" "$PORT" || erreur 'SteamDuo tourne encore dans une fenêtre Konsole : ferme-la.'
  if [[ $1 == oui ]]; then
    mkdir -p -- "$DISTANCE"
    lancer_tunnel
    if ! attendre_tunnel "${STEAMDUO_ATTENTE:-300}"; then
      [[ -z $actif ]] || systemctl --user start steamduo.service
      erreur 'pas de liaison avec Tailscale. Rien de changé : relance « distance oui ».'
    fi
    ip=$(etat_tunnel adresse); arreter_tunnel
    printf '%s' "$ip" > "$DISTANCE/adresse"
  else
    oublier_tailscale; rm -rf -- "${DISTANCE:?}"
  fi
  utiliser_certificat "$ip"
  config_finale
  [[ -z $actif ]] || systemctl --user start steamduo.service
  titre "Adresse de SteamDuo pour l'iPhone : https://$ip:$PORT"
}
oublier_tailscale() {
  [[ -d $DISTANCE/tailscale ]] || return 0
  timeout 30 "$DONNEES/programme/steamduo-tunnel" -dossier "$DISTANCE" -coordination "${STEAMDUO_COORDINATION:-}" -oublier 2>/dev/null \
    || dire "La Deck n'a pas pu prévenir Tailscale."
  dire 'Retire « steamduo » de ta liste : https://login.tailscale.com/admin/machines'
}

# ── Icône, services et démarrage automatique ────────────────────
bureau() { local d; d=$(xdg-user-dir DESKTOP 2>/dev/null || true); [[ -d $d && $d != "$HOME" ]] || d=$HOME/Desktop; printf '%s' "$d"; }

creer_raccourcis() {
  mkdir -p -- "$UNITES" "$(dirname -- "$MENU")" "$(bureau)"
  # PartOf : tout s'arrête quand on quitte le mode Bureau.
  cat > "$UNITES/steamduo.service" <<FIN
[Unit]
Description=SteamDuo
PartOf=graphical-session.target
StartLimitIntervalSec=120
StartLimitBurst=5

[Service]
ExecStart="$DONNEES/steamduo.sh" demarrer
SuccessExitStatus=130 143
Restart=on-failure
RestartSec=5
FIN
  # Sert seulement si Sunshine n'est pas déjà ouvert ni lancé par son propre service.
  cat > "$UNITES/steamduo-sunshine.service" <<FIN
[Unit]
Description=Sunshine, lancé par SteamDuo
PartOf=graphical-session.target
StartLimitIntervalSec=120
StartLimitBurst=5

[Service]
ExecStart=/usr/bin/env flatpak run $SUNSHINE
ExecStop=/usr/bin/env flatpak kill $SUNSHINE
SuccessExitStatus=137 143
Restart=on-failure
RestartSec=5
FIN
  cat > "$MENU" <<FIN
[Desktop Entry]
Type=Application
Name=SteamDuo
Comment=Pilote la Steam Deck depuis l'iPhone
Exec="$DONNEES/steamduo.sh" lancer
Icon=$DONNEES/programme/static/icones/duo-512.png
Terminal=false
Categories=Utility;
Actions=arreter;ecrans;diagnostic;

[Desktop Action arreter]
Name=Arrêter SteamDuo
Exec="$DONNEES/steamduo.sh" arreter

[Desktop Action ecrans]
Name=Choisir les écrans
Exec=konsole --hold -e "$DONNEES/steamduo.sh" ecrans

[Desktop Action diagnostic]
Name=Diagnostic
Exec=konsole --hold -e "$DONNEES/steamduo.sh" diagnostic
FIN
  # Exécutable : KDE lance l'icône sans demander de confirmation.
  chmod 700 "$MENU"; cp -p -- "$MENU" "$(bureau)/SteamDuo.desktop"
  systemctl --user daemon-reload 2>/dev/null || true
  dire 'Icône « SteamDuo » posée sur le bureau et dans le menu.'
}

automatique() {
  installe
  case ${1:-} in
    oui)
      mkdir -p -- "$(dirname -- "$AUTODEMARRAGE")"
      cat > "$AUTODEMARRAGE" <<FIN
[Desktop Entry]
Type=Application
Name=SteamDuo
Exec="$DONNEES/steamduo.sh" lancer --auto
Icon=$DONNEES/programme/static/icones/duo-512.png
OnlyShowIn=KDE;
FIN
      echo oui > "$DONNEES/automatique"; dire "SteamDuo se lancera à l'ouverture du mode Bureau." ;;
    non)
      rm -f -- "$AUTODEMARRAGE"
      echo non > "$DONNEES/automatique"; dire 'SteamDuo ne se lancera que par son icône.' ;;
    *) erreur 'précise : automatique oui, ou automatique non' ;;
  esac
}

sunshine_repond() { [[ $(curl -s -m 2 --noproxy '*' http://127.0.0.1:47989/serverinfo 2>/dev/null) == *'<hostname>'* ]]; }
# Le service qui fait tourner Sunshine, s'il y en a un.
service_sunshine() {
  local u; for u in "app-$SUNSHINE.service" steamduo-sunshine.service; do
    if systemctl --user is-active --quiet "$u" 2>/dev/null; then printf '%s' "$u"; return; fi
  done
}
arreter_sunshine() {
  local u; u=$(service_sunshine)
  [[ -z $u ]] || systemctl --user stop "$u"
  flatpak kill "$SUNSHINE" 2>/dev/null || true
  local i; for ((i = 0; i < 15; i++)); do sunshine_repond || return 0; sleep 1; done
  erreur "Sunshine ne s'arrête pas : quitte-le depuis son icône."
}
lancer_sunshine() {
  local u=steamduo-sunshine.service v
  if systemctl --user is-enabled --quiet "app-$SUNSHINE.service" 2>/dev/null; then u=app-$SUNSHINE.service; fi
  # Sunshine et le portail ont besoin de savoir dans quelle session ils sont.
  for v in WAYLAND_DISPLAY DISPLAY XDG_CURRENT_DESKTOP XDG_SESSION_TYPE XDG_SESSION_DESKTOP; do
    [[ -z ${!v:-} ]] || systemctl --user import-environment "$v" 2>/dev/null || true
  done
  systemctl --user reset-failed "$u" 2>/dev/null || true
  systemctl --user start "$u"
}

annoncer() {
  dire "$*"
  if command -v notify-send >/dev/null; then notify-send -a SteamDuo -i "$DONNEES/programme/static/icones/duo-192.png" SteamDuo "$*" 2>/dev/null || true
  elif command -v kdialog >/dev/null; then kdialog --title SteamDuo --passivepopup "$*" 6 >/dev/null 2>&1 & fi
}

lancer() {
  FENETRE=1
  installe
  local auto='' ip attendu i j; [[ ${1:-} != --auto ]] || auto=1
  attendu=$(cat "$DONNEES/adresse")
  # À l'ouverture de session, le Wi-Fi peut arriver après nous.
  if [[ -n $auto ]] && ! distant; then
    for ((i = 0; i < 30; i++)); do [[ $(FENETRE='' adresse_locale 2>/dev/null || true) != "$attendu" ]] || break; sleep 1; done
  fi
  if distant; then ip=$(ecoute); else ip=$(adresse_locale); fi
  distant || [[ $ip == "$attendu" ]] || erreur "L'adresse de la Deck a changé : $ip au lieu de $attendu. Relance « installer » depuis le dossier téléchargé, puis « certificat »."

  if [[ -z $auto ]] && ! port_libre "$ip" "$PORT" && sunshine_repond; then
    if command -v kdialog >/dev/null && kdialog --title SteamDuo --yes-label 'Arrêter' --no-label 'Laisser tourner' \
      --yesno "SteamDuo tourne déjà.\n\nSur l'iPhone, ouvre l'app SteamDuo." 2>/dev/null; then arreter; else dire 'SteamDuo tourne déjà.'; fi
    return
  fi

  # Sunshine a peut-être son propre démarrage automatique : on lui laisse le temps.
  if [[ -n $auto ]] && grep -lsq "$SUNSHINE" "$(dirname -- "$AUTODEMARRAGE")"/*Sunshine*.desktop; then
    for ((i = 0; i < 20; i++)); do ! sunshine_repond || break; sleep 1; done
  fi
  sunshine_repond || lancer_sunshine
  if port_libre "$ip" "$PORT"; then
    systemctl --user reset-failed steamduo.service 2>/dev/null || true
    systemctl --user start steamduo.service
  fi
  for ((i = 0; i < ${STEAMDUO_ATTENTE:-60}; i++)); do
    if ! port_libre "$ip" "$PORT" && sunshine_repond; then
      if distant; then
        for ((j = 0; j < 20; j++)); do [[ $(etat_tunnel etat) != Running ]] || break; sleep 1; done
        [[ $(etat_tunnel etat) == Running ]] || erreur 'SteamDuo tourne, mais Tailscale ne répond pas. Vérifie Internet. Si ça dure : clic droit > Diagnostic.'
      fi
      annoncer "Prêt. Ouvre SteamDuo sur l'iPhone."; return
    fi
    ! systemctl --user is-failed --quiet steamduo.service steamduo-sunshine.service 2>/dev/null || break
    sleep 1
  done
  if port_libre "$ip" "$PORT"; then erreur "SteamDuo n'a pas démarré. Clic droit sur l'icône > Diagnostic."; fi
  erreur "Sunshine ne répond pas. Si KDE demande quels écrans partager, réponds-lui. Sinon : clic droit sur l'icône > Diagnostic."
}

arreter() {
  installe
  systemctl --user stop steamduo.service 2>/dev/null || true
  # Un Sunshine ouvert par toi ou par son propre service reste ouvert.
  systemctl --user stop steamduo-sunshine.service 2>/dev/null || true
  port_libre "$(ecoute)" "$PORT" || erreur 'SteamDuo tourne encore dans une fenêtre Konsole : ferme-la.'
  annoncer 'SteamDuo est arrêté.'
}

demarrer() {
  installe
  local ip fin=0; if distant; then ip=$(ecoute); else ip=$(adresse_locale); fi
  distant || [[ $ip == "$(cat "$DONNEES/adresse")" ]] || erreur "l'adresse de la Deck a changé ($ip). Relance « installer » depuis le dossier téléchargé, puis « certificat »."
  port_libre "$ip" "$PORT" || erreur "le port $PORT est déjà pris : SteamDuo tourne peut-être déjà."
  titre "SteamDuo tourne : https://$(cat "$DONNEES/adresse"):$PORT"
  [[ ! -t 1 ]] || dire 'Garde cette fenêtre ouverte. Ctrl+C pour arrêter.'
  cd "$DONNEES/programme"
  ./steamduo-serveur --config-path "$DONNEES/config.json" &
  SERVEUR_PID=$!
  if ! distant; then wait "$SERVEUR_PID"; return; fi
  lancer_tunnel
  # Si l'un des deux s'arrête, on sort en erreur : le service relance l'ensemble.
  wait -n "$SERVEUR_PID" "$TUNNEL_PID" || fin=$?
  return $((fin ? fin : 1))
}

diagnostic() {
  installe
  local ip info code; ip=$(cat "$DONNEES/adresse")
  bon() { printf '  \033[32mOK\033[0m   %s\n' "$*"; }
  pas() { printf '  \033[31mNON\033[0m  %s\n' "$*"; }
  titre 'SteamDuo'
  if distant; then
    case $(etat_tunnel etat) in
      Running) bon "accès à distance par Tailscale, adresse $ip" ;;
      NeedsLogin) pas "Tailscale demande une nouvelle connexion : $(etat_tunnel lien)" ;;
      *) pas "Tailscale n'est pas relié : vérifie qu'Internet marche et que SteamDuo tourne"; tail -3 "$DISTANCE/tunnel.log" 2>/dev/null || true ;;
    esac
  else [[ $(adresse_locale) == "$ip" ]] && bon "adresse $ip" || pas "l'adresse de la Deck n'est plus $ip : relance « installer », puis « certificat »"; fi
  openssl verify -CAfile "$DONNEES/steamduo-autorite.crt" "$DONNEES/serveur.crt" >/dev/null 2>&1 && bon 'certificat valide' || pas 'certificat expiré : supprime $DONNEES/serveur.crt, relance « installer », puis « certificat »'
  if port_libre "$(ecoute)" "$PORT"; then pas 'SteamDuo ne tourne pas : double-clique sur son icône'
  else
    code=$(curl -s -m 5 --noproxy '*' --cacert "$DONNEES/steamduo-autorite.crt" --connect-to "::$(ecoute):$PORT" -o /dev/null -w '%{http_code}' "https://$ip:$PORT/" || true)
    [[ $code == 200 ]] && bon 'SteamDuo tourne et répond en HTTPS' || pas "SteamDuo répond mal (code $code)"
  fi
  titre 'Sunshine'
  info=$(curl -s -m 5 --noproxy '*' http://127.0.0.1:47989/serverinfo || true)
  if [[ $info == *'<hostname>'* ]]; then bon "Sunshine tourne ($(sed -n 's/.*<state>\([A-Z_]*\)<.*/\1/p' <<< "$info" | tail -1))"
  else pas 'Sunshine ne tourne pas : ouvre-le'; fi
  if grep -aq 'Hang detected' "$HOME/.var/app/dev.lizardbyte.app.Sunshine/config/sunshine/sunshine.log" 2>/dev/null; then
    pas "Sunshine s'est bloqué puis arrêté : rouvre-le (docs/04-image.md, « Sunshine se bloque »)"
  fi
  grep -q '"pair_info": *{' "$DONNEES/data.json" 2>/dev/null && bon 'association enregistrée' || pas 'pas associé : lance « associer »'
  titre 'Pare-feu'
  local f vu=''; for f in firewalld ufw nftables iptables; do
    if systemctl is-active --quiet "$f" 2>/dev/null; then vu=1; dire "  « $f » est actif : il peut bloquer TCP $PORT ou UDP $UDP_MIN-$UDP_MAX"; fi
  done
  [[ -n $vu ]] || dire '  aucun pare-feu connu actif'
  titre 'Derniers messages de SteamDuo'
  { grep -v 'rtc_mdns\|rtpmap\|rtc_dtls::config\|rtc_sctp::endpoint\|unhandled STUN\|discard success\|failed to send video packet' "$DONNEES/serveur.log" 2>/dev/null || true; } | tail -12 | cut -c1-240
  titre 'Dernières alertes de Sunshine'
  { grep -aE ']: (Error|Fatal|Warning):' "$HOME/.var/app/dev.lizardbyte.app.Sunshine/config/sunshine/sunshine.log" 2>/dev/null || true; } | tail -12 | cut -c1-240
}

# KDE retient les écrans autorisés grâce à un jeton gardé par Sunshine.
# On le met de côté et on relance Sunshine : KDE repose alors la question.
ecrans() {
  local app=$SUNSHINE dossier jeton rep service
  # « portal_token », ou « portal_token.<bureau> » dans les Sunshine plus récents.
  dossier="$HOME/.var/app/$app/config/sunshine"
  jetons() { find "$dossier" -maxdepth 1 -type f -name 'portal_token*' ! -name '*.avant' -size +0 2>/dev/null; }
  command -v flatpak >/dev/null || erreur 'flatpak est introuvable.'
  flatpak list --app --columns=application | grep -qx "$app" || erreur "Sunshine (Flatpak) n'est pas installé."
  dire 'KDE va te demander quels écrans partager. Coche tous ceux que tu veux voir'
  dire "sur l'iPhone. Un écran non coché reste invisible."
  dire "Si Sunshine se bloque en changeant d'écran, n'en coche qu'un seul."
  dire "Sunshine va redémarrer : l'iPhone sera coupé un instant."
  read -rp 'Continuer ? [o/N] ' rep
  [[ $rep == [oO] ]] || { dire 'Rien de changé.'; return; }
  service=$(service_sunshine)
  arreter_sunshine
  while read -r jeton; do mv -f -- "$jeton" "$jeton.avant"; done < <(jetons)
  if [[ -n $service ]]; then systemctl --user start "$service"
  else setsid flatpak run "$app" >/dev/null 2>&1 < /dev/null & fi
  dire 'Réponds à la fenêtre de KDE (deux minutes maximum)...'
  local i; for ((i = 0; i < ${STEAMDUO_ATTENTE:-120}; i++)); do
    if [[ -n $(jetons) ]]; then
      find "$dossier" -maxdepth 1 -type f -name 'portal_token*.avant' -delete
      dire "C'est retenu. Sur l'iPhone : touche « Écran », puis 1, 2 ou 3."
      return
    fi
    sleep 1
  done
  for jeton in "$dossier"/portal_token*.avant; do [[ ! -f $jeton ]] || mv -f -- "$jeton" "${jeton%.avant}"; done
  erreur "aucun choix reçu : l'ancien est remis. Redémarre Sunshine, ou relance « ecrans »."
}

mot_de_passe() {
  installe
  port_libre "$(ecoute)" "$PORT" || erreur "arrête d'abord SteamDuo : steamduo.sh arreter"
  dire 'Le compte est recréé : il faudra aussi refaire « associer ».'
  rm -f -- "$DONNEES/data.json"
  creer_compte
}

desinstaller() {
  [[ $(basename -- "$DONNEES") == steamduo* ]] || erreur 'dossier inattendu, je ne touche à rien.'
  local icone rep; icone=$(bureau)/SteamDuo.desktop
  dire "Ceci arrête SteamDuo et supprime :"
  printf '  %s\n' "$DONNEES" "$icone" "$MENU" "$AUTODEMARRAGE" "$UNITES/steamduo.service" "$UNITES/steamduo-sunshine.service"
  read -rp 'Continuer ? [o/N] ' rep
  [[ $rep == [oO] ]] || { dire 'Rien de supprimé.'; return; }
  [[ ! -f $DONNEES/adresse ]] || arreter
  oublier_tailscale
  rm -f -- "$icone" "$MENU" "$AUTODEMARRAGE" "$UNITES/steamduo.service" "$UNITES/steamduo-sunshine.service"
  systemctl --user daemon-reload 2>/dev/null || true
  rm -rf -- "$DONNEES"
  dire 'Supprimé de la Deck. Il reste :'
  dire '  - Sunshine : https://localhost:47990 > Troubleshooting > Unpair, pour « SteamDuo »'
  dire "  - iPhone : Réglages > Général > VPN et gestion de l'appareil > SteamDuo > Supprimer"
  dire "  - iPhone : l'icône SteamDuo, et l'app Tailscale si tu ne t'en sers pas ailleurs"
}

case ${1:-} in
  installer|associer|certificat|distance|lancer|arreter|automatique|demarrer|diagnostic|ecrans|desinstaller) "$@" ;;
  mot-de-passe) mot_de_passe ;;
  *) dire 'Usage : steamduo.sh installer | associer | certificat | distance oui|non | lancer | arreter'
     dire '                   | automatique oui|non | demarrer | ecrans | diagnostic | mot-de-passe | desinstaller'; exit 2 ;;
esac
