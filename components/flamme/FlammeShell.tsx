"use client";

import Link from "next/link";
import { Logo as BrandMark } from "@/components/Logo";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FlammeRail } from "@/components/flamme/FlammeRail";
import { PullLine } from "@/components/flamme/PullLine";
import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";
import { MenuSheet } from "@/components/flamme/MenuSheet";
import { StripScroller } from "@/components/flamme/StripScroller";
import { getBackFallback } from "@/lib/navigation";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useMode } from "@/hooks/useMode";
import { haptic } from "@/lib/haptics";
import { COMMUNITIES_EVENT, fetchCommunities, fetchMyCommunityIds } from "@/lib/communities";
import type { Community, User } from "@/lib/types";
import { SlideMark } from "@/components/flamme/SlideMark";
import { Sillage } from "@/components/flamme/Sillage";
import { setOutlet, useGoing, type ShellSlot } from "@/lib/ui/shell-slots";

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
 * Elle est montée une fois (`ShellHost`) et ne se démonte pas d'une page à
 * l'autre : les pages posent leur contenu dans ses emplacements.
 *
 * Elle ne porte aucune logique propre : `DaShell` garde les compteurs, la
 * palette de commandes, le composeur et les raccourcis.
 */

/** `tone` : la couleur de la section, partagée par la colonne et la barre basse. */
type Dest = { href: string; label: string; icon: FxIconName; match: string[]; tone: number; count?: "message" | "notification" };

const SIDE: Dest[] = [
  { href: "/feed", label: "Accueil", icon: "house", match: ["/feed", "/post", "/live"], tone: 3 },
  { href: "/decouvrir", label: "Explorer", icon: "search", match: ["/decouvrir", "/search", "/autour", "/classement", "/mentorat", "/listes"], tone: 2 },
  { href: "/annonces", label: "Annonces", icon: "mega", match: ["/annonces", "/offres", "/hackathons"], tone: 1 },
  { href: "/agenda", label: "Agenda", icon: "cal", match: ["/agenda"], tone: 4 },
  { href: "/notifications", label: "Notifications", icon: "bell", match: ["/notifications"], tone: 6, count: "notification" },
  { href: "/messages", label: "Messages", icon: "msg", match: ["/messages"], tone: 5, count: "message" },
  { href: "/groups", label: "Salons", icon: "hash", match: ["/groups"], tone: 1 },
  { href: "/communities", label: "Communautés", icon: "users", match: ["/communities"], tone: 2 },
  { href: "/shift180", label: "Shift180", icon: "course", match: ["/shift180"], tone: 3 },
  { href: "/projects", label: "Projets", icon: "fork", match: ["/projects"], tone: 6 },
  { href: "/github", label: "Code", icon: "code", match: ["/github", "/ide", "/preview-code"], tone: 1 },
  { href: "/signets", label: "Signets", icon: "bookmark", match: ["/signets"], tone: 4 },
  { href: "/profile", label: "Profil", icon: "user", match: ["/profile"], tone: 5 },
  { href: "/settings", label: "Réglages", icon: "settings", match: ["/settings"], tone: 2 },
];

/** La barre basse : cinq portes, chacune sa couleur de sticker. */
const at = (href: string) => SIDE.find((dest) => dest.href === href)!;
/* Au téléphone, les annonces se rangent sous Explorer : la barre garde une
   porte allumée. */
const TABS: Dest[] = [
  at("/feed"),
  { ...at("/decouvrir"), match: [...at("/decouvrir").match, ...at("/annonces").match] },
  at("/agenda"),
  at("/groups"),
  at("/messages"),
];

/** Là où l'on publie : le bouton flottant s'y pose, au-dessus de la barre. */
const PUBLISH_ON = ["/feed", "/communities"];

/** Sur ordinateur, ces écrans en une colonne gardent le panneau de droite
 *  du fil : recherche, directs, tendances, personnes à suivre. */
const RAIL_ON = ["/annonces", "/autour", "/classement", "/offres", "/hackathons", "/mentorat", "/listes", "/agenda", "/groups", "/communities", "/signets", "/search", "/github", "/stickers", "/post", "/u", "/shift180"];

/** Les pages qui apportent leur propre panneau, et celles qui s'étalent :
 *  la coque leur garde la place avant qu'elles arrivent, sans quoi tout se
 *  décalait à leur arrivée. */
const BRINGS_RAIL = ["/feed", "/decouvrir", "/search", "/notifications", "/profile", "/signets"];
const SPREADS = ["/projects", "/admin"];

/** Le titre de l'en-tête, page par page (sur ordinateur ; le téléphone
 *  montre le logo sur l'accueil). */
