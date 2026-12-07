#!/usr/bin/env sh
# Lance la coquille de bureau contre le serveur de développement local.
# Le serveur écoute en HTTP : le site s'ouvre, mais le service worker et
# le push exigent HTTPS en production — c'est pour le rendu seulement.
set -e

cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  npm install
fi

DEVNET_URL="${DEVNET_URL:-http://localhost:3100}" npx tauri dev
