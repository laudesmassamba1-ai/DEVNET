import { publicSiteUrl } from "@/lib/site-url";
import type { Metadata, Viewport } from "next";
import {
  Archivo,
  JetBrains_Mono,
} from "next/font/google";
import Script from "next/script";
import { BackendGate } from "@/components/BackendGate";
import { CallProvider } from "@/components/calls/CallProvider";
import { CookieConsent } from "@/components/CookieConsent";
import { EventPump } from "@/components/EventPump";
import { EquerreSprite } from "@/components/icons/EquerreSprite";
import { MaintenanceGate } from "@/components/MaintenanceGate";
import { DesktopLinks } from "@/components/DesktopLinks";
import { DesktopShortcuts } from "@/components/DesktopShortcuts";
import { Senses } from "@/components/Senses";
import { VideoLightboxHost } from "@/components/VideoLightbox";
import { OfflineBanner } from "@/components/OfflineBanner";
import { PwaManager } from "@/components/PwaManager";
import { RouteWarmup } from "@/components/RouteWarmup";
import { SessionProvider } from "@/hooks/useSession";
import { TelemetryProvider } from "@/components/TelemetryProvider";
import { ToastProvider } from "@/components/Toast";
import { TourProvider } from "@/components/TourProvider";
import { ShellHost } from "@/components/flamme/ShellHost";
import { LiveDock } from "@/components/live/LiveDock";
import { LiveRemote } from "@/components/live/LiveRemote";
import { Trace } from "@/components/flamme/Trace";
import {
  PWA_ICONS,
  PWA_SHORT_NAME,
  PWA_SPLASHES,
  PWA_THEME_COLOR,
  PWA_MODE_COLORS,
} from "@/lib/pwa";
import { MOTION_LEVEL_KEY, REDUCED_MOTION_KEY } from "@/lib/ui-preferences";
import { DEFAULT_MODE, MODE_KEY } from "@/lib/apparence";
import "./globals.css";
// La maquette validée, recopiée telle quelle : coque et écrans `dn-*`.
// Avant `flamme.css` : son reset `.dn *` ne doit pas effacer les
// espacements des composants `fx-*` et `fl-*` du thème.
import "./dn.css";
import "./dn-site.css";
import "./dn-plus.css";
import "./dn-direct.css";
import "./dn-motion.css";
import "./dn-studio.css";
import "./dn-more.css";
import "./dn-messages.css";
import "./dn-salons.css";
// La peau du thème par défaut, `flamme` : formes, flamme et animations.
import "./flamme.css";
import "./flamme-ui.css";
import "./dn-annonces.css";
import "./dn-communautes.css";

/**
 * Typographie DevNet — une grotesque, une machine.
 *
 * - **Archivo** — tout le texte. Son axe de chasse donne les deux voix :
 *   large et très grasse pour les titres et les stickers, normale pour la
 *   lecture (`font-stretch`, réglé dans `app/dn-site.css`).
 * - **JetBrains Mono** — le code, et rien d'autre.
 */
const archivo = Archivo({
  subsets: ["latin"],
  display: "swap",
  axes: ["wdth"],
  variable: "--font-archivo",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains",
  preload: false,
});

/**
 * Origine publique des métadonnées sociales.
 *
 * Une URL Open Graph doit être absolue : un chemin relatif est ignoré par
 * les aperçus de lien. On préfère l'origine configurée, puis celle que
 * Vercel expose, et seulement en dernier recours l'adresse de production
 * connue. Une installation locale n'annonce donc pas un domaine qui ne lui
 * appartient pas.
 */
const siteUrl = publicSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "DevNet — Le réseau des développeurs africains",
  description:
    "Le réseau social des étudiants et des professionnels du numérique en Afrique.",
  applicationName: PWA_SHORT_NAME,
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: "DevNet",
    title: "DevNet — Le réseau des développeurs africains",
    description:
      "Le réseau social des étudiants et des professionnels du numérique en Afrique.",
    images: [
      {
        url: "/og/devnet.png",
        width: 1200,
        height: 630,
        alt: "DevNet — la communauté des développeurs africains",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "DevNet — Le réseau des développeurs africains",
    description:
      "Le réseau social des étudiants et des professionnels du numérique en Afrique.",
    images: ["/og/devnet.png"],
  },
  appleWebApp: {
    capable: true,
    title: PWA_SHORT_NAME,
    // La page passe sous l'heure et la batterie : `--sa-t` tient le contenu.
    statusBarStyle: "black-translucent",
    startupImage: PWA_SPLASHES.map(({ url, media }) => ({ url, media })),
  },
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: PWA_ICONS.icon48, sizes: "48x48", type: "image/png" },
      { url: PWA_ICONS.icon72, sizes: "72x72", type: "image/png" },
      { url: PWA_ICONS.icon96, sizes: "96x96", type: "image/png" },
      { url: PWA_ICONS.icon144, sizes: "144x144", type: "image/png" },
      { url: PWA_ICONS.icon192, sizes: "192x192", type: "image/png" },
      { url: PWA_ICONS.icon512, sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: PWA_ICONS.appleTouch, sizes: "180x180", type: "image/png" }],
    shortcut: "/favicon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: PWA_THEME_COLOR,
  width: "device-width",
  initialScale: 1,
  /* Le zoom reste permis : le blocage (`maximumScale`, `userScalable`)
     empêchait d'agrandir l'interface, ce qu'une personne malvoyante ne
     peut pas contourner. L'auto-zoom iOS au focus d'un champ vient d'un
     champ de moins de 16 px : c'est la taille des champs qu'il faut
     corriger, pas le droit de zoomer. */
  viewportFit: "cover",
  /* Android redimensionne la mise en page quand le clavier s’ouvre : le
     composeur reste au-dessus, au lieu d’être recouvert. */
  interactiveWidget: "resizes-content",
};

