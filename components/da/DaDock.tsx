"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Avatar } from "@/components/Avatar";
import { Icon, type IconName } from "@/components/Icon";
import { DaIcon } from "@/components/da/DaIcon";
import { Kbd } from "@/components/ui/Kbd";
import { OPEN_POST_COMPOSER_EVENT } from "@/lib/ui-events";

/**
 * Le dock — la navigation principale de la DA.
 *
 * Une rangée de touches posée en bas de l'écran, centrée, sur le noir
 * absolu. Elle remplace la colonne latérale : à 1440 px et plus, une
 * colonne de 252 px volait 250 px de largeur de lecture au fil, pour
 * répéter neuf mots que l'on ne regarde qu'en changeant de page. Le dock
 * garde la même porte, la rend à deux centimètres sous les pouces, et
 * rend la colonne au contenu.
 *
 * Trois règles de lisibilité :
 * 1. la touche retenue s'**inverse** (blanc pur, encre noire) — pas de
 *    fond gris, pas de filet d'accent, pas de teinte ;
 * 2. le libellé n'apparaît que sur la touche retenue et au survol, sinon
 *    neuf mots concurrents s'alignent pour une seule lecture ;
 * 3. les compteurs sont réels ou absents.
 *
 * Le dock est rendu dans un portail sur `<body>` : la DA pose des
 * `transform` sur ses colonnes (animations d'entrée), et un ancêtre
 * transformé capture `position: fixed` — le dock se serait retrouvé
 * cloué au milieu de la colonne.
 */
export type DockItem = {
  href: string;
  label: string;
  icon: IconName;
  /** Compteur réel ; `undefined` ne dessine rien. */
  count?: number;
};

export function DaDock({
  items,
  communities,
  profile,
  onSignOut,
  extra,
}: {
  items: DockItem[];
  communities: { slug: string; name: string }[];
  profile: { pseudo?: string | null; prenom?: string | null; avatar_url?: string | null } | null;
  onSignOut: () => void;
  extra?: { href: string; label: string; icon: IconName }[];
}) {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [more, setMore] = useState(false);
  const sheet = useRef<HTMLDivElement | null>(null);

  useEffect(() => setMounted(true), []);

  /* Le panneau « Plus » se referme dehors, et sur Échap : une porte
     ouverte doit avoir deux sorties, pas une. */
  useEffect(() => {
    if (!more) return;
    function onDown(event: MouseEvent) {
      if (!sheet.current?.contains(event.target as Node)) setMore(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMore(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [more]);

  if (!mounted) return null;

  const dock = (
    <div className="da-dockwrap">
      {more && (
        <div ref={sheet} className="da-dock__sheet" role="dialog" aria-label="Plus d'entrées">
          {extra?.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMore(false)}
              className="da-dock__row"
            >
              <DaIcon name={item.icon} size={15} />
              {item.label}
            </Link>
          ))}

          {communities.length > 0 && (
            <>
              <p className="da-dock__label">Cercles épinglés</p>
              {communities.map((c) => (
                <Link
                  key={c.slug}
                  href={`/communities/${c.slug}`}
                  onClick={() => setMore(false)}
                  className="da-dock__row"
                >
                  <span className="da-dock__cube" aria-hidden="true">
                    {c.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 truncate">{c.name}</span>
                </Link>
              ))}
            </>
          )}

          <button type="button" onClick={onSignOut} className="da-dock__row da-dock__row--danger">
            <DaIcon name="logout" size={15} />
            Se déconnecter
          </button>
        </div>
      )}

      <nav className="da-dock" aria-label="Navigation principale">
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              aria-label={item.label}
              className={`da-key ${active ? "da-key--on" : ""}`}
              data-t={item.label}
            >
              <span className="da-key__ic">
                <DaIcon name={item.icon} size={17} />
                {item.count ? <span className="da-key__n">{item.count}</span> : null}
              </span>
              <span className="da-key__label">{item.label}</span>
            </Link>
          );
        })}

        <span className="da-dock__sep" aria-hidden="true" />

        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event(OPEN_POST_COMPOSER_EVENT))}
          aria-label="Nouvelle publication"
          className="da-key da-key--primary"
          data-t="Nouvelle publication"
        >
          <span className="da-key__ic">
            <DaIcon name="edit" size={17} />
          </span>
          <span className="da-key__label">Publier</span>
          <Kbd>N</Kbd>
        </button>

        <button
          type="button"
          onClick={() => setMore((v) => !v)}
          aria-expanded={more}
          aria-haspopup="dialog"
          aria-label="Plus d'entrées"
          className={`da-key ${more ? "da-key--on" : ""}`}
          data-t="Plus"
        >
          <span className="da-key__ic">
            <DaIcon name="dots" size={17} />
          </span>
          <span className="da-key__label">Plus</span>
        </button>

        {profile && (
          <Link href="/profile" className="da-key da-key--me" aria-label="Mon profil" data-t="Mon profil">
            <Avatar
              handle={profile.pseudo}
              name={profile.prenom}
              src={profile.avatar_url}
              className="size-7 shrink-0 rounded-full border-0"
            />
          </Link>
        )}
      </nav>
    </div>
  );

  return createPortal(dock, document.body);
}

/** L'ancienne barre d'icônes mobile reste sous 640 px ; le dock, lui,
    prend le relais dès que la souris existe. */
export function DockIcon({ name }: { name: IconName }) {
  return <Icon name={name} size={16} />;
}
