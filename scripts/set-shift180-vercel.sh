#!/usr/bin/env bash
# Pose les accès Shift180 et Enflesh en production sur Vercel, puis remet le
# site en ligne avec.
#
# Les valeurs sont lues dans .env.local et passent par l'entrée standard : elles
# ne s'affichent pas, et n'apparaissent ni dans l'historique ni dans la liste
# des processus. Vercel les range comme secrets et ne les montre plus ensuite.
#
#   ./scripts/set-shift180-vercel.sh            # essai à blanc, n'écrit rien
#   ./scripts/set-shift180-vercel.sh --apply    # pose les accès et redéploie
set -euo pipefail
cd "$(dirname "$0")/.."

SITE=devnet-brown.vercel.app
FILE="${SHIFT180_ENV_FILE:-.env.local}"
value() { sed -n "s/^$1=//p" "$FILE" | tail -1 | tr -d "\r\n\"' "; }

ready=()
for name in SHIFT180_API_KEY SHIFT180_CLIENT_ID SHIFT180_CLIENT_SECRET; do
  if [[ -n "$(value "$name")" ]]; then
    ready+=("$name")
    echo "$name : trouvé (non affiché)"
  else
    echo "$name : absent de $FILE"
  fi
done
if [[ ${#ready[@]} -eq 0 ]]; then
  echo "Rien à poser." >&2
  exit 2
fi

if [[ "${1:-}" != "--apply" ]]; then
  echo "Essai à blanc, rien n'est écrit. Pour de vrai : ./scripts/set-shift180-vercel.sh --apply"
  exit 0
fi

for name in "${ready[@]}"; do
  value "$name" | npx vercel env add "$name" --environment production --sensitive --force --yes
done
echo "Accès posés. Je remets le site en ligne avec, compte quelques minutes…"
npx vercel redeploy "$SITE" --environment production
echo "C'est fait."
