"use client";

import Link from "next/link";
import { Logo as BrandMark } from "@/components/Logo";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FlammeRail } from "@/components/flamme/FlammeRail";
import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";
import { MenuSheet } from "@/components/flamme/MenuSheet";
import { StripScroller } from "@/components/flamme/StripScroller";
import { getBackFallback } from "@/lib/navigation";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useMode } from "@/hooks/useMode";
import { haptic } from "@/lib/haptics";
import { fetchCommunities, fetchMyCommunityIds } from "@/lib/communities";
import type { Community, User } from "@/lib/types";

/**
 * La coque du thème « flamme » : le balisage de la maquette validée
 * (`.impeccable/mocks/prototype/index.html`), classe pour classe. Son CSS
 * vit dans `app/dn.css`, recopié tel quel par
 * `scripts/port-maquette-css.cjs` ; ne pas renommer les classes ici sans
 * relancer le port.
 *
 *   .dn-host  ← conteneur « app » (les règles @container de la maquette)
 *     .dn     ← les jetons (sombre par défaut ; clair via data-mode="clair")
 *       .body → aside.side · main.main > section.screen > .wrap · aside.rail
 *       nav.tabbar
 *
 * Elle ne porte aucune logique propre : `DaShell` garde les compteurs, la
 * palette de commandes, le composeur et les raccourcis.
 */

type Dest = { href: string; label: string; icon: FxIconName; match: string[]; count?: "message" | "notification" };

const SIDE: Dest[] = [
  { href: "/feed", label: "Accueil", icon: "house", match: ["/feed", "/post", "/live"] },
  { href: "/decouvrir", label: "Explorer", icon: "search", match: ["/decouvrir", "/search"] },
  { href: "/agenda", label: "Agenda", icon: "cal", match: ["/agenda"] },
  { href: "/notifications", label: "Notifications", icon: "bell", match: ["/notifications"], count: "notification" },
  { href: "/messages", label: "Messages", icon: "msg", match: ["/messages"], count: "message" },
  { href: "/groups", label: "Salons", icon: "hash", match: ["/groups"] },
  { href: "/communities", label: "Communautés", icon: "users", match: ["/communities"] },
  { href: "/projects", label: "Projets", icon: "fork", match: ["/projects"] },
  { href: "/github", label: "Code", icon: "code", match: ["/github", "/ide", "/preview-code"] },
  { href: "/signets", label: "Signets", icon: "bookmark", match: ["/signets"] },
  { href: "/profile", label: "Profil", icon: "user", match: ["/profile"] },
  { href: "/settings", label: "Réglages", icon: "settings", match: ["/settings"] },
];

/** La barre basse : cinq portes, chacune sa couleur de sticker. */
const TABS: (Dest & { tone: number })[] = [
  { ...SIDE[0], tone: 3 },
  { ...SIDE[1], tone: 2 },
  { ...SIDE[2], tone: 4 },
  { href: "/groups", label: "Salons", icon: "hash", match: ["/groups"], tone: 1 },
  { href: "/messages", label: "Messages", icon: "msg", match: ["/messages"], count: "message", tone: 5 },
];

/** Là où l'on publie : le bouton flottant s'y pose, au-dessus de la barre. */
const PUBLISH_ON = ["/feed", "/communities"];

/** Sur ordinateur, ces écrans en une colonne gardent le panneau de droite
 *  du fil : recherche, directs, tendances, personnes à suivre. */
const RAIL_ON = ["/agenda", "/groups", "/communities", "/signets", "/search", "/github", "/stickers", "/post", "/u"];

/** Le titre de l'en-tête, page par page (sur ordinateur ; le téléphone
 *  montre le logo sur l'accueil). */