const mediaOrigin = process.env.R2_PUBLIC_URL?.trim().replace(/\/+$/, "") ?? "";

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Les variables de police doivent être sur <html> : une custom property
  // contenant var() est résolue là où elle est déclarée, donc sur :root.
  // Si next/font les posait sur <body>, --font-sans serait invalide à
  // la racine et le fallback système s'appliquerait partout.
  return (
    <html
      lang="fr"
      // `scroll-behavior: smooth` sert aux ancres internes ; cet attribut
      // dit à Next de ne pas l'appliquer pendant une navigation de route,
      // sinon la page défile visiblement vers le haut à chaque clic.
      data-scroll-behavior="smooth"
      data-theme="flamme"
      data-mode={DEFAULT_MODE}
      className={`${archivo.variable} ${jetbrainsMono.variable} `}
      suppressHydrationWarning
    >
      <body className="antialiased">
        <EquerreSprite />
        {/* L'apparence (noir par défaut, clair au choix) est posée avant la
            première peinture : `lib/apparence.ts`. */}
        <Script id="devnet-apparence" strategy="beforeInteractive">
          {`try{if(localStorage.getItem(${JSON.stringify(MODE_KEY)})==="clair"){document.documentElement.dataset.mode="clair";var m=document.querySelectorAll('meta[name="theme-color"]');for(var i=0;i<m.length;i++)m[i].setAttribute("content",${JSON.stringify(PWA_MODE_COLORS.clair)});}}catch(e){}`}
        </Script>
        {/*
          Les médias vivent sur R2, pas sur le domaine de l'app : sans
          indication, le navigateur ne résout ce domaine qu'au moment de la
          première image, ce qui ajoute une poignée de main TLS au chargement
          du fil. Deux `<link>` suffisent, sans dépendance.
        */}
        {mediaOrigin ? (
          <>
            <link rel="preconnect" href={mediaOrigin} crossOrigin="" />
            <link rel="dns-prefetch" href={mediaOrigin} />
          </>
        ) : null}
        {/*
          Le mouvement réduit doit être appliqué **avant** le premier rendu, sinon
          un utilisateur qui demande l'arrêt du mouvement voit une première
          animation. Ce script lit la copie locale et pose
          `data-reduce-motion` sur `<html>` dès l'HTML initial ; le reste de
          l'interface suit ensuite via les jetons CSS.
        */}
        {/*
          Deux `beforeInteractive` au maximum : au-delà, Next en emet un
          troisieme hors du `<body>`, et le navigateur remonte le reste dans
          `<head>`. L'ecouteur du curseur de focus n'a besoin d'aucune
          donnee : il attend le premier chargement normal, a cote de React.
        */}
        <Script id="devnet-motion" strategy="beforeInteractive">
          {`try{var m=localStorage.getItem(${JSON.stringify(REDUCED_MOTION_KEY)})==="true";document.documentElement.dataset.reduceMotion=m?"true":"false";if(!m){var l=localStorage.getItem(${JSON.stringify(MOTION_LEVEL_KEY)});document.documentElement.dataset.motionLevel=(l==="sobre"||l==="essentiel")?l:"standard";}}catch(e){}`}
        </Script>

        <ToastProvider>
          <SessionProvider>
            <CallProvider>
            <PwaManager>
              <RouteWarmup />
              <Trace />
              <LiveDock />
              <LiveRemote />
              <TourProvider>
                <OfflineBanner />
                <MaintenanceGate>
                  <BackendGate>
                    <ShellHost>{children}</ShellHost>
                  </BackendGate>
                </MaintenanceGate>
                <EventPump />
                <TelemetryProvider />
                <CookieConsent />
                {/* Un lien vidéo se lit dans l'app, où qu'il apparaisse —
                    texte, carte, commentaire, message — et jamais dans le
                    navigateur du système (le piège de la coquille bureau). */}
                <VideoLightboxHost />
                <DesktopLinks />
                <Senses />
                <DesktopShortcuts />
              </TourProvider>
            </PwaManager>
            </CallProvider>
          </SessionProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
