"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Icon, type IconName } from "@/components/Icon";
import { Kbd } from "@/components/ui/Kbd";
import { useSession } from "@/hooks/useSession";
import { fetchCommunities } from "@/lib/communities";
import { fetchUnreadSummary } from "@/lib/notifications";
import { OPEN_POST_COMPOSER_EVENT } from "@/lib/ui-events";
import type { Community } from "@/lib/types";

const NAV: { href: string; label: string; icon: IconName; n: string }[] = [
  { href: "/feed", label: "Fil", icon: "home", n: "01" },
  { href: "/decouvrir", label: "Découvrir", icon: "compass", n: "02" },
  { href: "/projects", label: "Projets", icon: "folder", n: "03" },
  { href: "/groups", label: "Groupes", icon: "groups", n: "04" },
  { href: "/messages", label: "Messages", icon: "messages", n: "05" },
  { href: "/notifications", label: "Notifications", icon: "notifications", n: "06" },
  { href: "/profile", label: "Profil", icon: "profile", n: "07" },
];

const MOBILE: { href: string; label: string; icon: IconName }[] = [
  { href: "/feed", label: "Fil", icon: "feed" },
  { href: "/decouvrir", label: "Explorer", icon: "compass" },
  { href: "/messages", label: "Messages", icon: "messages" },
  { href: "/profile", label: "Profil", icon: "profile" },
];

