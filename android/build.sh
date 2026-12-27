#!/usr/bin/env bash
# Compile l'application Android avec les outils du SDK, sans Gradle ni téléchargement.
#   android/build.sh          → android/build/devnet.apk, signé
#   android/build.sh publier  → le copie aussi dans public/downloads/
set -euo pipefail
cd "$(dirname "$0")"
SDK="${ANDROID_HOME:-$HOME/Android/Sdk}"
TOOLS="$SDK/build-tools/36.1.0"
PLATFORM="$SDK/platforms/android-36/android.jar"
KEYS="../android-twa"
OUT="build"

mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex"
find "$OUT/classes" -name '*.class' -delete
"$TOOLS/aapt2" compile --dir res -o "$OUT/res.zip"
"$TOOLS/aapt2" link -o "$OUT/base.apk" -I "$PLATFORM" --manifest AndroidManifest.xml -A assets \
  --java "$OUT/gen" --custom-package app.devnet -R "$OUT/res.zip" --auto-add-overlay
javac -nowarn -Xlint:-options -Xlint:-deprecation --release 11 -encoding UTF-8 -cp "$PLATFORM" -d "$OUT/classes" \
  $(find src "$OUT/gen" -name '*.java')
"$TOOLS/d8" --release --min-api 26 --lib "$PLATFORM" --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
(cd "$OUT/dex" && zip -q -X ../base.apk classes.dex)
"$TOOLS/zipalign" -f -p 4 "$OUT/base.apk" "$OUT/aligned.apk"
"$TOOLS/apksigner" sign --ks "$KEYS/devnet-release.keystore" --ks-key-alias devnet \
  --ks-pass "file:$KEYS/.keystore-password" --out "$OUT/devnet.apk" "$OUT/aligned.apk"
"$TOOLS/apksigner" verify --print-certs "$OUT/devnet.apk" | grep SHA-256
"$TOOLS/aapt2" dump badging "$OUT/devnet.apk" | grep -E "^(package|launchable|sdkVersion|targetSdk)"

if [ "${1:-}" = "publier" ]; then
  cp "$OUT/devnet.apk" ../public/downloads/devnet.apk
  (cd ../public/downloads && sha256sum devnet.apk > devnet.apk.sha256)
fi
ls -la "$OUT/devnet.apk"
