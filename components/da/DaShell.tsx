"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Icon, type IconName } from "@/components/Icon";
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
  const pathname = usePathname();
  const router = useRouter();
  const search = useRef<HTMLInputElement>(null);
  /* Le hamburger sert à une seule chose : ranger ou rouvrir le panneau
     Répertoire, pour laisser la place à la lecture sur les petits écrans. */
  const [dirOpen, setDirOpen] = useState(true);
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
  function Count({ n }: { n: number }) {
    if (n <= 0) return null;
    return <span aria-hidden="true">[{n}]</span>;
  }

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
          onClick={() => setDirOpen((v) => !v)}
          aria-expanded={dirOpen}
          aria-controls="da-dir"
          aria-label={dirOpen ? "Ranger le menu" : "Ouvrir le menu"}
          title={dirOpen ? "Ranger le menu" : "Ouvrir le menu"}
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
            placeholder="Rchercher un extrait, un dépôt, un dev…"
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

    <div className={`da-app ${dirOpen ? "" : "da-app--nodir"} ${rail ? "" : "da-app--norail"}`}>
      {/* Colonne unique : la marque, les sections, les cercles épinglés,
         puis la porte d'écriture. L'ancien rail d'icônes répétait ces
         mêmes sections une deuxième fois. */}
      <nav id="da-dir" className="da-dir" aria-label="Navigation principale">
        <Link href="/feed" className="da-dir__brand" aria-label="DevNet, retour au fil">
          <span className="da-brand__mark" aria-hidden="true">
            <svg viewBox="0 0 32 32">
              <rect width="32" height="32" rx="9" fill="var(--or)" />
              <path d="M8 10l6 6-6 6M16 22h8" fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="da-dir__brandname">DevNet</span>
        </Link>
        <p className="da-dir__label">Espaces</p>
        <ul className="da-dir__nav">
          {NAV.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            const n =
              item.href === "/notifications" ? unread.total
              : item.href === "/messages" ? unread.message
              : undefined;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`da-dir__item ${active ? "da-dir__item--on" : ""}`}
                >
                  <span className="flex items-center gap-2">
                    <DaIcon name={item.icon} size={16} />
                    {item.label}
                  </span>
                  {n !== undefined && <Count n={n} />}
                </Link>
              </li>
            );
          })}
        </ul>

        {communities.length > 0 && (
          <p className="da-dir__label">Cercles épinglés</p>
        )}
        {communities.length > 0 && (
          <ul className="da-dir__nav">
            {communities.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/communities/${c.slug}`}
                  className="da-dir__item da-dir__item--com"
                >
                  <span className="da-dir__cube" aria-hidden="true">
                    {c.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 truncate">{c.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {/* Aide, réglages, déconnexion : trois portes qui existaient dans
           le rail d'icônes et qui n'ont pas de section dans « Espaces ». */}
        <ul className="da-dir__nav da-dir__foot">
          <li>
            <Link href="/aide" className="da-dir__item" data-t="Aide">
              <span className="flex items-center gap-2"><DaIcon name="help" size={16} />Aide</span>
            </Link>
          </li>
          <li>
            <button
              type="button"
              onClick={async () => {
                await api.auth.signOut();
                router.replace("/login");
              }}
              className="da-dir__item w-full"
              data-t="Se déconnecter"
            >
              <span className="flex items-center gap-2"><DaIcon name="logout" size={16} />Se déconnecter</span>
            </button>
          </li>
        </ul>

        <button
          type="button"
          onClick={compose}
          className="da-dir__publish"
        >
          <DaIcon name="edit" size={16} />
          <span>Nouvelle publication</span>
          <Kbd>N</Kbd>
        </button>

        <p className="da-dir__kernel" title="Moteur d'exécution des blocs de code">
          <span className="da-live" aria-hidden="true" />
          <span className="font-mono">noyau Python 3 · Pyodide</span>
        </p>
      </nav>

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
