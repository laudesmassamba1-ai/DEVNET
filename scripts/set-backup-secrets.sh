#!/usr/bin/env bash
# Relie les sauvegardes de DevNet à KICHUB HQ, puis active celle de GitHub.
#
# Dans l'ordre : crée le jeton de dépôt, met l'API de KICHUB HQ à jour, pose les
# réglages (cet ordinateur, GitHub, Vercel) et lance une sauvegarde d'essai.
# Les valeurs passent par l'entrée standard : elles ne s'affichent pas.
#
#   ./scripts/set-backup-secrets.sh            # essai à blanc, n'écrit rien
#   ./scripts/set-backup-secrets.sh --apply    # pour de vrai
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077

FILE="${DEVNET_ENV_FILE:-.env.local}"
PASS="${DEVNET_BACKUP_PASSPHRASE_FILE:-$HOME/.config/devnet/backup-passphrase}"
HUB="${KICHUB_HQ_DIR:-../KICHUB-HQ}"
SITE=devnet-brown.vercel.app
value() { sed -n "s/^$1=//p" "$2" 2>/dev/null | tail -1 | sed -e 's/\r$//' -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/"; }
# Remplace une ligne sans toucher au reste ; la valeur n'apparaît pas dans la liste des programmes.
keep() {
  local copy; copy="$(mktemp "$2.XXXXXX")"
  { grep -v "^$1=" "$2" || true; printf '%s=%s\n' "$1" "$3"; } > "$copy"
  chmod 600 "$copy" && mv "$copy" "$2"
}
state() { printf 'header = "Authorization: Bearer %s"\n' "$1" | curl -s -m 30 -o /dev/null -w '%{http_code}' -K - "$API/api/sauvegardes/devnet/etat" || true; }

missing=0
check() { if [[ -n "$2" ]]; then echo "$1 : trouvé"; else echo "$1 : absent, $3"; missing=1; fi; }
API="$(value PUBLIC_API_URL "$HUB/.env.local" | sed 's:/*$::')"
check "Adresse de la base" "$(value DATABASE_URL_UNPOOLED "$FILE")" "DATABASE_URL_UNPOOLED dans $FILE"
check "Phrase de passe" "$([[ -s "$PASS" ]] && echo oui)" "$PASS"
check "Adresse de KICHUB HQ" "$API" "PUBLIC_API_URL dans $HUB/.env.local"
check "Réception dans KICHUB HQ" "$([[ -f "$HUB/api/sauvegardes.ts" ]] && echo oui)" "la branche sauvegardes-produits n'est pas fusionnée dans $HUB"

# Le dépôt est public : l'ancienne version publiait l'archive en artefact.
git fetch -q origin main
flow="$(git show origin/main:.github/workflows/db-backup.yml)"
if grep -q "upload-artifact" <<<"$flow" || ! grep -q "KICHUB_HQ_BACKUP_TOKEN" <<<"$flow"; then
  echo "Sauvegarde GitHub : la version en ligne est l'ancienne, elle publierait l'archive. Fusionne d'abord la branche dans main."
  missing=1
else
  echo "Sauvegarde GitHub : version à jour"
fi
[[ $missing -eq 0 ]] || { echo "Il manque quelque chose, rien n'est posé." >&2; exit 2; }

if [[ "${1:-}" != "--apply" ]]; then
  echo "Essai à blanc, rien n'est écrit. Pour de vrai : ./scripts/set-backup-secrets.sh --apply"
  exit 0
fi

TOKEN="$(value SAUVEGARDE_DEVNET_TOKEN "$HUB/.env.local")"
if [[ ${#TOKEN} -lt 32 ]]; then
  TOKEN="$(openssl rand -hex 32)"
  keep SAUVEGARDE_DEVNET_TOKEN "$HUB/.env.local" "$TOKEN"
  echo "Jeton de dépôt créé."
fi

echo "Mise à jour de KICHUB HQ…"
(cd "$HUB" && npm run migrate && npm run deploy)
code=""
for _ in 1 2 3 4 5 6; do code="$(state "$TOKEN")"; [[ "$code" == 200 ]] && break; sleep 5; done
[[ "$code" == 200 ]] || { echo "KICHUB HQ ne reconnaît pas le jeton (réponse $code). Je m'arrête, DevNet n'a pas changé." >&2; exit 3; }
echo "KICHUB HQ reconnaît le jeton."

keep KICHUB_HQ_API_URL "$FILE" "$API"
keep KICHUB_HQ_BACKUP_TOKEN "$FILE" "$TOKEN"

value DATABASE_URL_UNPOOLED "$FILE" | tr -d '\n' | gh secret set DATABASE_URL
tr -d '\n' < "$PASS" | gh secret set DATABASE_PASSPHRASE
printf '%s' "$API" | gh secret set KICHUB_HQ_API_URL
printf '%s' "$TOKEN" | gh secret set KICHUB_HQ_BACKUP_TOKEN
# Les clés R2 ne servent plus à GitHub : autant qu'il ne les ait pas.
for name in R2_ENDPOINT R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY R2_BUCKET; do gh secret delete "$name" 2>/dev/null || true; done

printf '%s' "$API" | npx vercel env add KICHUB_HQ_API_URL --environment production --force --yes
printf '%s' "$TOKEN" | npx vercel env add KICHUB_HQ_BACKUP_TOKEN --environment production --sensitive --force --yes
unset TOKEN
npx vercel redeploy "$SITE" --environment production

gh workflow enable db-backup.yml
gh workflow run db-backup.yml
echo "C'est relié. La sauvegarde d'essai arrive dans KICHUB HQ : Produits → DEVNET → Sauvegardes."
