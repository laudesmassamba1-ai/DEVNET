# DevNet — clients installés

DevNet est un site Next.js. Les trois « applications » (Android, Linux,
Windows) sont des coques natives autour de **la même URL** : il n'y a pas
de seconde base de code à maintenir, donc aucune version qui prend du
retard. À chaque ouverture, la coque charge le site déployé ; quand le
site change, l'application change. C'est ce qui remplace un canal de mise
à jour.

Pour les cas hors ligne, le service worker (`public/sw.js`) garde les
pages visitées, le fil et les médias.

## Android — TWA (Bubblewrap)

`android-twa/` contient le projet Bubblewrap signé. Le paquet
`app.devnet.twa` n'est pas un WebView nu : c'est le Chrome installé qui
affiche le site (Trusted Web Activity). Conséquences directes, à ne pas
perdre :

- le Web Push (écran verrouillé) et le service worker fonctionnent,
- le rendu suit Chrome, donc les mises à jour suivent Chrome,
- `public/.well-known/assetlinks.json` déclare l'empreinte SHA-256 de la
  clé d'upload : sans ce fichier, Android retombe sur une barre d'URL.

Construire et signer :

```sh
cd android-twa
npx @bubblewrap/cli build
cp app-release-signed.apk ../public/downloads/devnet.apk
sha256sum ../public/downloads/devnet.apk > ../public/downloads/devnet.apk.sha256
```

## Linux et Windows — Tauri (Rust)

`desktop/` est un projet Tauri v2 : une fenêtre native qui charge **la même
URL** que le téléphone, dans la WebView du système (WebKitGTK sur Linux,
WebView2 sur Windows). Le binaire pèse quelques mégaoctets là où Electron
en embarquerait 150, et la page reste celle du site : quand le site change,
l'application change.

Ce que Rust ajoute, et que le web ne sait pas faire seul
(`desktop/src-tauri/src/lib.rs`) :

| Capacité | Web | Coquille de bureau |
| --- | --- | --- |
| Notification | bannière du navigateur, onglet vivant | `notify_native` : libnotify / toasts Action Center, fenêtre fermée comprise |
| Badge | `setAppBadge` (Chrome, iOS 16.4+) | `set_taskbar_badge` : zone de notification (Linux), barre des tâches (Windows) |
| Instance | plusieurs onglets | une seule : un second lancement ramène la fenêtre |
| Liens externes | sortie de l'origine par le navigateur | interceptés par la page (`components/DesktopLinks`), confiés à `open_external` → `xdg-open` / `explorer` |
| Réseau | `navigator.onLine`, faux positif fréquent | sonde système toutes les 20 s, événement `devnet:desktop-network` |
| Zoom | Ctrl +/- du navigateur | menus natifs, taille de police racine |
| Hors ligne | service worker | service worker **et** WebView disque (cache persistant) |

Le pont vers la page est `lib/desktop.ts` : sans la coquille, chaque
fonction retombe sur l'API du navigateur — il n'y a pas deux interfaces,
seulement deux socles.

```sh
cd desktop
npm install
npm run dev            # fenêtre native (DEVNET_URL = http://localhost:3100 ./dev.sh)
npm run build:linux    # .deb (buildé et vérifié ici) + .AppImage
npm run build:windows  # .msi + .exe (NSIS) dans target\release\bundle
npm run check          # cargo check, sans linker
```

`DEVNET_URL` change l'adresse chargée (`cargo build` avec la variable
positionnée) ; sans elle, la production.

**Ce qu'un build Linux exige** : `libwebkit2gtk-4.1-dev`, `libgtk-3-dev`,
`libayatana-appindicator3-dev`, `librsvg2-dev`, `patchelf`.

Le paquet publié est dans `public/downloads/devnet-linux.deb` (empreinte
SHA-256 à côté) et /settings le propose au téléchargement. Il dépend des
greffons GStreamer (`libav`, `good`, `bad`, `ugly`) : WebKitGTK s'en sert
pour décoder une vidéo, et sans eux une machine neuve n'a qu'un rectangle
noir à la place du film.

**Le garde de navigation ne trie pas par origine.** Il l'a fait, et il
cassait la lecture : la politique de navigation voit aussi les *cadres*,
donc le lecteur YouTube d'une publication partait dans le navigateur à
chaque clic. La coquille ne refuse plus que les protocoles non-web ; une
sortie vers un site est décidée par la page, qui appelle `open_external`. L'AppImage
échoue sur cette machine : Linux Mint 22 n'a pas l'image FUSE des
AppImage, et le bundler ne sait pas la contourner sans `libfuse2`. Le
`.deb` est la voie normale sur Debian/Ubuntu/Mint ; l'AppImage reste
utile aux distributions sans dpkg, à produire là où `libfuse2` existe.

Une build de version demande ~1,5 Go libres. `crate-type = ["rlib"]`
évite l'archive statique, inutile pour un binaire de bureau.

Pour un exécutable Windows depuis Linux il faudrait Rust ciblé MSVC, une
chaîne MSVC et un SDK Windows : c'est une machine Windows (ou une CI qui
en loue une) qui le produit, pas un cross-build approximatif via Wine.

## Mac — la même coquille, compilée par GitHub

Un Mac est nécessaire pour compiler. `.github/workflows/desktop-mac.yml` en
emprunte un à GitHub, gratuitement pour un dépôt public : Actions → « Application
Mac » → Run workflow. Le `.dmg` convient aux Mac Apple et Intel. Il reste attaché
au run, et n'est publié que si « publier » est coché.

Sans compte Apple Developer (99 $ par an), Apple ne reconnaît pas l'application.
Au premier lancement : Réglages Système → Confidentialité et sécurité → « Ouvrir
quand même ».

Le partage d'écran et les notifications n'ont pas été essayés sur un vrai Mac.

## PWA (iOS, Android sans APK, bureau)

Rien à construire : `manifest.webmanifest`, le service worker et le bouton
d'installation de `/settings` suffisent. Sur iOS c'est la seule voie —
aucun IPA hors App Store.

## Mise à jour automatique avec le site

Trois canaux, un même contenu :

1. **Coquilles (Android TWA, Tauri)** — elles chargent le site déployé. Un
   déploiement suffit : rien à publier, rien à télécharger, pas de version
   qui prend du retard.
2. **Service worker** — `PwaManager` compare le service worker en ligne au
   service worker actif. Nouvelle version prête → bannière qui propose de
   recharger (`SKIP_WAITING`, puis navigation), avec « Plus tard » ;
   l'onglet suivant l'applique sans rien demander.
3. **Paquets installés** (APK, `.deb`, `.msi`) — un binaire qui a besoin
   d'une nouvelle permission ne peut pas se mettre à jour tout seul ; il
   le signale à l'écran des réglages, avec l'empreinte du fichier publié
   pour que la mise à jour soit vérifiable.
