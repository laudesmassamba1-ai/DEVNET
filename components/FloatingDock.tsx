"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "./Icon";
import { PendingStatus, usePendingVisible } from "./Pending";
import { useStatus } from "./StatusBar";

/**
 * Dock flottant — la navigation de bureau.
 *
 * **Une seule idée : la navigation n'occupe jamais de colonne.** La barre
 * latérale prenait 236 px en permanence ; le dock, centré en bas, ne prend
 * de la place que lorsqu'on l'appelle — l'éditeur de code récupère 100 %
 * de la largeur.
 *
 * **Apparition intentionnelle.** Par défaut le dock est hors écran ; seul
 * un trait fin, centré, signale qu'il existe. Il remonte quand le curseur
 * descend dans les 35 derniers pixels de la fenêtre — avec 120 ms de
 * confirmation, un passage en rasant n'ouvre rien — et se rétracte dès
 * que le curseur remonte à plus de 130 px du bas, sauf s'il survole le
 * dock ou l'une de ses bulles (une bulle haute peut dépasser les 130 px :
 * la règle porte sur le survol du dock, pas sur la hauteur du curseur).
 *
 * **Icônes : Tabler, un seul trait pour tout le produit.**
 */

interface DockItem {
  href: string;
  label: string;
  icon: IconName;
  /** Une porte vers une vue imbriquée : jamais marquée active elle-même. */
  passive?: boolean;
}

interface DockTab {
  label: string;
  icon: IconName;
  /** Chaque préfixe de route qui active l'onglet. */
  match: string[];
  items: DockItem[];
}

const TABS: DockTab[] = [
  {
    label: "Fil",
    icon: "home",
    match: ["/feed", "/decouvrir", "/signets"],
    items: [
      { href: "/feed", label: "Fil principal", icon: "home" },
      { href: "/decouvrir", label: "Découvrir", icon: "compass" },
      { href: "/signets", label: "Signets", icon: "bookmark" },
    ],
  },
  {
    label: "Projets",
    icon: "folder",
    match: ["/projects", "/github"],
    items: [
      { href: "/projects", label: "Mes projets", icon: "folder" },
      { href: "/github", label: "Dépôts GitHub", icon: "fork" },
      // Tâches et candidatures sont des vues d'un dépôt (`/projects/[id]`,
      // onglets « Tâches » et « Candidatures ») : la liste des dépôts est
      // leur seule porte — le lien y mène, sans se prétendre page.
      { href: "/projects", label: "Tâches", icon: "wrench", passive: true },
      { href: "/projects", label: "Candidatures", icon: "file-text", passive: true },
    ],
  },
  {
    label: "Communauté",
    icon: "users",
    match: ["/communities", "/groups", "/moderation"],
    items: [
      { href: "/communities", label: "Communautés", icon: "users" },
      { href: "/groups", label: "Groupes", icon: "groups" },
      { href: "/moderation", label: "Modération", icon: "flag" },
    ],
  },
  {
    label: "Messages",
    icon: "messages",
    match: ["/messages", "/notifications"],
    items: [
      { href: "/messages", label: "Messages privés", icon: "messages" },
      { href: "/notifications", label: "Notifications", icon: "notifications" },
    ],
  },
  {
    label: "Profil",
    icon: "profile",
    match: [
      "/profile", "/settings", "/setup", "/aide", "/a-propos",
      "/confidentialite", "/cgu", "/admin", "/search",
    ],
    items: [
      { href: "/profile", label: "Mon profil", icon: "profile" },
      // L'activité est l'onglet « Progrès » du profil : le journal des 14
      // derniers jours, les défis et les badges y vivent déjà.
      { href: "/profile?tab=progress", label: "Activité", icon: "activity" },
      { href: "/settings", label: "Paramètres", icon: "settings" },
      { href: "/setup", label: "Diagnostic", icon: "wrench" },
      { href: "/aide", label: "Aide", icon: "help" },
    ],
  },
];

/** Liens conservés de l'ancien panneau, hors structure en 5 onglets. */
const ANNEXE_LINKS: DockItem[] = [
  { href: "/search", label: "Recherche", icon: "search" },
  { href: "/a-propos", label: "À propos", icon: "info" },
  { href: "/confidentialite", label: "Confidentialité", icon: "lock" },
  { href: "/cgu", label: "Conditions d'utilisation", icon: "file-text" },
];

