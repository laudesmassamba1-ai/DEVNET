"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Avatar } from "@/components/Avatar";
import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";
import { haptic } from "@/lib/haptics";
import type { User } from "@/lib/types";

/** Le mode sombre vit dans `devnet:mode` ; le script d'avant peinture du
 *  layout le repose sur <html> avant la première peinture. */
export const MODE_KEY = "devnet:mode";
export const MODE_EVENT = "devnet:mode";

function subscribeMode(onChange: () => void): () => void {
  window.addEventListener(MODE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(MODE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/**
 * La coque du thème « flamme » : le balisage de la maquette validée
 * (`.impeccable/mocks/prototype/index.html`), classe pour classe. Son CSS
 * vit dans `app/dn.css`, recopié tel quel par
 * `scripts/port-maquette-css.cjs` ; ne pas renommer les classes ici sans
 * relancer le port.
 *
 *   .dn-host  ← conteneur « app » (les règles @container de la maquette)
 *     .dn     ← les jetons (clair ; sombre via data-mode="sombre")
 *       .body → aside.side · main.main > section.screen > .wrap · aside.rail
 *       nav.tabbar
 *
 * Elle ne porte aucune logique propre : `DaShell` garde les compteurs, la
 * palette de commandes, le composeur et les raccourcis.
 */

type Dest = { href: string; label: string; icon: FxIconName; match: string[]; count?: "message" | "notification" };

const SIDE: Dest[] = [
  { href: "/feed", label: "Accueil", icon: "house", match: ["/feed", "/post"] },
  { href: "/decouvrir", label: "Explorer", icon: "search", match: ["/decouvrir", "/search"] },
  { href: "/notifications", label: "Notifications", icon: "bell", match: ["/notifications"], count: "notification" },
  { href: "/messages", label: "Messages", icon: "msg", match: ["/messages"], count: "message" },
  { href: "/communities", label: "Communautés", icon: "users", match: ["/communities", "/groups"] },
  { href: "/github", label: "Code", icon: "code", match: ["/github", "/ide", "/projects", "/preview-code"] },
  { href: "/profile", label: "Profil", icon: "user", match: ["/profile", "/u", "/signets", "/settings"] },
];

const TABS: Dest[] = [
  SIDE[0],
  SIDE[1],
  { href: "/communities", label: "Salons", icon: "users", match: ["/communities", "/groups"] },
  SIDE[3],
];

/** Le titre de l'en-tête, page par page (sur ordinateur ; le téléphone
 *  montre le logo sur l'accueil). */
const TITLES: [string, string][] = [
  ["/feed", "Accueil"],
  ["/post", "Publication"],
  ["/decouvrir", "Explorer"],
  ["/search", "Recherche"],
  ["/notifications", "Notifications"],
  ["/messages", "Messages"],
  ["/communities", "Communautés"],
  ["/groups", "Salon"],
  ["/github", "Code"],
  ["/projects", "Projets"],
  ["/profile", "Profil"],
  ["/u", "Profil"],
  ["/signets", "Signets"],
  ["/settings", "Réglages"],
];

function isOn(dest: Dest, pathname: string) {
  return dest.match.some((m) => pathname === m || pathname.startsWith(`${m}/`));
}

function titleOf(pathname: string) {
  return TITLES.find(([m]) => pathname === m || pathname.startsWith(`${m}/`))?.[1] ?? "DevNet";
}

function Badge({ n }: { n: number }) {
  if (n <= 0) return null;
  return <span className="badge">{n > 99 ? "99+" : n}</span>;
}

function Logo() {
  return (
    <Link href="/feed" className="logo" aria-label="DevNet, accueil">
      <span className="mark" aria-hidden="true">{"{ }"}</span>
      <span>devnet</span>
    </Link>
  );
}

export function FlammeShell({
  profile,
  unread,
  rail,
  action,
  tabsSlot,
  onCompose,
  children,
}: {
  profile: User | null;
  unread: { total: number; message: number };
  rail?: React.ReactNode;
  action?: React.ReactNode;
  /** Conservé pour l'appelant ; les onglets de section vivent désormais
   *  dans chaque écran, comme dans la maquette. */
  tabsSlot?: React.ReactNode;
  onCompose: () => void;
  children: React.ReactNode;
}) {
  void tabsSlot;
  const pathname = usePathname();
  /* Mode sombre (chantier 2) : la maquette vit dans les deux visages —
     `data-mode="sombre"` sur <html> bascule tous les jetons flamme. Le
     choix vit dans `localStorage` (`devnet:mode`) ; le script d'avant
     peinture du layout le repose avant la première peinture, donc aucun
     clignotement. */
  const dark = useSyncExternalStore(
    subscribeMode,
    () => document.documentElement.dataset.mode === "sombre",
    () => false,
  );
  const setDarkMode = (on: boolean) => {
    if (on) document.documentElement.dataset.mode = "sombre";
    else delete document.documentElement.dataset.mode;
    try {
      localStorage.setItem(MODE_KEY, on ? "sombre" : "clair");
    } catch {
      /* stockage indisponible : le choix tient pour la session. */
    }
    window.dispatchEvent(new Event(MODE_EVENT));
  };
  const counts = { message: unread.message, notification: unread.total };
  const home = pathname === "/feed";
  /* Les deux écrans qui portent leur propre colonne (liste + volet) comme
     dans la maquette : ni en-tête de page ni marge `.wrap`. */
  const bare = pathname.startsWith("/messages");
  const me = profile ? (
    <Avatar
      handle={profile.pseudo}
      name={profile.prenom}
      src={profile.avatar_url}
      color={profile.avatar_color}
      px={32}
    />
  ) : (
    <FxIcon name="user" size={24} />
  );

  return (
    <div className="dn-host">
      <div className="dn">
        <div className={`body${rail && !bare ? "" : " dn-norail"}`}>
          <aside className="side" aria-label="Navigation">
            <Logo />
            {SIDE.map((dest) => (
              <Link
                key={dest.href}
                href={dest.href}
                className="nav"
                aria-current={isOn(dest, pathname) ? "page" : undefined}
              >
                <FxIcon name={dest.icon} size={24} />
                {dest.label}
                {dest.count ? <Badge n={counts[dest.count]} /> : null}
              </Link>
            ))}
            <button type="button" className="btn pri lg dn-side-pub" onClick={onCompose}>
              <FxIcon name="edit" size={18} />
              Publier
            </button>
            {profile ? (
              <div className="me">
                <Avatar
                  handle={profile.pseudo}
                  name={profile.prenom}
                  src={profile.avatar_url}
                  color={profile.avatar_color}
                  px={38}
                />
                <div className="dn-me-who">
                  <b>{profile.prenom || profile.pseudo}</b>
                  <div className="meta">@{profile.pseudo}</div>
                </div>
                <button
                  type="button"
                  className="ib dn-theme-toggle"
                  aria-label={dark ? "Revenir au thème clair" : "Passer au thème sombre"}
                  aria-pressed={dark}
                  onClick={() => setDarkMode(!dark)}
                >
                  <FxIcon name={dark ? "sun" : "moon"} size={20} />
                </button>
                <Link href="/settings" className="ib" aria-label="Réglages">
                  <FxIcon name="settings" size={20} />
                </Link>
              </div>
            ) : null}
          </aside>

          <main className="main" id="main-content">
            <section className={`screen active${bare ? " dn-bare" : ""}`}>
              {bare ? (
                <>
                  <h1 className="sr-only">{titleOf(pathname)}</h1>
                  {children}
                </>
              ) : (
                <div className="wrap">
                  <header className={`hdr${home ? " home" : ""}`}>
                    <span className="m-only dn-hdr-logo">
                      <Logo />
                    </span>
                    <h1 className="disp d-only dn-hdr-title">{titleOf(pathname)}</h1>
                    {action ? <div className="dn-hdr-action">{action}</div> : null}
                    <Link href="/notifications" className="ib m-only" aria-label="Notifications">
                      <FxIcon name="bell" size={24} />
                      <Badge n={counts.notification} />
                    </Link>
                    <Link href="/profile" className="ib m-only" aria-label="Ton profil">
                      {me}
                    </Link>
                  </header>
                  {children}
                </div>
              )}
            </section>
          </main>

          {rail && !bare ? (
            <aside className="rail" aria-label="À côté">
              {rail}
            </aside>
          ) : null}
        </div>

        <TabBar pathname={pathname} messages={counts.message} onCompose={onCompose} />
      </div>
    </div>
  );
}

/** La barre basse flottante de la maquette : quatre destinations, Publier
 *  en flamme au centre, une pastille qui glisse sous l'onglet ouvert. */
function TabBar({
  pathname,
  messages,
  onCompose,
}: {
  pathname: string;
  messages: number;
  onCompose: () => void;
}) {
  const barRef = useRef<HTMLElement>(null);
  const [ind, setInd] = useState<{ x: number; w: number } | null>(null);
  const activeIndex = TABS.findIndex((dest) => isOn(dest, pathname));

  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const place = () => {
      const el = bar.querySelector<HTMLElement>('[aria-current="page"]');
      setInd(el ? { x: el.offsetLeft, w: el.offsetWidth } : null);
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [activeIndex]);

  const tab = (dest: Dest, i: number) => (
    <Link
      key={dest.href + dest.label}
      href={dest.href}
      className="t"
      aria-current={i === activeIndex ? "page" : undefined}
      onPointerDown={() => haptic("light")}
    >
      <FxIcon name={dest.icon} size={24} />
      {dest.label}
      {dest.icon === "msg" ? <Badge n={messages} /> : null}
    </Link>
  );

  return (
    <nav ref={barRef} className="tabbar" aria-label="Navigation mobile">
      <span
        className="tind"
        aria-hidden="true"
        style={ind ? { left: 0, transform: `translateX(${ind.x}px)`, width: ind.w, opacity: 1 } : { opacity: 0 }}
      />
      {TABS.slice(0, 2).map((dest, i) => tab(dest, i))}
      <button
        type="button"
        className="pub"
        aria-label="Publier"
        onClick={() => {
          haptic("medium");
          onCompose();
        }}
      >
        <FxIcon name="plus" size={26} />
      </button>
      {TABS.slice(2).map((dest, i) => tab(dest, i + 2))}
    </nav>
  );
}
