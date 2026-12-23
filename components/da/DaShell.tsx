"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Icon, type IconName } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import { DaBrand } from "@/components/da/DaBrand";
import { DaRail } from "@/components/da/DaRail";
import { DaTabs } from "@/components/da/DaTabs";
import { DaIcon } from "@/components/da/DaIcon";
import { CommandPalette } from "@/components/da/CommandPalette";
import { FlammeShell } from "@/components/flamme/FlammeShell";
import { RAIL, destinationActive } from "@/lib/nav";
import { useTheme } from "@/hooks/useTheme";
import { haptic } from "@/lib/haptics";

/**
 * Les écrans qui ne sont pas une intention du rail gardent un nom juste
 * dans la barre du haut. Sans cette table, `/notifications`, `/search`
 * ou `/settings` affichaient « FIL », le libellé de repli — un écran qui
 * ment sur l'endroit où il se trouve.
 */
const UTILITY_SECTIONS: { prefix: string; label: string }[] = [
  { prefix: "/notifications", label: "Notifications" },
  { prefix: "/search", label: "Recherche" },
  { prefix: "/signets", label: "Signets" },
  { prefix: "/settings", label: "Paramètres" },
  { prefix: "/aide", label: "Aide" },
  { prefix: "/a-propos", label: "À propos" },
  { prefix: "/confidentialite", label: "Confidentialité" },
  { prefix: "/cgu", label: "Conditions" },
  { prefix: "/setup", label: "Diagnostic" },
  { prefix: "/moderation", label: "Modération" },
  { prefix: "/admin", label: "Administration" },
];
/**
 * Toutes les pages de l'application, pour la feuille « Plus » du thème
 * classique. Une liste, pas un menu à tiroirs : la barre basse n'a que
 * trois places, la feuille porte le reste. Aucune entrée ne pointe vers
 * une route qui n'existe pas.
 */
const MORE_SECTIONS: { href: string; label: string; icon: IconName }[] = [
  { href: "/feed", label: "Fil", icon: "feed" },
  { href: "/messages", label: "Messages", icon: "messages" },
  { href: "/profile", label: "Profil", icon: "profile" },
  { href: "/search", label: "Recherche", icon: "search" },
  { href: "/github", label: "Code", icon: "code" },
  { href: "/projects", label: "Projets", icon: "package" },
  { href: "/groups", label: "Groupes", icon: "groups" },
  { href: "/communities", label: "Communautés", icon: "globe" },
  { href: "/signets", label: "Signets", icon: "bookmark" },
  { href: "/notifications", label: "Notifications", icon: "notifications" },
  { href: "/settings", label: "Paramètres", icon: "settings" },
  { href: "/aide", label: "Aide", icon: "help" },
  { href: "/admin", label: "Administration", icon: "lock" },
];

import { useSession } from "@/hooks/useSession";
import { fetchUnreadSummary } from "@/lib/notifications";
import { OPEN_POST_COMPOSER_EVENT } from "@/lib/ui-events";

