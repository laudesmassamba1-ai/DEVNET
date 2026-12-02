"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { DaRail } from "@/components/da/DaRail";
import { DaTabs } from "@/components/da/DaTabs";
import { DaIcon } from "@/components/da/DaIcon";
import { Kbd } from "@/components/ui/Kbd";
import { RAIL, destinationActive } from "@/lib/nav";
import { useSession } from "@/hooks/useSession";
import { fetchUnreadSummary } from "@/lib/notifications";
import { OPEN_POST_COMPOSER_EVENT } from "@/lib/ui-events";

export function DaShell({
  rail,
  action,
  children,
}: {
  rail?: React.ReactNode;
  /** L'action propre à la page (nouveau projet, nouvelle conversation…).
     Elle existe donc reste visible : c'est ce qui manquait quand la DA
     était imposée sans reprendre la barre d'actions classique. */
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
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

  return (
    <>
      {/* Barre du haut : recherche centrée, puis le groupe de compte —
         réglages, notifications, avatar. Le noyau d'exécution n'a pas
         disparu, il est descendu en pied de colonne : c'est un état de la
         machine, pas une commande de l'utilisateur. */}
      <header className="da-topbar">
        <button
          type="button"
          onClick={() => setSideOpen((v) => !v)}
          aria-expanded={sideOpen}
          aria-controls="da-spine"
          aria-label={sideOpen ? "Ranger le rail" : "Ouvrir le rail"}
          title={sideOpen ? "Ranger le rail" : "Ouvrir le rail"}
          className="da-topbar__menu"
        >
          <DaIcon name="menu" size={18} />
        </button>

        <form action="/search" role="search" className="da-topbar__search">
          <label htmlFor="da-topbar-search" className="sr-only">Rechercher sur DevNet</label>
          <Icon name="search" size={16} strokeWidth={1.6} className="text-chalk-4" />
          <input
            id="da-topbar-search"
            ref={search}
            name="q"
            type="search"
            placeholder="Rechercher un extrait, un dépôt, un dev…"
            className="min-w-0 flex-1 bg-transparent text-13 text-chalk placeholder:text-chalk-4"
          />
          <Kbd>⌘K</Kbd>
        </form>
        {/* Sous 480 px, le champ ne tient plus à côté du groupe de
           compte : la recherche devient une porte, pas un meuble qu'on
           coupe. */}
        <Link href="/search" className="da-topbar__searchlink" aria-label="Rechercher">
          <Icon name="search" size={17} strokeWidth={1.8} />
        </Link>
        <div className="da-topbar__account">
          {action && <div className="da-topbar__action">{action}</div>}
          <Link href="/settings" className="da-topbar__ic" aria-label="Paramètres" data-t="Paramètres">
            <DaIcon name="settings" size={17} />
          </Link>
          <Link
            href="/notifications"
            className="da-topbar__ic da-topbar__ic--bell"
            aria-label={unread.total > 0 ? `Notifications, ${unread.total} non lues` : "Notifications"}
            data-t="Notifications"
          >
            <DaIcon name="notifications" size={17} />
            {unread.total > 0 && <span className="da-topbar__dot" aria-hidden="true" />}
          </Link>
          <Link href="/profile" className="da-topbar__me" aria-label="Mon profil" data-t="Mon profil">
            <Avatar
              handle={profile?.pseudo}
              name={profile?.prenom}
              src={profile?.avatar_url}
              size="sm"
              className="size-8 rounded-(--radius-pill)"
            />
            <DaIcon name="chevron-down" size={12} />
          </Link>
        </div>
      </header>

    <div className={`da-app ${sideOpen ? "" : "da-app--noside"} ${rail ? "" : "da-app--norail"}`}>
      {/* Le rail : cinq intentions, pas onze pages. Voir `lib/nav.ts`. */}
      <DaRail counts={{ message: unread.message }} onCompose={compose} />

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
        <DaTabs node={destinationActive(pathname)} />
        {children}
      </main>

      <aside className="da-rail" aria-label="Inspecteur du fil" hidden={!rail}>
        <p className="da-dir__label" aria-hidden="true">Inspecteur</p>
        {rail}
      </aside>

      <nav className="da-mobile" aria-label="Navigation mobile">
        {RAIL.slice(0, 2).map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="da-mobile__item"
            aria-label={item.label}
          >
            <DaIcon name={item.icon} size={18} />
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
            className="da-mobile__item"
            aria-label={item.label}
          >
            <DaIcon name={item.icon} size={18} />
          </Link>
        ))}
      </nav>
    </div>
    </>
  );
}
