#!/usr/bin/env bash
# Reconstruit le serveur : code d'origine à un commit figé + correctif SteamDuo.
# Usage : serveur/construire.sh [dossier de travail]
# Ne pas lancer sur la Deck : il faut Rust, clang/gcc et cmake.
set -euo pipefail
ICI=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
COMMIT=ba592cac02df8e5bb0ba18f63f50599c88087570
T=${1:-$(mktemp -d)}; mkdir -p "$T"; T=$(cd "$T" && pwd)
if [[ ! -d $T/source ]]; then
  git clone -q https://github.com/MrCreativ3001/moonlight-web-stream "$T/source"
  git -C "$T/source" checkout -q "$COMMIT"
  git -C "$T/source" apply "$ICI/steamduo.patch"
fi
cd "$T/source"
export RUSTFLAGS="--remap-path-prefix=$T=/steamduo --remap-path-prefix=$HOME=/maison -C strip=symbols"
cargo test --release --locked limiteur
cargo build --release --locked
gzip -9nc target/release/web-server > "$ICI/steamduo-serveur.gz"
cd "$ICI" && sha256sum steamduo-serveur.gz | tee steamduo-serveur.gz.sha256