export function DaShell({
  rail,
  action,
  children,
  tabs = true,
}: {
  rail?: React.ReactNode;
  /** Faux : la page rend elle-même ses onglets de niveau 2, à la place qui
     lui revient. Le cartouche d'un journal ne se commande pas par-dessus. */
  tabs?: boolean;
  /** L'action propre à la page (nouveau projet, nouvelle conversation…).
     Elle existe donc reste visible : c'est ce qui manquait quand la DA
     était imposée sans reprendre la barre d'actions classique. */
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [theme] = useTheme();
  /* Le thème classique reprend la barre de novembre : Fil, Messages,
     Profil, et la porte « Plus » qui ouvre **toutes** les pages de
     l'app. Explorer n'y a plus sa place : la barre porte des
     destinations, pas un détour. */
  const mobileRail =
    theme === "classique"
      ? [
          { href: "/feed", label: "Fil", icon: "feed" as const },
          { href: "/messages", label: "Messages", icon: "messages" as const },
          { href: "/profile", label: "Profil", icon: "profile" as const },
        ]
      : RAIL;
  /* Le nom de section, lu dans l'arborescence : la barre du haut nomme
     l'écran où l'on est, en capitales, comme le faisceau d'un journal.
     C'est la tranche qui dit l'intention, la barre qui dit la page. */
  const intention = destinationActive(pathname);
  const utility = UTILITY_SECTIONS.find(
    (entry) => pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`),
  );
  const section = (utility?.label ?? intention?.label ?? "Fil").toUpperCase();
  const moreActive = !mobileRail.some(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  /* La palette s'ouvre au clavier, partout où la coque est là. */
  const [paletteOpen, setPaletteOpen] = useState(false);
  /* Le hamburger ne fait qu'une chose : ranger la colonne, pour rendre
     toute la largeur à la lecture. */
  const [sideOpen, setSideOpen] = useState(true);
  /* La feuille « Plus » de la barre mobile : toutes les sections de
     l'application, comme le bouton du même nom dans l'interface de
     novembre. */
  const [moreOpen, setMoreOpen] = useState(false);
  /* Le hamburger sert à une seule chose : ranger ou rouvrir le panneau
     Répertoire, pour laisser la place à la lecture sur les petits écrans. */

  const { profile } = useSession();
  /** Non-lus réels, une seule requête : la cloche de la barre du haut. */
  const [unread, setUnread] = useState<{ total: number; message: number }>({
    total: 0,
    message: 0,
  });

  /* Sur mobile, le clavier logiciel réduit le viewport sans changer la
     mise en page : le dock resterait posé au-dessus des touches. On expose
     donc l'état au document, et la feuille de style le range. */
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    let baseline = viewport?.height ?? window.innerHeight;

    const update = () => {
      const height = viewport?.height ?? window.innerHeight;
      const active = document.activeElement;
      const editing =
        active instanceof HTMLElement &&
        (active.tagName === "INPUT" ||
          active.tagName === "TEXTAREA" ||
          active.tagName === "SELECT" ||
          active.isContentEditable);
      if (!editing) baseline = Math.max(baseline, height);
      const open = editing && height < baseline - 120;
      root.setAttribute("data-keyboard-open", open ? "true" : "false");
    };

    update();
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    viewport?.addEventListener("resize", update);
    return () => {
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
      viewport?.removeEventListener("resize", update);
      root.removeAttribute("data-keyboard-open");
    };
  }, []);

  useEffect(() => {
    if (!profile?.id) return;
    let alive = true;
    const load = async () => {
      try {
        const summary = await fetchUnreadSummary(profile.id);
        if (alive) setUnread({ total: summary.total, message: summary.byKind.message });
      } catch {
        /* sans non-lus, la colonne reste silencieuse */
      }
    };
    void load();
    // Lire une notification ou une conversation ne change pas de route :
    // sans ce signal, la cloche gardait le chiffre du chargement.
    const onChanged = () => void load();
    window.addEventListener("devnet:unread-changed", onChanged);
    return () => {
      alive = false;
      window.removeEventListener("devnet:unread-changed", onChanged);
    };
  }, [profile?.id]);

  /** Le compteur du répertoire, et rien quand il n'y a rien à dire. */

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (
        event.key.toLowerCase() === "n" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        target?.tagName !== "INPUT" &&
        target?.tagName !== "TEXTAREA" &&
        target?.tagName !== "SELECT" &&
        !target?.isContentEditable
      ) {
        event.preventDefault();
        compose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* Le thème suit le réglage du système, comme le reste de l'application
     (script `devnet-theme` de app/layout.tsx) : la coque ne le force plus.
     Le forcer ici faisait mentir la garde `data-theme` de la porte a11y
     en mode clair, et donnait deux régimes de thème dans la même app. */

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function compose() {
    window.dispatchEvent(new Event(OPEN_POST_COMPOSER_EVENT));
  }

  // Le clavier virtuel réduit le viewport visuel, mais iOS peut laisser la
  // barre fixe dans sa position d'origine. Le dock disparaît seulement quand
  // un champ éditable a le focus ET que le visual viewport confirme la hausse
  // du clavier. Le zoom/pincement seul ne suffit pas à déclencher cet état.
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    let frame = 0;

    const isEditable = (element: Element | null): boolean => {
      if (!(element instanceof HTMLElement)) return false;
      if (element.isContentEditable) return true;
      if (element.matches("textarea, select")) return true;
      if (!element.matches("input")) return false;
      const type = (element as HTMLInputElement).type;
      return !["button", "submit", "reset", "checkbox", "radio", "range", "color", "file", "hidden"].includes(type);
    };

    const update = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const mobile = window.matchMedia("(max-width: 819px)").matches;
        const editing = isEditable(document.activeElement);
        const reducedHeight = viewport
          ? window.innerHeight - viewport.height > Math.max(120, window.innerHeight * 0.18)
          : window.matchMedia("(pointer: coarse)").matches && editing;

        if (mobile && editing && reducedHeight) {
          root.dataset.keyboardOpen = "true";
        } else {
          delete root.dataset.keyboardOpen;
        }
      });
    };

    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    viewport?.addEventListener("resize", update);
    update();

    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
      viewport?.removeEventListener("resize", update);
      delete root.dataset.keyboardOpen;
    };
  }, []);


  /* Thème flamme : la coque du prototype validé remplace la tranche, la
     barre haute et la barre basse. Compteurs, composeur et palette de
     commandes restent ceux d'ici. */
  if (theme === "flamme") {
    return (
      <>
        <FlammeShell
          profile={profile}
          unread={unread}
          rail={rail}
          action={action}
          onCompose={compose}
          tabsSlot={
            tabs ? (
              <Suspense fallback={null}>
                <DaTabs node={destinationActive(pathname)} />
              </Suspense>
            ) : null
          }
        >
          {children}
        </FlammeShell>
        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      </>
    );
  }

  return (
    <>
      {/* Barre du haut : recherche centrée, puis le groupe de compte —
         réglages, notifications, avatar. Le noyau d'exécution n'a pas
         disparu, il est descendu en pied de colonne : c'est un état de la
         machine, pas une commande de l'utilisateur. */}
      {/* Barre du haut, telle que la maquette la pose : à gauche la marque
          et le nom de la section courante, séparés d'un filet ; à droite la
          recherche et l'avatar. Trois choses, pas cinq. Les réglages et les
          notifications ne sont pas des commandes du fil : les notifications
          sonnent sur la tranche, les réglages s'ouvrent depuis le compte. */}
      <header className="da-topbar">
        {/* La marque et le nom restent deux pièces voisines : le signe
            se transforme, le nom ne bouge pas. Voir `components/da/DaBrand.tsx`. */}
        <DaBrand />
        <span className="da-topbar__vr" aria-hidden="true" />
        <span className="da-topbar__sn">{section}</span>

        <span className="da-topbar__sp" />

        {action && <div className="da-topbar__action">{action}</div>}

        <form action="/search" role="search" className="da-topbar__search">
          <label htmlFor="da-topbar-search" className="sr-only">Rechercher sur DevNet</label>
          <Icon name="search" size={13} strokeWidth={1.8} />
          <input
            id="da-topbar-search"
            name="q"
            type="search"
            placeholder="Rechercher…"
            className="min-w-0 flex-1 bg-transparent"
          />
        </form>

        {/* Sous 480 px, le champ ne tient plus : la recherche devient une
            porte, pas un meuble qu'on coupe. */}
        <Link href="/search" className="da-topbar__searchlink" aria-label="Rechercher">
          <Icon name="search" size={17} strokeWidth={1.8} />
        </Link>

        {/* Ranger l'inspecteur : un geste de confort, donc en bout de
            barre et sans contour — ce n'est pas une commande du fil. */}
        <button
          type="button"
          onClick={() => setSideOpen((v) => !v)}
          aria-expanded={sideOpen}
          aria-controls="da-spine"
          aria-label={sideOpen ? "Ranger l'inspecteur" : "Ouvrir l'inspecteur"}
          title={sideOpen ? "Ranger l'inspecteur" : "Ouvrir l'inspecteur"}
          className="da-topbar__menu"
        >
          <DaIcon name="menu" size={16} />
        </button>

        {/* La console est un rôle, pas une page cachée : quand le compte
            l'a, la porte est dans la barre. Sur un téléphone le libellé
            s'efface, le cadenas reste — un bouton de 34 px, pas une ligne
            de plus. */}
        {profile?.is_admin === true && (
          <Link
            href="/admin"
            className="da-topbar__admin"
            aria-label="Administration"
            title="Administration"
            data-t="Administration"
          >
            <DaIcon name="lock" size={14} strokeWidth={1.9} />
            <span>Admin</span>
          </Link>
        )}

        {/* La cloche est ici, dans la coque, et pas seulement dans le
            panneau : sur mobile, c'est le seul point d'entrée visible du
            centre de notifications. Le compteur vient de la même requête
            que le répertoire — pas de second fetch, donc pas de chiffre
            qui diverge. */}
        <Link
          href="/notifications"
          className="da-topbar__ic"
          aria-label={
            unread.total > 0
              ? `Notifications — ${unread.total} non lue${unread.total > 1 ? "s" : ""}`
              : "Notifications — rien de non lu"
          }
          aria-current={pathname === "/notifications" ? "page" : undefined}
          title="Notifications"
          data-t="Notifications"
        >
          <DaIcon name="notifications" size={17} strokeWidth={1.8} />
          {unread.total > 0 && (
            <span className="da-topbar__count" aria-hidden="true">
              {unread.total > 99 ? "99+" : unread.total}
            </span>
          )}
        </Link>

        {/* L'avatar se coupe à 8 px, comme partout ici : le chanfrein vaut
            côté ÷ \u03c6\u00b3. Il mène au compte, où vivent les réglages. */}
        <Link href="/profile" className="da-topbar__me" aria-label="Mon profil" data-t="Mon profil">
          <Avatar
            handle={profile?.pseudo}
            name={profile?.prenom}
            src={profile?.avatar_url}
            size="sm"
            className="size-full rounded-none border-0"
          />
        </Link>
      </header>

    <div className={`da-app ${sideOpen ? "" : "da-app--noside"} ${rail ? "" : "da-app--norail"}`}>
      {/* Le rail : cinq intentions, pas onze pages. Voir `lib/nav.ts`. */}
      <DaRail counts={{ message: unread.message, notification: unread.total }} onCompose={compose} />

      <main
          className={
            // L'écran de référence ne met pas de padding sur sa colonne :
            // la verticale du contenu vient de la gouttière et de la marge
            // de titre. Le fil est le premier plan à porter cette mesure ;
            // les autres pages suivront, une par une.
            pathname === "/feed" ? "da-center da-center--nu" : "da-center"
          }
        >
        {/* Niveau 2 : les sections de l'intention courante. La barre
            n'existe que si l'intention en a — pas de rubrique morte. */}
        {/* Le niveau 2 ne se pose pas au-dessus d'un cartouche de journal :
            la page qui en a un le réclame elle-même, à la place qui lui
            revient — ici, sous la tête de fil. */}
        {/* Le niveau 2 existe dans les deux thèmes : les sections d'une
            intention ne dépendent pas de la peau. Les pages qui portent
            leur propre tête (le fil) le désactivent et le posent elles-mêmes. */}
        {tabs ? (
          <Suspense fallback={null}>
            <DaTabs node={destinationActive(pathname)} />
          </Suspense>
        ) : null}
        {children}
      </main>

      <aside className="da-rail" aria-label="Inspecteur du fil" hidden={!rail}>
        {rail}
      </aside>

      <nav className="da-mobile" aria-label="Navigation mobile">
        {mobileRail.slice(0, 2).map((item) => {
          const active = intention?.href === item.href;
          return (
          <Link
            key={item.href}
            href={item.href}
            aria-label={item.label}
            aria-current={active ? "page" : undefined}
            onPointerDown={() => haptic("light")}
            className={`da-mobile__item ${active ? "da-mobile__item--on" : ""}`}
          >
            <DaIcon name={item.icon} size={18} />
            <span className="da-mobile__label">{item.label}</span>
          </Link>
          );
        })}
        <button
          type="button"
          onClick={() => {
            haptic("medium");
            compose();
          }}
          aria-label="Publier"
          className="da-mobile__publish"
        >
          <DaIcon name="plus" size={18} />
        </button>
        {mobileRail.slice(2).map((item) => {
          const active = intention?.href === item.href;
          return (
          <Link
            key={item.href}
            href={item.href}
            aria-label={item.label}
            aria-current={active ? "page" : undefined}
            onPointerDown={() => haptic("light")}
            className={`da-mobile__item ${active ? "da-mobile__item--on" : ""}`}
          >
            <DaIcon name={item.icon} size={18} />
            <span className="da-mobile__label">{item.label}</span>
          </Link>
          );
        })}
        {theme === "classique" && (
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-expanded={moreOpen}
            aria-haspopup="dialog"
            aria-label="Toutes les sections"
            className={`da-mobile__item ${moreActive ? "da-mobile__item--on" : ""}`}
          >
            <DaIcon name="dots" size={18} />
            <span className="da-mobile__label">Plus</span>
          </button>
        )}
      </nav>

      {/* Toutes les sections de l'app, pour le thème classique : la barre
          basse n'en tient que trois. Chaque entrée est une page réelle —
          aucune porte morte. */}
      {theme === "classique" && (
        <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="Toutes les sections">
          <nav aria-label="Toutes les sections" className="grid gap-1 pb-2">
            {MORE_SECTIONS
              .filter((entry) => entry.href !== "/admin" || profile?.is_admin === true)
              .map((entry) => {
                const active =
                  pathname === entry.href || pathname.startsWith(`${entry.href}/`);
                return (
                  <Link
                    key={entry.href}
                    href={entry.href}
                    onClick={() => setMoreOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-(--h-tap) items-center gap-3 rounded-(--radius-input) px-3 text-15
                      ${active ? "bg-surface-2 text-signal" : "text-chalk-2 hover:bg-surface-2"}`}
                  >
                    <Icon name={entry.icon} size={17} strokeWidth={1.7} />
                    {entry.label}
                  </Link>
                );
              })}
          </nav>
        </Sheet>
      )}
    </div>
    <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </>
  );
}
