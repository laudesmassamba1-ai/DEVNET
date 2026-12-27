"use client";

import Link from "next/link";
import { useRef, type CSSProperties, type ReactNode } from "react";
import { Avatar } from "@/components/Avatar";
import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";
import type { LevelState } from "@/lib/gamification";
import { aroundCity, aroundLang } from "@/lib/search-more";
import { openToPhrase } from "@/lib/profile-extras";
import { normalizeUrl } from "@/lib/link-preview";
import type { PublicProfile, User } from "@/lib/types";
import { toneFor } from "@/lib/ui/tone";
import { SlideMark } from "@/components/flamme/SlideMark";

type Person = Pick<User, "prenom" | "pseudo" | "avatar_color" | "avatar_url" | "bio" | "ville" | "pays" | "filiere" | "niveau" | "langages" | "followers" | "following"> &
  Partial<Pick<PublicProfile, "links" | "is_private" | "banner_url" | "open_to">> & { created_at?: string };

/**
 * L'en-tête d'un profil, le même chez soi et chez les autres.
 *
 * Dans l'ordre où on se pose les questions : qui est-ce, que fait cette
 * personne, où la trouver, combien la suivent, où en est-elle. Chaque
 * chiffre n'apparaît qu'une fois, et ce qui se touche mène quelque part.
 */
export function ProfileHead({
  person,
  badge,
  github,
  level,
  streak = 0,
  role,
  actions,
  onLevel,
}: {
  person: Person;
  badge?: ReactNode;
  github?: string | null;
  level?: LevelState | null;
  streak?: number;
  /** « Étudiant », « Professionnel ». */
  role?: string;
  actions?: ReactNode;
  onLevel?: () => void;
}) {
  const tone = toneFor(person.pseudo, person.avatar_color);
  const place = [person.ville, person.pays].filter(Boolean).join(", ");
  const study = [person.filiere, person.niveau].filter(Boolean).join(", ");
  // Les liens viennent d'un client : seuls les http(s) deviennent des ancres.
  const links = (person.links ?? []).flatMap((link) => {
    const url = normalizeUrl(link.url);
    return url ? [{ ...link, url }] : [];
  });
  const looking = openToPhrase(person.open_to);
  const count = (n: number, one: string, many: string) => (
    <><b>{n.toLocaleString("fr-FR")}</b> {n > 1 ? many : one}</>
  );

  const strip = level ? (
    <>
      <span className="pfh-lv" aria-hidden="true">{level.level}</span>
      <span className="pfh-lvt">
        <b>{level.title}</b>
        <span>
          Niveau {level.level}
          {level.next ? `, encore ${level.toNext.toLocaleString("fr-FR")} XP avant ${level.next.title}` : ", le plus haut"}
        </span>
        <span className="pfh-bar" aria-hidden="true"><i style={{ width: `${Math.round(level.progress * 100)}%` }} /></span>
      </span>
      {streak > 0 ? (
        <span className="pfh-streak" title={`${streak} jour${streak > 1 ? "s" : ""} d'affilée`}>
          <FxIcon name="flame" size={18} /> {streak} j
        </span>
      ) : null}
      {onLevel ? <FxIcon name="chev" size={20} className="pfh-go" /> : null}
    </>
  ) : null;

  return (
    <section className="pfh" style={{ "--bgc": tone.bg, "--fgc": tone.fg } as CSSProperties} aria-label={`Profil de ${person.prenom}`}>
      <div className="pfh-band" aria-hidden="true" data-image={person.banner_url ? "" : undefined} style={person.banner_url ? { backgroundImage: `url("${person.banner_url}")` } : undefined} />
      <div className="pfh-row">
        <Avatar name={person.prenom} handle={person.pseudo} src={person.avatar_url} color={person.avatar_color} px={96} />
        <div className="pfh-acts">{actions}</div>
      </div>
      <h2 className="pfh-name">{person.prenom}{badge}{person.is_private ? <span role="img" aria-label="Compte privé"><FxIcon name="lock" size={20} /></span> : null}</h2>
      <p className="pfh-at">@{person.pseudo}{role ? ` · ${role}` : ""}</p>
      {person.bio ? <p className="pfh-bio">{person.bio}</p> : null}

      {looking ? <p className="pfh-open"><FxIcon name="target" size={19} />{looking}</p> : null}

      <ul className="pfh-facts">
        {place ? <li>{person.ville ? <Link href={aroundCity(person.ville)}><FxIcon name="pin" size={18} />{place}</Link> : <><FxIcon name="pin" size={18} />{place}</>}</li> : null}
        {study ? <li><FxIcon name="cap" size={18} />{study}</li> : null}
        {github ? (
          <li>
            <a href={`https://github.com/${github}`} target="_blank" rel="noreferrer noopener"><FxIcon name="git" size={18} />{github}</a>
          </li>
        ) : null}
        {links.map((link) => (
          <li key={link.url}>
            <a href={link.url} target="_blank" rel="noopener noreferrer"><FxIcon name="link" size={18} />{link.label}</a>
          </li>
        ))}
        {person.created_at ? (
          <li><FxIcon name="cal" size={18} />Ici depuis {new Date(person.created_at).toLocaleDateString("fr", { month: "long", year: "numeric" })}</li>
        ) : null}
      </ul>

      <p className="pfh-count">
        <Link href={`/u/${person.pseudo}/followers`}>{count(person.followers ?? 0, "abonné", "abonnés")}</Link>
        <Link href={`/u/${person.pseudo}/followers?which=following`}>{count(person.following ?? 0, "abonnement", "abonnements")}</Link>
      </p>

      {(person.langages ?? []).length > 0 ? (
        <p className="pfh-langs" aria-label="Langages">
          {person.langages.map((lang) => <span key={lang}><Link href={aroundLang(lang)}>{lang}</Link></span>)}
        </p>
      ) : null}

      {strip ? (
        onLevel ? (
          <button type="button" className="pfh-level" onClick={onLevel} aria-label={`Niveau ${level?.level}, voir la progression`}>{strip}</button>
        ) : (
          <div className="pfh-level">{strip}</div>
        )
      ) : null}
    </section>
  );
}

/** Les onglets d'un profil : le trait glisse sous celui qui est ouvert. */
export function ProfileTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { key: T; label: string; icon: FxIconName; count?: number }[];
  value: T;
  onChange: (key: T) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  function onKey(event: React.KeyboardEvent) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const at = tabs.findIndex((tab) => tab.key === value);
    onChange(tabs[(at + step + tabs.length) % tabs.length].key);
    requestAnimationFrame(() => box.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus());
  }

  return (
    <div className="ptabs pfh-tabs" role="tablist" aria-label="Contenu du profil" data-tour="profile-tabs" ref={box} onKeyDown={onKey}>
      <SlideMark on={value} line={3} />
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          role="tab"
          aria-selected={value === tab.key}
          tabIndex={value === tab.key ? 0 : -1}
          onClick={() => onChange(tab.key)}
        >
          <FxIcon name={tab.icon} size={18} />
          {tab.label}
          {tab.count ? <small>{tab.count}</small> : null}
        </button>
      ))}
    </div>
  );
}
