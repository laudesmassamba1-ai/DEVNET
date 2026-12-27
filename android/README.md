# DevNet pour Android

Une application native, en Java, sans dépendance : une fenêtre bord à bord qui
affiche le site, et ce que le navigateur ne sait pas faire.

```bash
android/build.sh            # android/build/devnet.apk, signé
android/build.sh publier    # le copie dans public/downloads/
```

Il faut le SDK Android (`platforms/android-36`, `build-tools/36.1.0`) et un JDK.
Rien n'est téléchargé. La clé est celle de `android-twa/` : l'application
s'installe par-dessus la version 1. **Garde une copie de cette clé.**

| Fichier | Rôle |
| --- | --- |
| `MainActivity` | fenêtre, marges, permissions, retour, miniature |
| `Bridge` + `lib/native.ts` | ce que la page peut demander |
| `assets/pont.js` | posé dans la page : marges, `getDisplayMedia`, fichiers |
| `SessionService` | appel ou direct en arrière-plan, image de l'écran |
| `WatchService` | appels et messages quand l'application est fermée |
| `Phone`, `Haptics`, `Alerts` | son, vibrations, notifications |

À chaque version publiée, augmente `versionCode` dans `AndroidManifest.xml` et
`VERSION` dans `MainActivity`.

`WatchService` demande `/api/native/veille` toutes les 20 à 45 secondes. Un
réveil instantané passerait par Firebase, donc par un compte Google.
