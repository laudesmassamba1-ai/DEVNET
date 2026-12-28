#!/usr/bin/env bash
# Met en ligne la « ligne ouverte » de DevNet sur ton compte Cloudflare gratuit,
# puis la relie au site.
#
# Le secret commun est créé ici, posé des deux côtés par l'entrée standard, et
# jamais affiché ni gardé sur cet ordinateur. Relancer le script en crée un neuf.
#
# Avant la première fois : npx wrangler login
#
#   ./scripts/set-live-line.sh            # essai à blanc, n'écrit rien
#   ./scripts/set-live-line.sh --apply    # publie, pose le secret, redéploie
set -euo pipefail
cd "$(dirname "$0")/.."

SITE=devnet-brown.vercel.app
SERVICE=infra/cloudflare/devnet-ligne

echo "Vérification du service…"
npx wrangler deploy --dry-run --cwd "$SERVICE" >/dev/null
echo "Le service se compile."

if npx wrangler whoami 2>&1 | grep -qi "not authenticated"; then
  echo "Cloudflare : pas connecté. Lance d'abord : npx wrangler login" >&2
  [[ "${1:-}" == "--apply" ]] && exit 2
else
  echo "Cloudflare : connecté."
fi

if [[ "${1:-}" != "--apply" ]]; then
  echo "Essai à blanc, rien n'est écrit. Pour de vrai : ./scripts/set-live-line.sh --apply"
  exit 0
fi

URL="$(npx wrangler deploy --cwd "$SERVICE" | tee /dev/stderr | grep -oE 'https://devnet-ligne\.[a-z0-9.-]+\.workers\.dev' | head -1)"
[[ -n "$URL" ]] || { echo "Adresse du service introuvable, je m'arrête avant de toucher au site." >&2; exit 3; }

SECRET="$(openssl rand -hex 32)"
printf '%s' "$SECRET" | npx wrangler secret put LIVE_LINE_SECRET --cwd "$SERVICE"
printf '%s' "$SECRET" | npx vercel env add LIVE_LINE_SECRET --environment production --sensitive --force --yes
printf '%s' "$URL" | npx vercel env add LIVE_LINE_URL --environment production --force --yes
unset SECRET

echo "Je remets le site en ligne avec, compte quelques minutes…"
npx vercel redeploy "$SITE" --environment production
curl -fsS "$URL/sante" && echo
echo "C'est fait. Pour revenir en arrière : npx vercel env rm LIVE_LINE_URL production, puis redéploie."
