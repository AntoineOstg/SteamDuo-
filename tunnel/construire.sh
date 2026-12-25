#!/usr/bin/env bash
# Reconstruit le tunnel depuis les sources (Go, versions figées par go.sum).
# Ne pas lancer sur la Deck : il faut Go.
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
T=$(mktemp -d); trap 'rm -rf -- "$T"' EXIT
go vet .
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -buildvcs=false -ldflags '-s -w -buildid=' -o "$T/steamduo-tunnel" .
gzip -9nc "$T/steamduo-tunnel" > steamduo-tunnel.gz
sha256sum steamduo-tunnel.gz | tee steamduo-tunnel.gz.sha256
