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
SERVEUR_PID='' TRAVAIL=''

dire()   { printf '%s\n' "$*"; }
titre()  { printf '\n\033[1m%s\033[0m\n' "$*"; }
erreur() { printf '\033[31mErreur :\033[0m %s\n' "$*" >&2; exit 1; }
nettoyer() {
  if [[ -n $SERVEUR_PID ]]; then kill "$SERVEUR_PID" 2>/dev/null || true; wait "$SERVEUR_PID" 2>/dev/null || true; fi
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
installe() { [[ -f $DONNEES/config.json ]] || erreur "SteamDuo n'est pas installé. Lance d'abord : steamduo.sh installer"; }
port_libre() { ! (exec 3<>"/dev/tcp/$1/$2") 2>/dev/null; }

# ── Configuration ───────────────────────────────────────────────
# ecrire_config fichier adresse port premier_compte(true|false) https(true|false)
ecrire_config() {
  python3 -I - "$@" "$DONNEES" "$UDP_MIN" "$UDP_MAX" <<'PY'
import json, os, sys
fichier, ip, port, premier, https, d, umin, umax = sys.argv[1:]
https = https == "true"
config = {
    "data_storage": {"type": "json", "path": f"{d}/data.json",
                     "session_expiration_check_interval": {"secs": 300, "nanos": 0}},
    # Aucun serveur STUN/TURN : la liaison ne peut se faire qu'en local.
    "webrtc": {"ice_servers": [], "include_loopback_candidates": False,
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

# ── Commandes ───────────────────────────────────────────────────
installer() {
  [[ $(id -u) != 0 || -n ${STEAMDUO_ESSAI:-} ]] || erreur "lance ce script sans sudo."
  local o; for o in python3 openssl sha256sum gzip ip; do command -v "$o" >/dev/null || erreur "il manque « $o »."; done
  local ip; ip=$(adresse_locale)

  titre 'Programme'
  mkdir -p -- "$DONNEES/programme"
  (cd "$ICI/serveur" && sha256sum --quiet -c steamduo-serveur.gz.sha256) || erreur 'empreinte SHA-256 incorrecte : fichier abîmé ou modifié.'
  gzip -dc "$ICI/serveur/steamduo-serveur.gz" > "$DONNEES/programme/serveur.neuf"
  chmod 700 "$DONNEES/programme/serveur.neuf"
  "$DONNEES/programme/serveur.neuf" --version >/dev/null || erreur 'ce SteamOS ne peut pas lancer le serveur.'
  mv -f -- "$DONNEES/programme/serveur.neuf" "$DONNEES/programme/steamduo-serveur"
  rm -rf -- "$DONNEES/programme/static"
  cp -r -- "$ICI/application" "$DONNEES/programme/static"
  cp -- "$ICI/deck/steamduo.sh" "$DONNEES/steamduo.sh.neuf"
  chmod 700 "$DONNEES/steamduo.sh.neuf"; mv -f -- "$DONNEES/steamduo.sh.neuf" "$DONNEES/steamduo.sh"
  dire "Copié dans $DONNEES"

  if [[ ! -f $DONNEES/serveur.crt || $(cat "$DONNEES/adresse" 2>/dev/null) != "$ip" ]]; then
    creer_certificat "$ip"; dire "Certificat créé pour $ip"
  fi
  if [[ ! -f $DONNEES/config.json ]]; then rm -f -- "$DONNEES/data.json"; creer_compte; fi
  # Écrit en dernier : le compte existe, plus personne ne peut en créer.
  ecrire_config "$DONNEES/config.json" "$ip" "$PORT" false true

  titre 'Ensuite'
  dire "  1. $DONNEES/steamduo.sh associer      (relie SteamDuo à Sunshine)"
  dire "  2. $DONNEES/steamduo.sh certificat    (une seule fois, pour l'iPhone)"
  dire "  3. $DONNEES/steamduo.sh demarrer"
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
  TRAVAIL=$(mktemp -d); cp -- "$DONNEES/steamduo-autorite.crt" "$TRAVAIL/steamduo.crt"
  titre "Sur l'iPhone, dans Safari"
  dire "  http://$ip:$PORT_CERTIFICAT/steamduo.crt"
  dire
  dire 'Empreinte SHA-256, à comparer avec celle du profil (Réglages > Plus de détails) :'
  openssl x509 -in "$TRAVAIL/steamduo.crt" -noout -fingerprint -sha256 | sed 's/.*=/  /'
  dire; dire 'Quand le profil est téléchargé, reviens ici et appuie sur Ctrl+C.'
  # Ce dossier temporaire ne contient que le certificat public.
  (cd "$TRAVAIL" && python3 -Im http.server "$PORT_CERTIFICAT" --bind "$ip") || true
}

demarrer() {
  installe
  local ip; ip=$(adresse_locale)
  [[ $ip == "$(cat "$DONNEES/adresse")" ]] || erreur "l'adresse de la Deck a changé ($ip). Relance « installer » depuis le dossier téléchargé, puis « certificat »."
  port_libre "$ip" "$PORT" || erreur "le port $PORT est déjà pris : SteamDuo tourne peut-être déjà."
  titre "SteamDuo tourne : https://$ip:$PORT"
  dire 'Garde cette fenêtre ouverte. Ctrl+C pour arrêter.'
  cd "$DONNEES/programme"
  ./steamduo-serveur --config-path "$DONNEES/config.json" &
  SERVEUR_PID=$!
  wait "$SERVEUR_PID"
}

diagnostic() {
  installe
  local ip info code; ip=$(cat "$DONNEES/adresse")
  bon() { printf '  \033[32mOK\033[0m   %s\n' "$*"; }
  pas() { printf '  \033[31mNON\033[0m  %s\n' "$*"; }
  titre 'SteamDuo'
  [[ $(adresse_locale) == "$ip" ]] && bon "adresse $ip" || pas "l'adresse de la Deck n'est plus $ip : relance « installer », puis « certificat »"
  openssl verify -CAfile "$DONNEES/steamduo-autorite.crt" "$DONNEES/serveur.crt" >/dev/null 2>&1 && bon 'certificat valide' || pas 'certificat expiré : supprime serveur.crt, relance « installer », puis « certificat »'
  if port_libre "$ip" "$PORT"; then pas 'SteamDuo ne tourne pas : lance « demarrer » et garde sa fenêtre ouverte'
  else
    code=$(curl -s -m 5 --noproxy '*' --cacert "$DONNEES/steamduo-autorite.crt" -o /dev/null -w '%{http_code}' "https://$ip:$PORT/" || true)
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
  local app=dev.lizardbyte.app.Sunshine dossier jeton rep service=''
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
  systemctl --user is-active --quiet "app-$app.service" 2>/dev/null && service=1
  if [[ -n $service ]]; then systemctl --user stop "app-$app.service"; else flatpak kill "$app" 2>/dev/null || true; fi
  sleep 2
  while read -r jeton; do mv -f -- "$jeton" "$jeton.avant"; done < <(jetons)
  if [[ -n $service ]]; then systemctl --user start "app-$app.service"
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
  local ip; ip=$(cat "$DONNEES/adresse")
  port_libre "$ip" "$PORT" || erreur "arrête d'abord SteamDuo (Ctrl+C dans sa fenêtre)."
  dire 'Le compte est recréé : il faudra aussi refaire « associer ».'
  rm -f -- "$DONNEES/data.json"
  creer_compte
}

desinstaller() {
  if [[ -f $DONNEES/adresse ]]; then
    port_libre "$(cat "$DONNEES/adresse")" "$PORT" || erreur "arrête d'abord SteamDuo (Ctrl+C dans sa fenêtre)."
  fi
  dire "Ceci supprime : $DONNEES"
  local rep; read -rp 'Continuer ? [o/N] ' rep
  [[ $rep == [oO] ]] || { dire 'Rien de supprimé.'; return; }
  [[ $(basename -- "$DONNEES") == steamduo* ]] || erreur 'dossier inattendu, je ne touche à rien.'
  rm -rf -- "$DONNEES"
  dire 'Supprimé de la Deck. Il reste :'
  dire '  - Sunshine : https://localhost:47990 > Troubleshooting > Unpair, pour « SteamDuo »'
  dire "  - iPhone : Réglages > Général > VPN et gestion de l'appareil > SteamDuo > Supprimer"
  dire "  - iPhone : l'icône SteamDuo"
}

case ${1:-} in
  installer|associer|certificat|demarrer|diagnostic|ecrans|desinstaller) "$1" ;;
  mot-de-passe) mot_de_passe ;;
  *) dire 'Usage : steamduo.sh installer | associer | certificat | demarrer | ecrans | diagnostic | mot-de-passe | desinstaller'; exit 2 ;;
esac
