"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Icon, type IconName } from "@/components/Icon";
import { DaSidebar } from "@/components/da/DaSidebar";
import { DaIcon } from "@/components/da/DaIcon";
import { Kbd } from "@/components/ui/Kbd";
import { useSession } from "@/hooks/useSession";
import { fetchCommunities } from "@/lib/communities";
import { fetchUnreadSummary } from "@/lib/notifications";
import { OPEN_POST_COMPOSER_EVENT } from "@/lib/ui-events";
import { api } from "@/lib/api/client";
import type { Community } from "@/lib/types";

const NAV: { href: string; label: string; icon: IconName; n: string }[] = [
  { href: "/feed", label: "Fil", icon: "feed", n: "01" },
  { href: "/decouvrir", label: "Découvrir", icon: "compass", n: "02" },
  { href: "/projects", label: "Projets", icon: "folder", n: "03" },
  { href: "/github", label: "Dépôts", icon: "fork", n: "04" },
  { href: "/groups", label: "Groupes", icon: "groups", n: "05" },
  { href: "/messages", label: "Messages", icon: "messages", n: "06" },
  { href: "/signets", label: "Signets", icon: "bookmark", n: "07" },
  { href: "/notifications", label: "Notifications", icon: "notifications", n: "08" },
  { href: "/profile", label: "Profil", icon: "profile", n: "09" },
];

const MOBILE: { href: string; label: string; icon: IconName }[] = [
  { href: "/feed", label: "Fil", icon: "feed" },
  { href: "/decouvrir", label: "Explorer", icon: "compass" },
  { href: "/github", label: "Dépôts", icon: "fork" },
  { href: "/messages", label: "Messages", icon: "messages" },
  { href: "/profile", label: "Profil", icon: "profile" },
];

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
  const router = useRouter();
  const search = useRef<HTMLInputElement>(null);
  /* Le hamburger ne fait qu'une chose : ranger la colonne, pour rendre
     toute la largeur à la lecture. */
  const [sideOpen, setSideOpen] = useState(true);
  /* Le hamburger sert à une seule chose : ranger ou rouvrir le panneau
     Répertoire, pour laisser la place à la lecture sur les petits écrans. */

  const { profile } = useSession();
  const [communities, setCommunities] = useState<Community[]>([]);
  /** Non-lus réels, une seule requête : cloche et répertoire s'accordent. */
  const [unread, setUnread] = useState<{ total: number; message: number }>({
    total: 0,
    message: 0,
  });

  // Trois communautés les plus peuplées, en bas du rail (§7.1, façon Discord).
  // Les effectifs viennent de la base ; rien n'est inventé.
  useEffect(() => {
    let alive = true;
    fetchCommunities()
      .then((list) => { if (alive) setCommunities(list.slice(0, 3)); })
      .catch(() => { if (alive) setCommunities([]); });
    return () => { alive = false; };
  }, []);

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
          aria-controls="da-side2"
          aria-label={sideOpen ? "Ranger la colonne" : "Ouvrir la colonne"}
          title={sideOpen ? "Ranger la colonne" : "Ouvrir la colonne"}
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
      {/* Colonne de navigation : voir `components/da/DaSidebar.tsx`. */}
      <DaSidebar
        items={NAV.map((item) => ({
          href: item.href,
          label: item.label,
          icon: item.icon,
          count:
            item.href === "/notifications" ? unread.total
            : item.href === "/messages" ? unread.message
            : undefined,
          hot: item.href === "/messages" || item.href === "/notifications",
        }))}
        communities={communities.map((c) => ({ slug: c.slug, name: c.name }))}
        profile={profile ? {
          pseudo: profile.pseudo,
          prenom: profile.prenom,
          avatar_url: profile.avatar_url,
          filiere: profile.filiere ?? null,
        } : null}
        onSignOut={async () => {
          await api.auth.signOut();
          router.replace("/login");
        }}
        secondary={[
          { href: "/aide", label: "Aide", icon: "help" },
          { href: "/settings", label: "Paramètres", icon: "settings" },
        ]}
        status={{ label: "noyau", value: "Python 3 · Pyodide" }}
      />

      <main className="da-center">
        {/* La ligne d'onglet IDE (« DevNet / [Vue_] ») est retirée sur
            demande de Laudes : elle ne redisait que la section active,
            que le rail de gauche montre déjà. */}
        {children}
      </main>

      <aside className="da-rail" aria-label="Inspecteur du fil" hidden={!rail}>
        <p className="da-dir__label" aria-hidden="true">Inspecteur</p>
        {rail}
      </aside>

      <nav className="da-mobile" aria-label="Navigation mobile">
        {MOBILE.slice(0, 2).map((item) => (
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
        {MOBILE.slice(2).map((item) => (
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