export function DaShell({
  rail,
  children,
}: {
  rail?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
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
        !target?.isContentEditable
      ) {
        event.preventDefault();
        compose();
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
      {/* Barre du haut (charte, h-12) : marque, recherche globale, noyau
          d'exécution. Le noyau est réel : Python 3 (Pyodide), c'est le
          moteur du bloc de code exécutable. */}
      <header className="da-topbar">
        <Link href="/feed" className="da-topbar__brand" aria-label="DevNet, retour au fil">
          <span className="da-brand__mark" aria-hidden="true">
            <svg viewBox="0 0 32 32">
              <rect width="32" height="32" rx="6" fill="var(--or)" />
              <path d="M10 9l6 7-6 7M18 9l6 7-6 7" fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="da-topbar__name">DevNet</span>
        </Link>
        <form action="/search" role="search" className="da-topbar__search">
          <label htmlFor="da-topbar-search" className="sr-only">Rechercher sur DevNet</label>
          <Icon name="search" size={16} strokeWidth={1.6} className="text-chalk-4" />
          <input
            id="da-topbar-search"
            name="q"
            type="search"
            placeholder="Rechercher"
            className="min-w-0 flex-1 bg-transparent text-13 text-chalk placeholder:text-chalk-4"
          />
          <Kbd>⌘K</Kbd>
        </form>
        <p className="da-topbar__kernel font-mono text-12 text-chalk-3" title="Moteur d'exécution du code">
          <span>[KERNEL ACTIVE: Python 3.10]</span>
          <span className="da-live" aria-hidden="true" />
        </p>
      </header>

    <div className="da-app">
      <aside className="da-side" aria-label="Navigation principale">
        <Link href="/feed" className="da-brand" aria-label="DevNet, retour au fil">
          <span className="da-brand__mark" aria-hidden="true">
            <svg viewBox="0 0 32 32">
              <rect width="32" height="32" rx="6" fill="var(--or)" />
              <path d="M10 9l6 7-6 7M18 9l6 7-6 7" fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </Link>

        <nav className="mt-6 flex flex-col items-center gap-1.5" aria-label="Sections">
          {NAV.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                aria-label={item.label}
                data-t={item.label}
                className={`da-nav ${active ? "da-nav--on" : ""}`}
              >
                <Icon name={item.icon} size={22} strokeWidth={1.75} />
              </Link>
            );
          })}
        </nav>

        {communities.length > 0 && (
          <nav className="mt-4 flex flex-col items-center gap-1.5 border-t border-line pt-4" aria-label="Communautés">
            {communities.map((c) => (
              <Link
                key={c.id}
                href={`/communities/${c.slug}`}
                aria-label={`Communauté ${c.name}, ${c.member_count} membres`}
                data-t={c.name}
                className="da-com"
              >
                <span aria-hidden="true">{c.name.slice(0, 1).toUpperCase()}</span>
              </Link>
            ))}
          </nav>
        )}

        {/* Mosaïque décorative 2×3, en SVG pur. Tokens seulement, aucune
            animation, aucune donnée. La dernière tuile porte l'avatar réel. */}
        <div className="mt-auto mb-3 grid w-12 shrink-0 grid-cols-2 gap-1" aria-hidden="true">
          <svg viewBox="0 0 10 10" className="aspect-square w-full rounded-(--radius-chip) border border-line da-mint">
            <circle cx="5" cy="5" r="3" fill="none" stroke="var(--bg)" strokeWidth="1.6" />
          </svg>
          <svg viewBox="0 0 10 10" className="aspect-square w-full rounded-(--radius-chip) border border-line da-plain-or">
            <path d="M0 0H10V10Z" fill="var(--bl)" />
          </svg>
          <svg viewBox="0 0 10 10" className="aspect-square w-full rounded-(--radius-chip) border border-line da-cream">
            <path d="M2.5 10A2.5 2.5 0 0 1 7.5 10Z" fill="var(--or)" />
          </svg>
          <svg viewBox="0 0 10 10" className="aspect-square w-full rounded-(--radius-chip) border border-line da-cream">
            <path d="M0 0L5 5L0 10Z M10 0L5 5L10 10Z" fill="var(--bl)" />
          </svg>
          <svg viewBox="0 0 10 10" className="aspect-square w-full rounded-(--radius-chip) border border-line da-plain-or">
            <path d="M0 3L10 7V10H0Z" fill="var(--bg)" />
          </svg>
          <div className="aspect-square w-full overflow-hidden rounded-(--radius-chip) border border-line bg-surface">
            <Avatar
              handle={profile?.pseudo}
              name={profile?.prenom}
              src={profile?.avatar_url}
              className="size-full rounded-none border-0"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={compose}
          aria-label="Publier"
          data-t="Publier (N)"
          className="da-publish"
        >
          <Icon name="plus" size={22} strokeWidth={1.75} />
        </button>

        <p className="mt-auto font-mono text-12 text-chalk-4" title="Données de démonstration">
          <span className="da-live" aria-hidden="true" />
          <span>démo</span>
        </p>
      </aside>

      {/* Panneau Répertoire (charte, w-60) : l'arborescence des vues,
          les communautés suivies, la mosaïque et Publier. Les compteurs
          sont réels ou absents. Masqué sous 1180 px comme le rail droit. */}
      <nav className="da-dir" aria-label="Répertoire">
        <p className="da-dir__label">Répertoire</p>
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
                    <Icon name={item.icon} size={16} strokeWidth={1.75} />
                    {item.label}
                  </span>
                  {n !== undefined && <Count n={n} />}
                </Link>
              </li>
            );
          })}
        </ul>

        {communities.length > 0 && (
          <p className="da-dir__label">Communautés</p>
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

        {/* Mosaïque Bauhaus 2×3 (bloc 3 du correctif), en SVG pur. */}
        <div className="da-dir__mosaic" aria-hidden="true">
          <svg viewBox="0 0 10 10" className="da-dir__tile">
            <rect width="10" height="10" fill="var(--av-2)" />
            <circle cx="5" cy="5" r="3" fill="none" stroke="var(--pi)" strokeWidth="1.6" />
          </svg>
          <svg viewBox="0 0 10 10" className="da-dir__tile">
            <rect width="10" height="10" fill="var(--or)" />
            <path d="M0 0H10L0 10Z" fill="var(--bl)" />
          </svg>
          <svg viewBox="0 0 10 10" className="da-dir__tile">
            <rect width="10" height="10" fill="var(--av-5)" />
            <path d="M2.5 10A2.5 2.5 0 0 1 7.5 10Z" fill="var(--or)" />
          </svg>
          <svg viewBox="0 0 10 10" className="da-dir__tile">
            <rect width="10" height="10" fill="var(--av-5)" />
            <path d="M0 0L5 5L0 10Z M10 0L5 5L10 10Z" fill="var(--bl)" />
          </svg>
          <svg viewBox="0 0 10 10" className="da-dir__tile">
            <rect width="10" height="10" fill="var(--or)" />
            <path d="M0 3L10 7V10H0Z" fill="var(--pi)" />
          </svg>
          <span className="da-dir__tile da-dir__tile--me">
            <Avatar
              handle={profile?.pseudo}
              name={profile?.prenom}
              src={profile?.avatar_url}
              className="size-full rounded-none border-0"
            />
          </span>
        </div>

        <button
          type="button"
          onClick={compose}
          className="da-dir__publish"
        >
          <span>Publier</span>
          <Kbd>N</Kbd>
        </button>
      </nav>

      <main className="da-center">{children}</main>

      <aside className="da-rail" aria-label="Inspecteur du fil">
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
            <Icon name={item.icon} size={22} strokeWidth={1.6} />
          </Link>
        ))}
        <button
          type="button"
          onClick={compose}
          aria-label="Publier"
          className="da-mobile__publish"
        >
          <Icon name="plus" size={22} strokeWidth={2} />
        </button>
        {MOBILE.slice(2).map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="da-mobile__item"
            aria-label={item.label}
          >
            <Icon name={item.icon} size={22} strokeWidth={1.6} />
          </Link>
        ))}
      </nav>
    </div>
    </>
  );
}
