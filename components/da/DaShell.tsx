"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { DaBrand } from "@/components/da/DaBrand";
import { DaRail } from "@/components/da/DaRail";
import { DaTabs } from "@/components/da/DaTabs";
import { DaIcon } from "@/components/da/DaIcon";
import { RAIL, destinationActive } from "@/lib/nav";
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
  /* Le nom de section, lu dans l'arborescence : la barre du haut nomme
     l'écran où l'on est, en capitales, comme le faisceau d'un journal.
     C'est la tranche qui dit l'intention, la barre qui dit la page. */
  const intention = destinationActive(pathname);
  const section = (intention?.label ?? "Fil").toUpperCase();
  const search = useRef<HTMLInputElement>(null);
  /* Le hamburger ne fait qu'une chose : ranger la colonne, pour rendre
     toute la largeur à la lecture. */
  const [sideOpen, setSideOpen] = useState(true);
  /* Le hamburger sert à une seule chose : ranger ou rouvrir le panneau
     Répertoire, pour laisser la place à la lecture sur les petits écrans. */

  const { profile } = useSession();
  /** Non-lus réels, une seule requête : la cloche de la barre du haut. */
  const [unread, setUnread] = useState<{ total: number; message: number }>({
    total: 0,
    message: 0,
  });

  useEffect(() => {
    if (!profile?.id) return;
    let alive = true;
    (async () => {
      try {
        const summary = await fetchUnreadSummary(profile.id);
        if (alive) setUnread({ total: summary.total, message: summary.byKind.message });
      } catch {
        /* sans non-lus, la colonne reste silencieuse */
      }
    })();
    return () => { alive = false; };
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
        search.current?.focus();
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
            ref={search}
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
        {RAIL.slice(0, 2).map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-label={item.label}
            aria-current={pathname.startsWith(item.href) ? "page" : undefined}
            className={`da-mobile__item ${pathname.startsWith(item.href) ? "da-mobile__item--on" : ""}`}
          >
            <DaIcon name={item.icon} size={18} />
            <span className="da-mobile__label">{item.label}</span>
          </Link>
        ))}
        <button
          type="button"
          onClick={compose}
          aria-label="Publier"
          className="da-mobile__publish"
        >
          <DaIcon name="plus" size={18} />
        </button>
        {RAIL.slice(2).map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-label={item.label}
            aria-current={pathname.startsWith(item.href) ? "page" : undefined}
            className={`da-mobile__item ${pathname.startsWith(item.href) ? "da-mobile__item--on" : ""}`}
          >
            <DaIcon name={item.icon} size={18} />
            <span className="da-mobile__label">{item.label}</span>
          </Link>
        ))}
      </nav>
    </div>
    </>
  );
}
