# DevNet — application Android (TWA)

Cette application est une **Trusted Web Activity** : elle installe DevNet comme une vraie
application Android, mais affiche le site `https://devnet-brown.vercel.app` dans Chrome.
Conséquence importante : **les notifications Web Push continuent de fonctionner** (contrairement
à un simple emballage WebView), et l'application se met à jour toute seule quand le site est
déployé.

## Identité de l'application

- Package Android : `app.devnet.twa`
- URL : `https://devnet-brown.vercel.app/feed`
- Version : `1.0.0` (`versionCode` 1)
- Android minimum : 7.0 (`minSdkVersion` 24)
- APK : `app-release-signed.apk` (signé, prêt à installer)
- Copie publiée : `public/downloads/devnet.apk` (devient téléchargeable après déploiement)
- AAB : `app-release-bundle.aab` (pour Google Play)

## Prérequis pour reconstruire

- Node.js et `npx`
- JDK 17 : `/usr/lib/jvm/java-17-openjdk-amd64`
- Android SDK : `/home/laudes/Android/Sdk`
- Build tools 36.1.0 et plateforme Android 36

## Reconstruire l'APK

```bash
cd android-twa
export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64
export ANDROID_HOME=/home/laudes/Android/Sdk
export ANDROID_SDK_ROOT=/home/laudes/Android/Sdk
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"
export BUBBLEWRAP_KEYSTORE_PASSWORD="$(cat .keystore-password)"
export BUBBLEWRAP_KEY_PASSWORD="$(cat .keystore-password)"
npx --yes @bubblewrap/cli build --skipPwaValidation
```

Pour changer de version, modifier `appVersion` et `appVersionCode` dans `twa-manifest.json`,
puis régénérer le projet avant de reconstruire :

```bash
npx --yes @bubblewrap/cli update --skipVersionUpgrade \
  --manifest="$PWD/twa-manifest.json" --directory="$PWD"
```

## Clé de signature — à sauvegarder absolument

Le fichier `devnet-release.keystore` et le mot de passe `.keystore-password` sont **locaux et
ignorés par Git**. Sans cette clé, il est impossible de publier une mise à jour qui s'installe
par-dessus l'application déjà installée. Sauvegarder les deux dans un gestionnaire de secrets
ou un support chiffré hors du dépôt.

Empreinte SHA-256 de la clé d'upload :

```
B6:84:3C:68:A0:4F:11:EF:25:A3:92:2B:26:01:37:35:06:02:6B:1C:F3:EE:52:EA:5D:45:DD:73:DE:B5:B1:2C
```

## Vérification TWA (barre d'URL masquée)

Le fichier `public/.well-known/assetlinks.json` contient cette empreinte et le package
`app.devnet.twa`. Il doit être déployé sur `https://devnet-brown.vercel.app` pour que Chrome
vérifie l'application et masque la barre d'URL. Sans ce fichier, l'APK fonctionne quand même,
mais s'ouvre comme un onglet Chrome personnalisé.

Après déploiement, vérifier :

```bash
curl -s https://devnet-brown.vercel.app/.well-known/assetlinks.json
```

## Google Play

L'AAB `app-release-bundle.aab` peut être envoyé sur Google Play. Si Play App Signing est activé,
Google re-signe l'application avec une autre clé : ajouter **aussi** l'empreinte SHA-256 affichée
dans la console Play (Configuration > Intégrité de l'application) dans
`public/.well-known/assetlinks.json`, sinon la vérification TWA échouera pour la version Play.

## Limites à connaître

- Android 7+ requis ; si Chrome/TWA n'est pas disponible, l'application s'ouvre dans un onglet
  personnalisé du navigateur (`fallbackType: customtabs`). Le Web Push dépend alors du navigateur
  présent sur l'appareil.
- Sur Xiaomi, Oppo, Vivo, Samsung, etc., autoriser DevNet **et Chrome** à tourner en arrière-plan
  et désactiver leur optimisation de batterie, sinon les notifications peuvent être retardées.
- Une TWA ne peut pas afficher un écran d'appel plein écran comme WhatsApp : pour cela il faut
  une vraie application native avec FCM + `ConnectionService` (Android) et APNs + CallKit (iOS).
