#!/usr/bin/env bash
# Essaie la préversion de Sunshine qui corrige le blocage pendant le changement
# d'écran, à côté de la version stable. Sans sudo, dans le dossier personnel.
# Usage : sunshine-preversion.sh installer | retirer
set -euo pipefail
umask 077

APP=dev.lizardbyte.app.Sunshine
VERSION=2026.1222.190142
EMPREINTE=1a58f21b94a846032b4bf177b1b514ba6994b3abeb1a571f476418a49cb9de14
URL=https://github.com/LizardByte/Sunshine/releases/download/v$VERSION/sunshine_x86_64.flatpak
CONFIG=$HOME/.var/app/$APP/config/sunshine
SAUVEGARDE=$HOME/.local/share/sunshine-avant-preversion

dire() { printf '%s\n' "$*"; }
titre() { printf '\n\033[1m%s\033[0m\n' "$*"; }
erreur() { printf '\033[31mErreur :\033[0m %s\n' "$*" >&2; exit 1; }
confirmer() { local r; read -rp 'Continuer ? [o/N] ' r; [[ $r == [oO] ]] || { dire 'Rien de changé.'; exit 0; }; }
versions() { flatpak list --app --columns=application,branch,installation | awk -v a="$APP" '$1 == a { print $2, $3 }'; }
repond() { curl -s -m 2 --noproxy '*' http://127.0.0.1:47989/serverinfo 2>/dev/null | grep -q '<hostname>'; }

arreter() {
  SERVICE=''
  local u; for u in "app-$APP.service" steamduo-sunshine.service; do
    if systemctl --user is-active --quiet "$u" 2>/dev/null; then SERVICE=$u; systemctl --user stop "$u"; fi
  done
  flatpak kill "$APP" 2>/dev/null || true
  local i; for ((i = 0; i < 15; i++)); do repond || return 0; sleep 1; done
  erreur "Sunshine ne s'arrête pas : quitte-le depuis son icône, puis relance cette commande."
}

# lancer <options de flatpak run>
lancer() {
  if [[ -n $SERVICE ]]; then systemctl --user start "$SERVICE"
  else setsid flatpak run "$@" "$APP" >/dev/null 2>&1 < /dev/null & fi
  dire 'Sunshine démarre. Si KDE demande quels écrans partager, coche ceux que tu veux.'
  local i; for ((i = 0; i < ${STEAMDUO_ATTENTE:-60}; i++)); do
    if repond; then dire 'Sunshine répond.'; return; fi
    sleep 1
  done
  dire "Sunshine ne répond pas encore. Réponds à KDE, ou ouvre Sunshine depuis le menu."
}

installer() {
  [[ $(uname -m) == x86_64 ]] || erreur 'prévu seulement pour la Steam Deck (x86_64).'
  command -v flatpak >/dev/null || erreur 'flatpak est introuvable.'
  versions | grep -q . || erreur "Sunshine (Flatpak) n'est pas installé."
  ! versions | grep -q '^master ' || erreur 'une préversion est déjà là. Lance « retirer » avant de recommencer.'
  [[ -d $CONFIG ]] || erreur "configuration introuvable : $CONFIG"
  [[ ! -e $SAUVEGARDE ]] || erreur "une ancienne sauvegarde existe : $SAUVEGARDE. Déplace-la d'abord."
  titre "Préversion de Sunshine $VERSION"
  dire '  - version de test, installée pour toi seul, sans sudo'
  dire '  - ta version stable reste installée'
  dire "  - ta configuration est copiée dans $SAUVEGARDE"
  dire '  - Sunshine passera obligatoirement par le portail de KDE (capture = portal)'
  confirmer

  titre 'Téléchargement'
  TEMPORAIRE=$(mktemp -d); trap 'rm -rf -- "$TEMPORAIRE"' EXIT
  local fichier=$TEMPORAIRE/sunshine.flatpak
  curl -fL --progress-bar -o "$fichier" "${STEAMDUO_PAQUET:-$URL}" || erreur 'téléchargement impossible.'
  echo "$EMPREINTE  $fichier" | sha256sum -c --quiet - || erreur "le fichier reçu n'est pas celui attendu : rien n'est installé."
  dire 'Fichier vérifié.'

  titre 'Installation'
  arreter
  cp -a -- "$CONFIG" "$SAUVEGARDE"
  if ! flatpak install --user -y "$fichier"; then
    rm -rf -- "${SAUVEGARDE:?}"
    erreur "installation refusée par Flatpak. Rien n'a changé : rouvre Sunshine."
  fi
  # Sans ce réglage, elle essaierait KWin avant le portail, donc avant ta liste d'écrans.
  touch "$CONFIG/sunshine.conf"
  sed -i '/^[[:space:]]*capture[[:space:]]*=/d' "$CONFIG/sunshine.conf"
  [[ -z $(tail -c1 "$CONFIG/sunshine.conf") ]] || echo >> "$CONFIG/sunshine.conf"
  echo 'capture = portal' >> "$CONFIG/sunshine.conf"
  lancer --user --branch=master
  titre 'Installée'
  dire "Pour revenir en arrière : $0 retirer"
}

retirer() {
  local stable; stable=$(versions | grep -v '^master ' | head -1 || true)
  [[ -n $stable ]] || erreur "la version stable n'est plus installée : réinstalle-la depuis Discover avant de retirer celle-ci."
  versions | grep -q '^master user' || erreur "la préversion n'est pas installée."
  dire "Je retire la préversion et je relance la version « ${stable% *} »."
  [[ ! -d $SAUVEGARDE ]] || dire "Ta configuration d'avant est remise ; celle de l'essai est gardée à côté."
  confirmer
  arreter
  flatpak uninstall --user -y "$APP//master" || ! versions | grep -q '^master user' || erreur 'Flatpak a refusé la suppression.'
  if [[ -d $SAUVEGARDE ]]; then
    mv -- "$CONFIG" "$CONFIG.essai-$(date +%Y%m%d-%H%M%S)"
    mv -- "$SAUVEGARDE" "$CONFIG"
  fi
  lancer "--branch=${stable% *}"
  titre 'Retirée'
  dire "Si l'image ne vient plus : ~/.local/share/steamduo/steamduo.sh ecrans"
}

case ${1:-} in
  installer|retirer) "$1" ;;
  *) dire 'Usage : sunshine-preversion.sh installer | retirer'; exit 2 ;;
esac
