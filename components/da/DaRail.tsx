"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DaIcon } from "@/components/da/DaIcon";
import { RAIL, destinationActive, type NavNode } from "@/lib/nav";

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
  counts: { message?: number };
  onCompose: () => void;
}) {
  const pathname = usePathname();
  const actif: NavNode | undefined = destinationActive(pathname);

  return (
    <nav id="da-spine" className="da-spine" aria-label="Navigation principale">
      <Link href="/feed" className="da-spine__brand" aria-label="DevNet, retour au fil">
        <span className="da-spine__mark" aria-hidden="true">
          <svg viewBox="0 0 32 32" width="26" height="26">
            <path
              d="M6 8l7 8-7 8M17 24h9"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <span className="da-spine__brandname">DevNet</span>
      </Link>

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
              >
                <span className="da-spine__n" aria-hidden="true">{node.n}</span>
                <span className="da-spine__icon" aria-hidden="true">
                  <DaIcon name={node.icon} size={19} />
                </span>
                <span className="da-spine__label">{node.label}</span>
                {typeof count === "number" && count > 0 ? (
                  <span className="da-spine__count">{count}</span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="da-spine__foot">
        <button type="button" onClick={onCompose} className="da-spine__door">
          <DaIcon name="plus" size={19} />
          <span className="da-spine__label">Publier</span>
        </button>
      </div>
    </nav>
  );
}
