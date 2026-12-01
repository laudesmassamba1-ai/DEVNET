"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { DaIcon } from "@/components/da/DaIcon";
import { Icon, type IconName } from "@/components/Icon";
import { Kbd } from "@/components/ui/Kbd";
import { OPEN_POST_COMPOSER_EVENT } from "@/lib/ui-events";

/**
 * La colonne de navigation.
 *
 * Moderne, mais sobre : elle ne cherche pas à impressionner. Ce qui la
 * tient droite, c'est trois décisions.
 *
 * 1. **Elle se fond dans le fond de page.** Pas de panneau, pas de
 *    carton, pas de verre : un seul filet à droite la sépare du fil. Une
 *    colonne peinte d'un aplat différent revendique une importance qu'elle
 *    n'a pas.
 * 2. **La touche retenue s'inverse.** Blanc pur, encre noire. Aucun fond
 *    gris, aucun filet d'accent, aucune lueur : la valeur la plus haute
 *    contre la plus basse, voilà tout.
 * 3. **Les compteurs sont réels ou absents.** Un chiffre inventé dans une
 *    pastille est une promesse qu'on ne peut pas tenir.
 *
 * En pied de colonne : la carte du compte (avatar, pseudo, mesure réelle)
 * et la porte d'écriture. Ce sont les deux choses qu'on cherche quand on
 * revient sur l'application.
 */
export type SideItem = {
  href: string;
  label: string;
  icon: IconName;
  /** Compteur réel ; `undefined` ne dessine rien. */
  count?: number;
  /** Le compteur est une alerte (non-lus) plutôt qu'un volume. */
  hot?: boolean;
};

export function DaSidebar({
  items,
  communities,
  profile,
  onSignOut,
  secondary,
  status,
}: {
  items: SideItem[];
  communities: { slug: string; name: string; members?: number }[];
  profile: {
    pseudo?: string | null;
    prenom?: string | null;
    avatar_url?: string | null;
    filiere?: string | null;
  } | null;
  onSignOut: () => void;
  secondary?: SideItem[];
  /** État de la machine, mesuré — pas un slogan. */
  status?: { label: string; value: string } | null;
}) {
  const pathname = usePathname();

  return (
    <nav id="da-side2" className="da-side2" aria-label="Navigation principale">
      <Link href="/feed" className="da-side2__brand" aria-label="DevNet, retour au fil">
        <span className="da-brand__mark" aria-hidden="true">
          <svg viewBox="0 0 32 32">
            <rect width="32" height="32" rx="9" fill="var(--or)" />
            <path
              d="M8 10l6 6-6 6M16 22h8"
              fill="none"
              stroke="var(--ink)"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <span className="da-side2__brandname">DevNet</span>
      </Link>

      <ul className="da-side2__list">
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`da-side2__item ${active ? "da-side2__item--on" : ""}`}
                data-t={item.label}
              >
                <DaIcon name={item.icon} size={17} />
                <span className="da-side2__text">{item.label}</span>
                {item.count ? (
                  <span
                    className={`da-side2__n ${item.hot ? "da-side2__n--hot" : ""}`}
                    aria-hidden="true"
                  >
                    {item.count}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>

      {communities.length > 0 && (
        <>
          <p className="da-side2__head">Cercles épinglés</p>
          <ul className="da-side2__list">
            {communities.map((c) => {
              const href = `/communities/${c.slug}`;
              const active = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <li key={c.slug}>
                  <Link
                    href={href}
                    className={`da-side2__item da-side2__item--com ${active ? "da-side2__item--on" : ""}`}
                  >
                    <span className="da-side2__cube" aria-hidden="true">
                      {c.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="da-side2__text">{c.name}</span>
                    {c.members ? (
                      <span className="da-side2__count">{c.members}</span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {secondary && secondary.length > 0 && (
        <ul className="da-side2__list da-side2__list--end">
          {secondary.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className="da-side2__item" data-t={item.label}>
                <DaIcon name={item.icon} size={17} />
                <span className="da-side2__text">{item.label}</span>
              </Link>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={onSignOut}
              className="da-side2__item w-full"
              data-t="Se déconnecter"
            >
              <DaIcon name="logout" size={17} />
              <span className="da-side2__label">Se déconnecter</span>
            </button>
          </li>
        </ul>
      )}

      <div className="da-side2__foot">
      {profile && (
        <Link href="/profile" className="da-side2__me" aria-label="Mon profil" data-t="Mon profil">
          <Avatar
            handle={profile.pseudo}
            name={profile.prenom}
            src={profile.avatar_url}
            className="size-9 shrink-0 rounded-full border-0"
          />
          <span className="min-w-0 flex-1">
            <span className="da-side2__mename">{profile.prenom ?? profile.pseudo}</span>
            <span className="da-side2__mehandle">
              @{profile.pseudo}
              {profile.filiere ? ` · ${profile.filiere}` : ""}
            </span>
          </span>
          <Icon name="chevron-right" size={14} className="text-chalk-4" />
        </Link>
      )}

      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event(OPEN_POST_COMPOSER_EVENT))}
        className="da-side2__publish"
        data-t="Nouvelle publication"
      >
        <DaIcon name="edit" size={16} />
        <span>Nouvelle publication</span>
        <Kbd>N</Kbd>
      </button>

      {status && (
        <p className="da-side2__status">
          <span className="font-mono">
            {status.label} {status.value}
          </span>
        </p>
      )}
      </div>
    </nav>
  );
}