const ADMIN_LINK: DockItem = {
  href: "/admin",
  label: "Administration",
  icon: "shield",
};

/* Géométrie du geste, en une seule place. */
const ZONE_SHOW_PX = 35; // le curseur entre dans les 35 derniers px
const ZONE_HIDE_PX = 130; // il remonte au-delà de 130 px
const SHOW_DELAY_MS = 120; // confirmation du geste
const LEAVE_GRACE_MS = 140;

export function FloatingDock({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const { demo, clock } = useStatus();
  const pending = usePendingVisible();

  const rootRef = useRef<HTMLElement | null>(null);
  const showTimer = useRef<number | null>(null);
  const leaveTimer = useRef<number | null>(null);

  const [revealed, setRevealed] = useState(false);
  const [openTab, setOpenTab] = useState<number | null>(null);
  /* L'état « coulé » ne s'allume qu'après un vrai passage : au premier
     rendu le dock est hors champ sans animation — il n'a jamais été là,
     rien ne part. C'est le passage révélé → caché qui déclenche la
     mécanique de la Dynamic Island, jamais le chargement. */
  const [sink, setSink] = useState(false);
  const revealedRef = useRef(false);

  /* La requête courante (`/profile?tab=progress`) n'est pas dans le
     pathname : on la lit côté client, après navigation. */
  const [search, setSearch] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSearch(window.location.search);
  }, [pathname]);

  const barePath = pathname.split("?")[0];
  const full = `${barePath}${search}`;

  /* L'onglet actif : celui dont un itinéraire correspond à la page
     courante. La requête compte pour les liens qui la portent. */
  const activeTab = TABS.findIndex((tab) =>
    tab.match.some((m) => barePath === m || barePath.startsWith(`${m}/`)));

  const clearShowTimer = () => {
    if (showTimer.current !== null) {
      window.clearTimeout(showTimer.current);
      showTimer.current = null;
    }
  };

  const reveal = useCallback(() => {
    revealedRef.current = true;
    setSink(false);
    setRevealed(true);
  }, []);

  const hide = useCallback(() => {
    clearShowTimer();
    if (revealedRef.current) {
      revealedRef.current = false;
      setSink(true);
    }
    setRevealed(false);
    setOpenTab(null);
  }, []);

  /* Le geste : un seul écouteur de mouvement, lissé à rAF. */
  useEffect(() => {
    let frame = 0;
    let lastX = 0;
    let lastY = 0;

    function evaluate(): void {
      frame = 0;
      const fromBottom = window.innerHeight - lastY;
      const overDock = rootRef.current?.contains(
        document.elementFromPoint(lastX, lastY),
      ) ?? false;

      if (fromBottom <= ZONE_SHOW_PX) {
        if (showTimer.current === null) {
          showTimer.current = window.setTimeout(() => {
            showTimer.current = null;
            reveal();
          }, SHOW_DELAY_MS);
        }
        return;
      }

      // Sorti de la zone : la confirmation en cours est annulée.
      clearShowTimer();

      if (overDock) return; // survol du dock ou d'une bulle : on reste
      if (fromBottom > ZONE_HIDE_PX) hide();
    }

    function onMove(e: MouseEvent): void {
      lastX = e.clientX;
      lastY = e.clientY;
      if (frame) return;
      frame = window.requestAnimationFrame(evaluate);
    }

    window.addEventListener("mousemove", onMove);
    return () => {
      window.removeEventListener("mousemove", onMove);
      if (frame) window.cancelAnimationFrame(frame);
      clearShowTimer();
    };
  }, [hide, reveal]);

  /* Navigation au clavier : le focus dans le dock l'affiche, la sortie le
     retire — le même geste que la souris, sans souris. Échap ferme la
     bulle ouverte. */
  useEffect(() => {
    function onFocusIn(e: FocusEvent): void {
      if (rootRef.current?.contains(e.target as Node)) reveal();
    }
    function onFocusOut(e: FocusEvent): void {
      if (!rootRef.current?.contains(e.relatedTarget as Node)) hide();
    }
    function onKey(e: KeyboardEvent): void {
      if (e.key === "Escape") setOpenTab(null);
    }
    window.addEventListener("focusin", onFocusIn);
    window.addEventListener("focusout", onFocusOut);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("focusin", onFocusIn);
      window.removeEventListener("focusout", onFocusOut);
      window.removeEventListener("keydown", onKey);
    };
  }, [hide, reveal]);

  /* Changer de page ferme la bulle : la destination est lue, le menu n'a
     plus de raison d'être ouvert. Le dock, lui, reste révélé tant que le
     curseur est en bas — c'est l'état révélé qui compte, pas la bulle. */
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpenTab(null);
  }, [pathname]);

  function scheduleClose() {
    if (leaveTimer.current !== null) window.clearTimeout(leaveTimer.current);
    leaveTimer.current = window.setTimeout(() => {
      leaveTimer.current = null;
      setOpenTab(null);
    }, LEAVE_GRACE_MS);
  }

  function cancelClose() {
    if (leaveTimer.current !== null) {
      window.clearTimeout(leaveTimer.current);
      leaveTimer.current = null;
    }
  }

  function revealAndFocus() {
    reveal();
    window.setTimeout(() => {
      rootRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    }, 0);
  }

  const profileTab = TABS[TABS.length - 1];

  function activateTab(index: number) {
    setOpenTab((current) => (current === index ? null : index));
  }

  /* Le dock vit dans un portail : l'application anime ses surfaces
     (`mo-rise`, transitions de page) et tout ancêtre transformé devient le
     repère du `position: fixed` — le dock serait alors ancré à une page qui
     défile, pas à la fenêtre. Monté sur `body`, il échappe à toutes les
     transformations et se pose vraiment en bas de l'écran. */
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 hidden
      justify-center min-[880px]:flex">
      {/* Le trait indicateur : discret, toujours là quand le dock est
          parti. Un clic l'affiche aussi — le geste souris n'est pas le
          seul chemin. */}
      <button
        type="button"
        aria-label="Afficher la navigation"
        aria-hidden={revealed}
        tabIndex={revealed ? -1 : 0}
        onClick={revealAndFocus}
        className={`pointer-events-auto absolute bottom-0 left-1/2 h-[3px] w-20
          -translate-x-1/2 rounded-full bg-line-2/70
          transition-[opacity,background-color] duration-300 hover:bg-signal
          ${revealed ? "pointer-events-none opacity-0" : "opacity-100"}`}
      />

      <nav
        ref={rootRef}
        aria-label="Navigation principale"
        onMouseEnter={cancelClose}
        onMouseLeave={scheduleClose}
        data-tour="nav-main"
        /* Apparitions maîtrisées : un fondu-montée d'une seule courbe,
           rien qui rebondisse. La surface est celle de l'application —
           dalle translucide sur le fond, liseré edge — pas un gris
           importé. Au premier rendu, aucun mouvement : le dock est
           simplement hors champ. */
        className={`pointer-events-auto mb-3 flex items-center gap-1
          rounded-2xl border border-edge bg-surface px-2 py-2
          shadow-(--shadow-drop)
          ${revealed
            ? "floating-dock-in"
            : sink
              ? "pointer-events-none floating-dock-out"
              : "pointer-events-none floating-dock-hidden"}`}
      >
        {/* La ligne d'état que portait la barre latérale : mode
            (démonstration ou en ligne), activité réseau, horloge. Même
            source de vérité que sur mobile — le provider est partagé. */}
        <div className="mx-1 flex min-w-0 items-center gap-2
          border-r border-line-2/70 pr-2.5">
          {demo ? (
            <span className="flex items-center gap-1.5 text-micro text-chalk-4">
              <span aria-hidden className="block size-[5px] rounded-full bg-signal" />
              démo
            </span>
          ) : pending ? (
            <PendingStatus />
          ) : (
            <span className="flex items-center gap-1.5 text-micro text-chalk-4">
              <span aria-hidden className="mode-live block size-[5px] bg-phosphor" />
              en ligne
            </span>
          )}
          <span className="tnum text-micro text-chalk-4">{clock}</span>
        </div>

        {TABS.map((tab, index) => {
          const active = activeTab === index;
          const open = openTab === index;
          return (
            <div key={tab.label} className="relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={tab.label}
                title={tab.label}
                onClick={() => activateTab(index)}
                onMouseEnter={() => setOpenTab(index)}
                className={`mo-press relative flex size-11 items-center
                  justify-center rounded-xl border
                  transition-[background-color,color,border-color]
                  duration-200 ease-(--ease-spring)
                  ${active
                    ? "border-signal/40 bg-surface-3 text-signal"
                    : open
                      ? "border-line-2 bg-surface-2 text-signal"
                      : "border-transparent text-chalk-3 hover:border-line-2/70 hover:bg-surface-2 hover:text-chalk"}`}
              >
                <Icon name={tab.icon} size={20} strokeWidth={active ? 2 : 1.7}
                  className="transition-colors duration-200" />
                {active && (
                  <span aria-hidden className="absolute bottom-1 left-1/2
                    size-1 -translate-x-1/2 rounded-full bg-signal" />
                )}
              </button>

              {/* La bulle flottante : elle s'ouvre vers le haut, au survol
                  comme au clic, et reste tant que le curseur la couvre. */}
              {open && (
                <div
                  role="menu"
                  aria-label={tab.label}
                  onMouseEnter={cancelClose}
                  onMouseLeave={scheduleClose}
                  className="floating-dock-bubble absolute bottom-[calc(100%+10px)]
                    left-1/2 z-50 w-max min-w-52 rounded-2xl border
                    border-edge p-1.5 bg-surface
                    shadow-(--shadow-drop)"
                >
                  <p className="label-micro px-2.5 pb-1.5 pt-1 text-chalk-4">
                    {tab.label}
                  </p>
                  {tab.items.map((item) => {
                    const [base, query] = item.href.split("?");
                    /* L'état actif d'un lien : la page correspond, et la
                       requête aussi quand le lien en porte une. Les liens
                       « passifs » (portes vers une vue imbriquée) ne se
                       marquent jamais actifs : ce n'est pas leur page. */
                    const itemActive = !item.passive && (
                      query
                        ? full === item.href ||
                          (barePath.startsWith(base) &&
                            new URLSearchParams(search).get("tab") ===
                              new URLSearchParams(query).get("tab"))
                        : barePath === base || barePath.startsWith(`${base}/`)
                    );
                    return (
                      <Link
                        key={`${item.href}-${item.label}`}
                        role="menuitem"
                        href={item.href}
                        prefetch={false}
                        onClick={() => setOpenTab(null)}
                        aria-current={itemActive ? "page" : undefined}
                        className={`flex items-center gap-2.5 rounded-xl px-2.5
                          py-2 text-[13px] transition-colors duration-150
                          ${itemActive
                            ? "bg-surface-3 text-signal"
                            : "text-chalk-2 hover:bg-surface-2 hover:text-chalk"}`}
                      >
                        <Icon name={item.icon} size={16} strokeWidth={1.7} className="shrink-0" />
                        {item.label}
                      </Link>
                    );
                  })}

                  {/* Les routes de l'ancien panneau qui n'entrent dans aucun
                      des cinq onglets restent joignables ici — aucune route
                      existante n'est perdue. */}
                  {tab === profileTab && (
                    <>
                      <div className="mx-2 my-1.5 border-t border-line-2/70" />
                      {isAdmin && (
                        <Link
                          role="menuitem"
                          href={ADMIN_LINK.href}
                          prefetch={false}
                          onClick={() => setOpenTab(null)}
                          aria-current={barePath.startsWith(ADMIN_LINK.href)
                            ? "page" : undefined}
                          className={`flex items-center gap-2.5 rounded-xl
                            px-2.5 py-2 text-[13px] transition-colors duration-150
                            ${barePath.startsWith(ADMIN_LINK.href)
                              ? "bg-surface-3 text-signal"
                              : "text-chalk-2 hover:bg-surface-2 hover:text-chalk"}`}
                        >
                          <Icon name={ADMIN_LINK.icon} size={16} strokeWidth={1.7} className="shrink-0" />
                          {ADMIN_LINK.label}
                        </Link>
                      )}
                      {ANNEXE_LINKS.map((item) => {
                        const annexActive = barePath.startsWith(item.href);
                        return (
                          <Link
                            key={item.href}
                            role="menuitem"
                            href={item.href}
                            prefetch={false}
                            onClick={() => setOpenTab(null)}
                            aria-current={annexActive ? "page" : undefined}
                            className={`flex items-center gap-2.5 rounded-xl
                              px-2.5 py-2 text-[13px] transition-colors duration-150
                              ${annexActive
                                ? "bg-surface-3 text-signal"
                                : "text-chalk-3 hover:bg-surface-2 hover:text-chalk"}`}
                          >
                            <Icon name={item.icon} size={16} strokeWidth={1.7} className="shrink-0" />
                            {item.label}
                          </Link>
                        );
                      })}
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </div>,
    document.body,
  );
}