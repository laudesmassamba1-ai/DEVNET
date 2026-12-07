# DevNet sur iPhone — les options réalistes

Contrairement à Android, Apple n'autorise pas l'installation d'un fichier `.ipa` téléchargé
depuis un site web. Il n'existe pas d'équivalent de l'APK. Voici les chemins légitimes, du plus
simple au plus lourd.

## Option 1 — La PWA « Sur l'écran d'accueil » (recommandée, sans App Store)

C'est déjà une vraie application pour iPhone : elle a son icône, s'ouvre en plein écran, garde
la session et reçoit les notifications Web Push (iOS 16.4+). Aucun compte Apple Developer,
aucun App Store, aucun délai de validation.

1. Ouvrir `https://devnet-brown.vercel.app` dans **Safari** (pas Chrome sur iPhone).
2. Toucher **Partager** (carré avec flèche), puis **Sur l'écran d'accueil**.
3. Ouvrir DevNet depuis l'icône, se connecter, accepter les notifications.

Limites : pas de sonnerie personnalisée, pas d'écran d'appel plein écran, boutons d'action
limités. C'est le même niveau que l'APK TWA, pas celui d'une application native WhatsApp.

## Option 2 — TestFlight (vraie app, distribution sans App Store public)

TestFlight permet d'installer une version bêta auprès de testeurs via un lien, sans passer par
la fiche App Store publique. C'est la voie légitime pour distribuer une app iOS hors App Store.

Prérequis :

- **Apple Developer Program** : 99 $/an (compte individuel ou entreprise).
- Un Mac avec Xcode (ou un service de build macOS dans le cloud).
- App Store Connect : créer l'app, téléverser le build, inviter les testeurs.

Points importants :

- Testeurs internes : jusqu'à 100 personnes de l'équipe, sans revue App Store.
- Testeurs externes : jusqu'à 10 000 personnes, avec une revue TestFlight (plus légère que
  l'App Store, mais réelle).
- Chaque build TestFlight expire au bout de 90 jours ; il faut donc reconstruire régulièrement.
- Impossible de compiler un `.ipa` sur ce serveur Linux : il faut macOS/Xcode ou un CI macOS
  (Codemagic, Bitrise, GitHub Actions avec runner macOS, etc.).

## Option 3 — App Store public

Même compte Apple Developer, plus la revue App Store complète. C'est la seule voie pour être
référencé publiquement dans l'App Store. Délai variable (souvent 1 à 7 jours), règles Apple
strictes sur les apps qui ne sont qu'un site web emballé (risque de rejet au titre du guideline
4.2 « Minimum Functionality »).

## Option 4 — Ad Hoc (appareils enregistrés)

Jusqu'à 100 iPhone/iPad dont les UDID sont enregistrés à l'avance, pour un an. Pratique pour
une équipe fermée, inutilisable pour « tous les iPhone ». Nécessite aussi un Mac et le compte
Apple Developer.

## Ce qui ne marche pas

- Télécharger un `.ipa` et l'installer sur un iPhone non jailbreaké : Apple le bloque.
- Le sideloading gratuit (AltStore, Sideloadly) : le certificat expire au bout de 7 jours et
  demande un ordinateur ; ce n'est pas une solution de distribution.
- L'entreprise (Apple Developer Enterprise) : réservée aux salariés d'une organisation, pas au
  grand public.
- La distribution web dans l'UE : uniquement dans l'UE, avec notarisation Apple et conditions
  strictes ; ne couvre pas le reste du monde.

## Si l'on veut une vraie app iOS avec notifications d'appel

Il faut une application native (Swift/SwiftUI, ou React Native/Expo avec modules natifs) et :

- **APNs** pour les notifications classiques ;
- **PushKit + CallKit** pour les appels entrants, avec un certificat VoIP et des entitlements
  spécifiques ;
- un serveur qui envoie les pushes APNs (et FCM côté Android) ;
- une revue App Store attentive : les apps de type WhatsApp doivent respecter les règles
  CallKit (l'interface d'appel doit être native, pas un simple écran web).

C'est un chantier séparé de plusieurs jours/semaines, pas un emballage de la PWA. La PWA et
l'APK TWA restent la solution immédiate pour les notifications et l'usage quotidien.

## Recommandation pour DevNet

1. **Maintenant** : PWA sur l'écran d'accueil pour iPhone (option 1), APK TWA pour Android.
2. **Quand il y aura un vrai besoin de distribution iOS** : TestFlight (option 2) avec un build
   macOS, puis App Store si le produit est prêt.
3. **Ne pas** construire un simple wrapper WebView iOS : il perdrait le Web Push et se ferait
   probablement rejeter par l'App Store.
