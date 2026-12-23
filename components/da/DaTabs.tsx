"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { ongletActif, type NavNode } from "@/lib/nav";
import { useTheme } from "@/hooks/useTheme";

/**
 * Les onglets de page — niveau 2 de la navigation.
 *
 * Ils n'existent que si l'intention a des sections. « Messages » n'en a
 * pas : on ne dessine donc pas de barre morte. C'est la différence entre
 * une navigation qui pense et une navigation qui remplit de la place.
 *
 * La barre est posée **sur la mesure du contenu**, pas sur toute la
 * largeur : elle part de la même verticale que le titre de la page et
 * s'arrête sur la même. Deux raisons : elle se lit comme un sur-titre de
 * section, et elle ne ressemble jamais à une seconde barre de navigation
 * collée à la première.
 *
 * L'onglet retenu **s'inverse** — bloc d'encre, texte blanc. Jamais un
 * fond teinté : un état actif est une inversion de valeur, pas une
 * couleur de plus.
 */
export function DaTabs({ node }: { node?: NavNode }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [theme] = useTheme();
  const listRef = useRef<HTMLUListElement>(null);
  /* Flamme : une pastille glisse sous l'onglet ouvert, comme sur le
     prototype. Mesurée après rendu, recalculée au redimensionnement. */
  const [ind, setInd] = useState<{ x: number; w: number } | null>(null);
  const actif = node?.tabs ? ongletActif(node, pathname, search) : undefined;
  const actifHref = actif?.href;

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || theme !== "flamme") return;
    const place = () => {
      const el = list.querySelector<HTMLElement>('[aria-current="page"]');
      setInd(el ? { x: el.offsetLeft, w: el.offsetWidth } : null);
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [theme, actifHref]);

  if (!node?.tabs) return null;

  return (
    <div className="da-tabs" role="navigation" aria-label={`Sections de ${node.label}`}>
      <ul ref={listRef} className="da-tabs__list">
        {theme === "flamme" && ind ? (
          <li
            aria-hidden="true"
            className="fx-tabs__ind"
            style={{ transform: `translateX(${ind.x}px)`, width: ind.w }}
          />
        ) : null}
        {node.tabs.map((tab) => {
          const on = tab.href === actif?.href;
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                className={`da-tabs__item${on ? " da-tabs__item--on" : ""}`}
                aria-current={on ? "page" : undefined}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
      
    </div>
  );
}
