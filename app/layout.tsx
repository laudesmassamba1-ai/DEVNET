import type { Metadata, Viewport } from "next";
import {
  Bricolage_Grotesque as BricolageGrotesque,
  Inter,
  JetBrains_Mono,
  Plus_Jakarta_Sans as PlusJakartaSans,
  Space_Grotesk as SpaceGrotesk,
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
import { VideoLightboxHost } from "@/components/VideoLightbox";
import { OfflineBanner } from "@/components/OfflineBanner";
import { PwaManager } from "@/components/PwaManager";
import { RouteWarmup } from "@/components/RouteWarmup";
import { SessionProvider } from "@/hooks/useSession";
import { ThemeSync } from "@/components/ThemeSync";
import { TelemetryProvider } from "@/components/TelemetryProvider";
import { ToastProvider } from "@/components/Toast";
import { TourProvider } from "@/components/TourProvider";
import {
  PWA_ICONS,
  PWA_SHORT_NAME,
  PWA_SPLASHES,
  PWA_THEME_COLOR,
  PWA_THEME_COLORS,
} from "@/lib/pwa";
import { MOTION_LEVEL_KEY, REDUCED_MOTION_KEY } from "@/lib/ui-preferences";
import { DEFAULT_THEME, THEMES, THEME_KEY, THEME_LOCKED } from "@/lib/themes";
import "./globals.css";
// La peau du second thème : elle ne touche qu'aux formes de `classique`.
import "./classique.css";
// La maquette validée, recopiée telle quelle : coque et écrans `dn-*`.
// Avant `flamme.css` : son reset `.dn *` ne doit pas effacer les
// espacements des composants `fx-*` et `fl-*` du thème.
import "./dn.css";
import "./dn-site.css";
// La peau du thème par défaut, `flamme` : formes, flamme et animations.
import "./flamme.css";
import "./flamme-ui.css";

/**
 * Typographie DevNet — deux familles, deux rôles.
 *
 * - **Instrument Sans** — interface et lecture, avec une graisse variable
 *   pour garder une hiérarchie nette sans ajouter une troisième famille.
 * - **IBM Plex Mono** — la donnée : compteurs, pseudos, libellés de
 *   colonne, code. Le mono n'est pas un effet « technique », c'est ce qui
 *   fait qu'un compteur ne saute pas et qu'une colonne s'aligne.
 */

/* Les deux familles du thème `flamme` : Bricolage Grotesque pour les titres
   et les chiffres de progression, Plus Jakarta Sans pour l'interface. Elles
   ne sont lues que par ce thème (`app/flamme.css`), d'où `preload: false`. */
const bricolage = BricolageGrotesque({
  subsets: ["latin"],
  display: "swap",
  weight: ["600", "700", "800"],
  variable: "--font-bricolage",
  preload: false,
});

const jakarta = PlusJakartaSans({
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  preload: false,
});

const spaceGrotesk = SpaceGrotesk({
  subsets: ["latin"],
  display: "swap",
  weight: ["500", "600", "700"],
  variable: "--font-grotesk",
  preload: false,
});

/* Inter pour le texte courant — la charte le prescrit explicitement, et
   c'est le seul vrai changement de police : Space Grotesk reste aux
   titres, JetBrains Mono aux données. Un corps en grotesque de titre se
   lit mal sur trois lignes. */
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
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
const siteUrl =
  process.env.APP_PUBLIC_ORIGIN?.trim() ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "https://devnet-brown.vercel.app");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "DevNet — Le réseau des développeurs africains",
  description:
    "La plateforme d'échange entre étudiants et professionnels du numérique en Afrique.",
  applicationName: PWA_SHORT_NAME,
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: "DevNet",
    title: "DevNet — Le réseau des développeurs africains",
    description:
      "Publications, projets, communautés et exécution de code : un endroit pour apprendre et construire ensemble.",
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
      "Publications, projets, communautés et exécution de code : un endroit pour apprendre et construire ensemble.",
    images: ["/og/devnet.png"],
  },
  appleWebApp: {
    capable: true,
    title: PWA_SHORT_NAME,
    // La charte est claire : une barre « black-translucent » y poserait
    // du texte blanc sur du papier. Le thème par défaut décide, le
    // classique garde sa propre couleur de barre au changement.
    statusBarStyle: "default",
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

/** Les idéaux de thème, pour le script de pré-peinture (source unique). */
const THEME_IDS = JSON.stringify(
  THEME_LOCKED ? [DEFAULT_THEME] : THEMES.map((theme) => theme.id),
);
const THEME_COLORS = JSON.stringify(PWA_THEME_COLORS);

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
      data-theme={DEFAULT_THEME}
      className={`${spaceGrotesk.variable} ${inter.variable} ${jetbrainsMono.variable} ${bricolage.variable} ${jakarta.variable}`}
      suppressHydrationWarning
    >
      <body className="antialiased">
        <EquerreSprite />
        {/*
          Trois thèmes habitent l'app (`lib/themes.ts`) : la flamme par défaut,
          la charte papier et le classique orange/noir pour qui les réclame. Le réglage
          vit dans `localStorage` ; le script ci-dessous le pose sur `<html>`
          **avant** la première peinture — un thème qui arrive après peinture
          est un thème qui clignote. Le thème du compte sert ensuite de valeur
          de départ sur un appareil qui n'a jamais choisi (`ThemeSync`).
        */}
        <Script id="devnet-theme" strategy="beforeInteractive">
          {`try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(t&&${THEME_IDS}.indexOf(t)>=0){document.documentElement.dataset.theme=t;var c=${THEME_COLORS}[t];if(c){var m=document.querySelectorAll('meta[name="theme-color"]');for(var i=0;i<m.length;i++)m[i].setAttribute("content",c);}}if(localStorage.getItem("devnet:mode")==="sombre"){document.documentElement.dataset.mode="sombre";var n=document.querySelectorAll('meta[name="theme-color"]');for(var k=0;k<n.length;k++)n[k].setAttribute("content","#0D0E10");}}catch(e){}`}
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
            <ThemeSync />
            <PwaManager>
              <RouteWarmup />
              <TourProvider>
                <OfflineBanner />
                <MaintenanceGate>
                  <BackendGate>{children}</BackendGate>
                </MaintenanceGate>
                <EventPump />
                <TelemetryProvider />
                <CookieConsent />
                {/* Un lien vidéo se lit dans l'app, où qu'il apparaisse —
                    texte, carte, commentaire, message — et jamais dans le
                    navigateur du système (le piège de la coquille bureau). */}
                <VideoLightboxHost />
                <DesktopLinks />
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