const TITLES: [string, string][] = [
  ["/feed", "Accueil"],
  ["/post", "Publication"],
  ["/live", "En direct"],
  ["/decouvrir", "Explorer"],
  ["/search", "Recherche"],
  ["/agenda", "Agenda"],
  ["/notifications", "Notifications"],
  ["/messages", "Messages"],
  ["/communities", "Communautés"],
  ["/groups", "Salons"],
  ["/github", "Code"],
  ["/projects", "Projets"],
  ["/profile", "Profil"],
  ["/u", "Profil"],
  ["/signets", "Signets"],
  ["/settings", "Réglages"],
  ["/stickers", "Stickers"],
  ["/moderation", "Modération"],
  ["/aide", "Aide"],
  ["/a-propos", "À propos"],
  ["/cgu", "Conditions"],
  ["/confidentialite", "Confidentialité"],
  ["/setup", "Diagnostic"],
  ["/connect", "DevNet Connect"],
  ["/preview-code", "Bac à sable"],
  ["/ide", "Éditeur"],
  ["/admin", "Administration"],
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

export function Logo({ href = "/feed" }: { href?: string }) {
  return (
    <Link href={href} className="logo" aria-label="DevNet, accueil">
      <BrandMark size={34} />
      <span>devnet</span>
    </Link>
  );
}

export function FlammeShell({
  title,
  wide = false,
  immersive = false,
  profile,
  unread,
  rail,
  action,
  onCompose,
  children,
}: {
  /** Nom de l'écran quand la route ne suffit pas (projet, dépôt, réglage). */
  title?: string;
  wide?: boolean;
  immersive?: boolean;
  profile: User | null;
  unread: { total: number; message: number };
  rail?: React.ReactNode;
  action?: React.ReactNode;
  onCompose: () => void;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mode, setMode] = useMode();
  const [menuOpen, setMenuOpen] = useState(false);
  const dark = mode === "sombre";
  const counts = { message: unread.message, notification: unread.total };
  const home = pathname === "/feed";
  /* « Tes communautés » — la liste du rail gauche de la maquette. Elle
     n'est là que si l'utilisateur en a rejoint : aucune ligne inventée,
     aucun compteur vide. */
  const [communities, setCommunities] = useState<Community[] | null>(null);
  useEffect(() => {
    let alive = true;
    if (!profile?.id) {
      setCommunities(null);
      return;
    }
    void (async () => {
      const [all, mine] = await Promise.all([
        fetchCommunities(),
        fetchMyCommunityIds(profile.id),
      ]);
      if (!alive) return;
      const joined = all.filter((c) => mine.has(c.id)).slice(0, 5);
      setCommunities(joined.length > 0 ? joined : []);
    })();
    return () => {
      alive = false;
    };
  }, [profile?.id]);
  /* Les deux écrans qui portent leur propre colonne (liste + volet) comme
     dans la maquette : ni en-tête de page ni marge `.wrap`. */
  const bare =
    immersive ||
    pathname.startsWith("/messages") ||
    (pathname.startsWith("/groups/") && pathname !== "/groups");
  /* Monté sur grand écran seulement : ses lectures ne servent à rien sur un
     téléphone, où le panneau est caché. */
  const roomy = useMediaQuery("(min-width: 1180px)");
  const side =
    rail ??
    (roomy && !wide && profile && RAIL_ON.some((root) => pathname === root || pathname.startsWith(`${root}/`)) ? (
      <FlammeRail me={profile.id} />
    ) : null);
  const router = useRouter();
  const deep = pathname.split("/").filter(Boolean).length > 1;
  const heading = deep && title ? title.replace(/^~\//, "@") : titleOf(pathname);
  /* Un onglet de la barre basse n'a pas de retour : on y est déjà. */
  const backTo = TABS.some((d) => d.href === pathname) ? null : getBackFallback(pathname);
  const goBack = () => (window.history.length > 1 ? router.back() : router.push(backTo ?? "/feed"));
  const editor = pathname.startsWith("/ide");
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
        <div className={`body${side && !bare ? "" : " dn-norail"}${editor ? " dn-editor" : ""}`}>
          <aside className="side" aria-label="Navigation">
            <Logo />
            <div className="dn-side-in">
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
            {communities && communities.length > 0 ? (
              <>
                <div className="sl">Tes communautés</div>
                {communities.map((c) => (
                  <Link key={c.id} href={`/communities/${c.slug}`} className="cmu">
                    <Avatar handle={c.slug} name={c.name} px={30} className="sq" />
                    <span>{c.name}</span>
                  </Link>
                ))}
              </>
            ) : null}
            </div>
            {profile ? (
              <div className="me">
                <Link href="/profile" aria-label="Ton profil" className="dn-me-link">
                  <Avatar
                    handle={profile.pseudo}
                    name={profile.prenom}
                    src={profile.avatar_url}
                    color={profile.avatar_color}
                    px={38}
                  />
                </Link>
                <div className="dn-me-who">
                  <b>{profile.prenom || profile.pseudo}</b>
                  <div className="meta">@{profile.pseudo}</div>
                </div>
                <button
                  type="button"
                  className="ib dn-theme-toggle"
                  aria-label={dark ? "Revenir au thème clair" : "Passer au thème sombre"}
                  aria-pressed={dark}
                  onClick={() => setMode(dark ? "clair" : "sombre")}
                >
                  <FxIcon name={dark ? "sun" : "moon"} size={20} />
                </button>
              </div>
            ) : null}
          </aside>

          <main className="main" id="main-content">
            <section className={`screen active${bare ? " dn-bare" : ""}`}>
              {bare ? (
                <>
                  {immersive && deep && !pathname.startsWith("/groups/") ? (
                    <header className="hdr">
                      <button type="button" className="ib" aria-label="Retour" onClick={goBack}>
                        <FxIcon name="back" size={24} />
                      </button>
                      <h1 className="disp dn-hdr-title">{heading}</h1>
                      {action ? <div className="dn-hdr-action">{action}</div> : null}
                    </header>
                  ) : (
                    <h1 className="sr-only">{heading}</h1>
                  )}
                  <div className="dn-bare-body">{children}</div>
                </>
              ) : (
                <div className={`wrap${wide ? " dn-wide" : ""}`}>
                  <header className={`hdr${home ? " home" : ""}`}>
                    {home ? (
                      <span className="m-only dn-hdr-logo">
                        <Logo />
                      </span>
                    ) : null}
                    {backTo && !home ? (
                      <button type="button" className={`ib dn-back${deep ? "" : " m-only"}`} aria-label="Retour" onClick={goBack}>
                        <FxIcon name="back" size={24} />
                      </button>
                    ) : null}
                    <h1 className={`disp dn-hdr-title${home ? " d-only" : ""}`}>{heading}</h1>
                    {action ? <div className="dn-hdr-action">{action}</div> : null}
                    {home ? (
                      <Link href="/notifications" className="ib m-only" aria-label="Notifications">
                        <FxIcon name="bell" size={24} />
                        <Badge n={counts.notification} />
                      </Link>
                    ) : null}
                    <button
                      type="button"
                      className="ib m-only"
                      aria-label="Menu : profil, réglages et autres sections"
                      aria-haspopup="dialog"
                      aria-expanded={menuOpen}
                      onClick={() => setMenuOpen(true)}
                    >
                      {me}
                    </button>
                  </header>
                  {children}
                </div>
              )}
            </section>
          </main>

          {side && !bare ? (
            <aside className="rail" aria-label="À côté">
              {side}
            </aside>
          ) : null}
          {PUBLISH_ON.includes(pathname) ? (
            <button
              type="button"
              className="fab m-only"
              aria-label="Publier"
              onClick={() => {
                haptic("medium");
                onCompose();
              }}
            >
              <FxIcon name="edit" size={26} />
            </button>
          ) : null}
        </div>

        <MenuSheet
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          profile={profile}
          notifications={counts.notification}
        />
        <StripScroller />
        {editor ? null : <Dock pathname={pathname} messages={counts.message} />}
      </div>
    </div>
  );
}

/**
 * La barre basse : noire, pleine largeur, soudée au bas de l'écran — le
 * contenu est une feuille aux coins ronds posée dessus. L'onglet ouvert
 * se colle comme un sticker, de travers, dans sa couleur.
 */
function Dock({ pathname, messages }: { pathname: string; messages: number }) {
  return (
    <nav className="dock" aria-label="Navigation mobile">
      {TABS.map((dest) => (
        <Link
          key={dest.href}
          href={dest.href}
          className="dock__t"
          aria-current={isOn(dest, pathname) ? "page" : undefined}
          aria-label={
            dest.count === "message" && messages > 0
              ? `${dest.label}, ${messages} non lu${messages > 1 ? "s" : ""}`
              : undefined
          }
          style={{ "--bgc": `var(--av-${dest.tone})`, "--fgc": `var(--av-${dest.tone}-fg)` } as React.CSSProperties}
          onPointerDown={() => haptic("light")}
        >
          <span className="dock__ic">
            <FxIcon name={dest.icon} size={24} />
            {dest.count === "message" ? <Badge n={messages} /> : null}
          </span>
          {dest.label}
        </Link>
      ))}
    </nav>
  );
}
