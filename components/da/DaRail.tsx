"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DaIcon } from "@/components/da/DaIcon";
import { RAIL, UTILITAIRES, destinationActive, type NavNode } from "@/lib/nav";

/**
 * Le rail — niveau 1 de la navigation.
 *
 * Cinq intentions, pas onze pages. Le rail ne nomme que ce qu'on vient
 * **faire** ; tout le reste s'emboîte en dessous, dans la page.
 *
 * Trois décisions le tiennent droit.
 *
 * 1. **C'est une tranche d'encre.** Pas un panneau gris posé sur la page :
 *    le plan le plus sombre de l'écran, comme la tranche d'un livre. C'est
 *    la signature de la charte — on reconnaît l'app à ce rectangle noir,
 *    même sans le logo.
 * 2. **L'onglet retenu s'allume d'un repère rouge, pas d'une teinte.** Un
 *    fond de sélection coloré est ce qui fait « interface générée ». Ici,
 *    l'icône passe à pleine opacité et un filet de 3 px se pose dans la
 *    marge. La couleur reste au service du signal, jamais du décor.
 * 3. **La porte d'écriture est toujours visible.** Elle est rouge parce
 *    qu'elle demande quelque chose. C'est le seul rouge du rail.
 */
export function DaRail({
  counts,
  onCompose,
}: {
  counts: { message?: number; notification?: number };
  onCompose: () => void;
}) {
  const pathname = usePathname();
  const actif: NavNode | undefined = destinationActive(pathname);

  return (
    <nav id="da-spine" className="da-spine" aria-label="Navigation principale">
      <ul className="da-spine__list">
        {RAIL.map((node) => {
          const on = actif?.href === node.href;
          const count = node.countKey === "message" ? counts.message : undefined;
          return (
            <li key={node.href}>
              <Link
                href={node.href}
                className={`da-spine__item${on ? " da-spine__item--on" : ""}`}
                aria-current={on ? "page" : undefined}
                aria-label={node.label}
              >
                <span className="da-spine__n" aria-hidden="true">{node.n}</span>
                <span className="da-spine__icon" aria-hidden="true">
                  <DaIcon name={node.icon} size={19} />
                </span>
                <span className="da-spine__label">{node.label}</span>
                {typeof count === "number" && count > 0 ? (
                  <span className="da-spine__dot" aria-hidden="true" />
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>

      {/* Le vide, puis le groupe du bas : ce qui attend et ce qu'on a
          gardé. Elles signalent un état, elles ne décrivent pas une
          destination — c'est pour ça qu'elles ne sont pas dans la liste. */}
      <ul className="da-spine__list da-spine__list--bas">
        {UTILITAIRES.map((node) => {
          const on = actif?.href === node.href;
          const count = node.countKey === "notification" ? counts.notification : undefined;
          return (
            <li key={node.href}>
              <Link
                href={node.href}
                className={`da-spine__item${on ? " da-spine__item--on" : ""}`}
                aria-current={on ? "page" : undefined}
                aria-label={node.label}
                title={node.label}
              >
                <span className="da-spine__icon" aria-hidden="true">
                  <DaIcon name={node.icon} size={19} />
                </span>
                <span className="da-spine__label">{node.label}</span>
                {typeof count === "number" && count > 0 ? (
                  <span className="da-spine__dot" aria-hidden="true" />
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>

      <button type="button" onClick={onCompose} className="da-spine__door" title="Publier">
        <span className="sr-only">Publier</span>
        <DaIcon name="plus" size={19} />
      </button>
    </nav>
  );
}
