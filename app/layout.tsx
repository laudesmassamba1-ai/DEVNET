import type { Metadata, Viewport } from "next";
import { Space_Grotesk } from "next/font/google";
import localFont from "next/font/local";
import Script from "next/script";
import { BackendGate } from "@/components/BackendGate";
import { CookieConsent } from "@/components/CookieConsent";
import { EventPump } from "@/components/EventPump";
import { MaintenanceGate } from "@/components/MaintenanceGate";
import { OfflineBanner } from "@/components/OfflineBanner";
import { PwaManager } from "@/components/PwaManager";
import { RouteWarmup } from "@/components/RouteWarmup";
import { SessionProvider } from "@/hooks/useSession";
import { ToastProvider } from "@/components/Toast";
import { TourProvider } from "@/components/TourProvider";
import {
  PWA_ICONS,
  PWA_SHORT_NAME,
  PWA_SPLASHES,
  PWA_THEME_COLOR,
} from "@/lib/pwa";
import { MOTION_LEVEL_KEY, REDUCED_MOTION_KEY } from "@/lib/ui-preferences";
import "./globals.css";

/**
 * Typographie DevNet — deux familles, deux rôles.
 *
 * - **Instrument Sans** — interface et lecture, avec une graisse variable
 *   pour garder une hiérarchie nette sans ajouter une troisième famille.
 * - **IBM Plex Mono** — la donnée : compteurs, pseudos, libellés de
 *   colonne, code. Le mono n'est pas un effet « technique », c'est ce qui
 *   fait qu'un compteur ne saute pas et qu'une colonne s'aligne.
 */

const instrumentSans = localFont({
  src: "./fonts/InstrumentSansVariable.ttf",
  display: "swap",
  variable: "--font-instrument",
  weight: "400 700",
});

/* La voix des titres. Une seule famille d'affichage, auto-hébergée par
   next/font : aucune requête vers Google au runtime. */
const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-grotesk",
  preload: false,
});

const plexMono = localFont({
  src: [
    { path: "./fonts/IBMPlexMono-Regular.ttf", weight: "400" },
    { path: "./fonts/IBMPlexMono-Medium.ttf", weight: "500" },
    { path: "./fonts/IBMPlexMono-SemiBold.ttf", weight: "600" },
    { path: "./fonts/IBMPlexMono-Bold.ttf", weight: "700" },
  ],
  display: "swap",
  preload: false,
  variable: "--font-plex-mono",
});

export const metadata: Metadata = {
  title: "DevNet — Le réseau des développeurs africains",
  description:
    "La plateforme d'échange entre étudiants et professionnels du numérique en Afrique.",
  applicationName: PWA_SHORT_NAME,
  appleWebApp: {
    capable: true,
    title: PWA_SHORT_NAME,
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
      className={`${instrumentSans.variable} ${plexMono.variable} ${spaceGrotesk.variable}`}
      // Le thème est unique : le document n'a pas d'attribut à
      // resynchroniser après l'hydratation.
      suppressHydrationWarning
    >
      <body className="antialiased">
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
        <Script id="devnet-motion" strategy="beforeInteractive">
          {`var m=localStorage.getItem(${JSON.stringify(REDUCED_MOTION_KEY)})==="true";document.documentElement.dataset.reduceMotion=m?"true":"false";if(!m){var l=localStorage.getItem(${JSON.stringify(MOTION_LEVEL_KEY)});document.documentElement.dataset.motionLevel=(l==="sobre"||l==="essentiel")?l:"standard";}}catch(e){}`}
        </Script>
        {/*
          `beforeinstallprompt` part **avant** l'hydratation : le navigateur
          décide que l'application est installable en lisant le manifeste,
          puis émet l'événement pendant le chargement de la page. Un écouteur
          posé dans un `useEffect` arrive après, et l'événement est perdu —
          l'invite d'installation ne s'affichait donc jamais. On le capture
          ici, dès l'HTML initial, et on le signale à React.
        */}
        <Script id="devnet-install-prompt" strategy="beforeInteractive">
          {`window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__devnetInstallPrompt=e;window.dispatchEvent(new Event("devnet:install-available"));});`}
        </Script>
        <ToastProvider>
          <SessionProvider>
            <PwaManager>
              <RouteWarmup />
              <TourProvider>
                <OfflineBanner />
                <MaintenanceGate>
                  <BackendGate>{children}</BackendGate>
                </MaintenanceGate>
                <EventPump />
                <CookieConsent />
              </TourProvider>
            </PwaManager>
          </SessionProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
