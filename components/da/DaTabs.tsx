"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { SlideMark } from "@/components/flamme/SlideMark";
import { useEffect, useRef, useState } from "react";
import { ongletActif, type NavNode } from "@/lib/nav";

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
  const ouvert = node?.tabs ? ongletActif(node, pathname, search)?.href : undefined;
  /* L'onglet cliqué, tant que l'adresse n'a pas suivi : le fil met un temps
     à se rendre, la pastille ne l'attend pas. */
  const [choisi, setChoisi] = useState<{ href: string; depuis?: string } | null>(null);
  const actif = choisi && choisi.depuis === ouvert ? choisi.href : ouvert;

  /* Écran très étroit : la barre défile, l'onglet ouvert reste visible. */
  const barre = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = barre.current;
    const on = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !on || list.scrollWidth <= list.clientWidth + 1) return;
    list.scrollTo({ left: on.offsetLeft - (list.clientWidth - on.offsetWidth) / 2 });
  }, [actif]);

  if (!node?.tabs) return null;

  /* Les tris du fil sont la même page : changer la requête suffit, sans
     aller-retour au serveur — la pastille part au moment du clic. */
  const choisir = (event: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (href.split("?")[0] !== pathname) return;
    event.preventDefault();
    if (href === actif) return;
    setChoisi({ href, depuis: ouvert });
    window.history.pushState(null, "", href);
  };

  return (
    <div className="da-tabs" role="navigation" aria-label={`Sections de ${node.label}`}>
      <div className="da-tabs__list" ref={barre}>
        <SlideMark on={actif} />
        {node.tabs.map((tab) => {
          const on = tab.href === actif;
          return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`da-tabs__item${on ? " da-tabs__item--on" : ""}`}
                aria-current={on ? "page" : undefined}
                onClick={(event) => choisir(event, tab.href)}
              >
                {tab.label}
              </Link>
          );
        })}
      </div>
    </div>
  );
}