const TITLES: [string, string][] = [
  ["/feed", "Accueil"],
  ["/post", "Publication"],
  ["/live", "En direct"],
  ["/decouvrir", "Explorer"],
  ["/search", "Recherche"],
  ["/autour", "Autour de toi"],
  ["/classement", "Classement"],
  ["/annonces", "Annonces"],
  ["/offres", "Offres"],
  ["/hackathons", "Hackathons"],
  ["/mentorat", "Mentorat"],
  ["/listes", "Listes"],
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
  ["/shift180", "Shift180"],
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

function toneOf(dest: Dest) {
  return { "--bgc": `var(--av-${dest.tone})`, "--fgc": `var(--av-${dest.tone}-fg)` } as React.CSSProperties;
}

function titleOf(pathname: string) {
  return TITLES.find(([m]) => pathname === m || pathname.startsWith(`${m}/`))?.[1] ?? "DevNet";
}

/** Dernier compte affiché par pastille : elle ne réagit que si son nombre a
 *  changé, même après la visite d'une page hors de la coque. */
const shown = new Map<string, number>();

function Badge({ n, of }: { n: number; of: string }) {
  const [before] = useState(() => shown.get(of));
  useEffect(() => {
    shown.set(of, n);
  }, [of, n]);
  if (n <= 0) return null;
  return <span key={n} className={`badge${n === before ? "" : " badge--pop"}`}>{n > 99 ? "99+" : n}</span>;
}

/** Les communautés déjà lues : sans elles, la colonne se vidait puis se
 *  remplissait à chaque changement de page. */
let joinedCache: { me: string; list: Community[] } | null = null;

export function Logo({ href = "/feed", step }: { href?: string; step?: number }) {
  return (
    <Link href={href} className="logo" aria-label="DevNet, accueil">
      <BrandMark key={step} size={34} className={step ? "da-logo--step" : ""} />
      <span className="dn-word">devnet</span>
    </Link>
  );
}

export function FlammeShell({
  slot,
  profile,
  unread,
  onCompose,
}: {
  /** Ce que la page montée déclare ; `null` le temps qu'elle arrive. */
  slot: ShellSlot | null;
  profile: User | null;
  unread: { total: number; message: number };
  onCompose: () => void;
}) {
  const pathname = usePathname();
  /** La section touchée compte tout de suite, sa page suit. */
  const aimed = useGoing() ?? pathname;
  const { title, wide, immersive, hasRail } = slot ?? {
    title: undefined,
    wide: SPREADS.includes(pathname),
    immersive: false,
    hasRail: BRINGS_RAIL.includes(pathname),
  };
  const [mode, setMode] = useMode();
  const [menuOpen, setMenuOpen] = useState(false);
  const dark = mode === "sombre";
  const counts = { message: unread.message, notification: unread.total };
  const home = pathname === "/feed";
  const here = SIDE.find((dest) => isOn(dest, aimed));
  const section = SIDE.findIndex((dest) => isOn(dest, pathname));
  /** Combien de fois on a changé de section : la marque avance d'un cran. */
  const [steps, setSteps] = useState(0);
  const [stood, setStood] = useState(here);
  if (here !== stood) {
    setStood(here);
    if (stood && here) setSteps((n) => n + 1);
  }
  /* « Tes communautés » — la liste du rail gauche de la maquette. Elle
     n'est là que si l'utilisateur en a rejoint : aucune ligne inventée,
     aucun compteur vide. */
  const [communities, setCommunities] = useState<Community[] | null>(() =>
    joinedCache && joinedCache.me === profile?.id ? joinedCache.list : null,
  );
  useEffect(() => {
    let alive = true;
    if (!profile?.id) {
      setCommunities(null);
      return;
    }
    const read = async () => {
      const [all, mine] = await Promise.all([
        fetchCommunities(),
        fetchMyCommunityIds(profile.id),
      ]);
      if (!alive) return;
      const joined = all.filter((c) => mine.has(c.id)).slice(0, 5);
      joinedCache = { me: profile.id, list: joined };
      setCommunities(joined);
    };
    const again = () => void read();
    again();
    window.addEventListener(COMMUNITIES_EVENT, again);
    return () => {
      alive = false;
      window.removeEventListener(COMMUNITIES_EVENT, again);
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
  const ownRail =
    !hasRail && roomy && !wide && profile && RAIL_ON.some((root) => pathname === root || pathname.startsWith(`${root}/`))
      ? <FlammeRail me={profile.id} />
      : null;
  const railOn = !bare && (hasRail || ownRail !== null);
  const mainRef = useCallback((node: HTMLElement | null) => setOutlet("main", node), []);
  const actionRef = useCallback((node: HTMLElement | null) => setOutlet("action", node), []);
  const railRef = useCallback((node: HTMLElement | null) => setOutlet("rail", node), []);
  const screen = useScrollMemory(pathname);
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
        <div className={`body${railOn ? "" : " dn-norail"}${editor ? " dn-editor" : ""}`}>
          <aside className="side" aria-label="Navigation">
            <Logo step={steps} />
            <div className="dn-side-in">
            <SlideMark id="side" on={here?.href} />
            {SIDE.map((dest) => (
              <Link
                key={dest.href}
                href={dest.href}
                className="nav"
                aria-current={dest === here ? "page" : undefined}
                style={toneOf(dest)}
              >
                <FxIcon name={dest.icon} size={24} />
                {dest.label}
                {dest.count ? <Badge n={counts[dest.count]} of={`side-${dest.count}`} /> : null}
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
            {bare ? null : <PullLine screen={screen} />}
            <section ref={screen} className={`screen active${bare ? " dn-bare" : ""}`}>
              {bare && immersive && deep && !pathname.startsWith("/groups/") ? (
                <header className="hdr">
                  <button type="button" className="ib" aria-label="Retour" onClick={goBack}>
                    <FxIcon name="back" size={24} />
                  </button>
                  <h1 className="disp dn-hdr-title">{heading}</h1>
                </header>
              ) : bare ? (
                <h1 className="sr-only">{heading}</h1>
              ) : null}
              {/* Le contenu de la page arrive ici par un portail, après
                  l'en-tête : celui-ci reste donc toujours dans l'arbre. */}
              <div key="out" ref={mainRef} className={bare ? "dn-bare-body" : `wrap${wide ? " dn-wide" : ""}`}>
                <header className={`hdr${home ? " home" : ""}`} hidden={bare}>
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
                  {bare ? null : <h1 className={`disp dn-hdr-title${home ? " d-only" : ""}`}>{heading}</h1>}
                  <div className="dn-hdr-action" ref={actionRef} />
                  {home ? (
                    <Link href="/notifications" className="ib m-only" aria-label="Notifications">
                      <FxIcon name="bell" size={24} />
                      <Badge n={counts.notification} of="hdr" />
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
              </div>
            </section>
            <Sillage section={section} tone={section < 0 ? 3 : SIDE[section].tone} />
          </main>

          <aside className="rail" aria-label="À côté" hidden={!railOn}>
            {ownRail}
            <div className="dn-rail-slot" ref={railRef} />
          </aside>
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
        {editor ? null : <Dock pathname={aimed} messages={counts.message} />}
      </div>
    </div>
  );
}

/**
 * L'écran défilant ne se démonte plus : on retient sa hauteur page par page.
 * Aller ailleurs part du haut, revenir en arrière retrouve sa place.
 */
const depths = new Map<string, number>();

function useScrollMemory(pathname: string) {
  const ref = useRef<HTMLElement>(null);
  const back = useRef(false);
  useEffect(() => {
    const onPop = () => {
      back.current = true;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const target = back.current ? (depths.get(pathname) ?? 0) : 0;
    back.current = false;
    el.scrollTop = target;
    let watch: ResizeObserver | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (target > 0 && el.scrollTop < target - 2) {
      // Le contenu revient par morceaux : on suit sa hauteur un court instant.
      const inner = el.lastElementChild;
      watch = new ResizeObserver(() => {
        el.scrollTop = target;
        if (el.scrollTop >= target - 2) watch?.disconnect();
      });
      if (inner) watch.observe(inner);
      timer = setTimeout(() => watch?.disconnect(), 1500);
    }
    const onScroll = () => depths.set(pathname, el.scrollTop);
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      watch?.disconnect();
      clearTimeout(timer);
      el.removeEventListener("scroll", onScroll);
    };
  }, [pathname]);
  return ref;
}

/**
 * La barre basse : noire, pleine largeur, soudée au bas de l'écran — le
 * contenu est une feuille aux coins ronds posée dessus. L'onglet ouvert
 * prend la couleur de sa section.
 */
function Dock({ pathname, messages }: { pathname: string; messages: number }) {
  return (
    <nav className="dock" aria-label="Navigation mobile">
      <SlideMark on={TABS.find((dest) => isOn(dest, pathname))?.href} within=".dock__ic" />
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
          style={toneOf(dest)}
          onPointerDown={() => haptic("light")}
        >
          <span className="dock__ic">
            <FxIcon name={dest.icon} size={24} />
            {dest.count === "message" ? <Badge n={messages} of="dock" /> : null}
          </span>
          {dest.label}
        </Link>
      ))}
    </nav>
  );
}
