"use client";

import Link from "next/link";
import { memo, useState } from "react";
import { lookOf } from "@/components/annonces/look";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Swap } from "@/components/flamme/Swap";
import { useToast } from "@/components/Toast";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { forgetAnnonces } from "@/lib/annonces/client";
import { dayTile, hrefOf, keyOf, whenOf, wordOf, type Annonce } from "@/lib/annonces/model";
import { setGoing } from "@/lib/events";
import { haptic } from "@/lib/haptics";
import { REMOTE } from "@/lib/offers";
import { timeAgo } from "@/lib/utils";
import { badgeFor } from "@/lib/verification";

/** Où ça se passe. « À distance » suffit quand aucun lieu n'est donné. */
function whereOf(one: Annonce): string {
  if (one.nature === "projet") return "";
  if (one.nature !== "offre") return one.kind === "direct" ? "Sur DevNet" : one.place || "En ligne";
  const remote = one.remote ? REMOTE[one.remote] : "";
  return one.place ? `${one.place}${remote ? `, ${remote.toLowerCase()}` : ""}` : remote;
}

const OPEN = { offre: "Voir l’offre", hackathon: "Voir les équipes", evenement: "Voir", projet: "Voir le projet" } as const;

/**
 * Une annonce : qui la publie, son affiche en couleur, puis le geste.
 *
 * La même carte sert dans le fil et sur le tableau des annonces. Dans le fil,
 * `onHide` ajoute de quoi l'écarter.
 */
export const AnnonceCard = memo(function AnnonceCard({ one, me, onHide }: { one: Annonce; me: string | null; onHide?: (key: string) => void }) {
  const toast = useToast();
  const [going, setIsGoing] = useState(one.mine);
  const [busy, setBusy] = useState(false);
  const look = lookOf(one);
  const tile = dayTile(one);
  const when = whenOf(one);
  const where = whereOf(one);
  const author = one.author;
  const href = hrefOf(one);
  const event = one.nature === "hackathon" || one.nature === "evenement";
  const people = one.people + (going === one.mine ? 0 : going ? 1 : -1);

  async function toggle() {
    if (!me || busy) return;
    const next = !going;
    setIsGoing(next);
    setBusy(true);
    haptic(next ? "medium" : "light");
    const { error } = await setGoing(one.id, me, next);
    setBusy(false);
    if (error) {
      setIsGoing(!next);
      toast("Inscription impossible, réessaie", "err");
      return;
    }
    forgetAnnonces();
    toast(next ? "C’est noté, tu y vas" : "Tu n’es plus inscrit");
  }

  return (
    <article className="an" style={{ "--bgc": `var(--av-${look.tone})`, "--fgc": `var(--av-${look.tone}-fg)` } as React.CSSProperties}>
      <header className="an-h">
        {author ? (
          <Link href={`/u/${author.pseudo}`}>
            <Avatar name={author.prenom} handle={author.pseudo} color={author.avatar_color} src={author.avatar_url} px={36} />
            <b>{author.prenom}</b>
            {author.verified ? <VerifiedBadge tier={badgeFor(author)} size="inline" /> : null}
          </Link>
        ) : null}
        <small>{timeAgo(one.created_at)}</small>
        {onHide ? (
          <button type="button" className="an-x" aria-label={`Masquer l’annonce « ${one.title} »`} onClick={() => onHide(keyOf(one))}>
            <FxIcon name="x" size={18} />
          </button>
        ) : null}
      </header>

      <Link href={href} className="an-p">
        <span className="an-t" aria-hidden="true">
          {tile ? <><b>{tile.day}</b>{tile.month}</> : <FxIcon name={look.icon} size={24} />}
        </span>
        <span className="an-m">
          <span className="an-k">{look.label}</span>
          <b>{one.title}</b>
          {one.org || where ? <span>{[one.org, where].filter(Boolean).join(", ")}</span> : null}
          {when ? <span>{when}</span> : null}
        </span>
      </Link>

      {one.about ? <p className="an-a">{one.about}</p> : null}
      {one.stack.length > 0 || one.pay ? (
        <ul className="an-s" aria-label={one.nature === "projet" ? "Profils cherchés" : "Technologies"}>
          {one.pay ? <li className="an-pay">{one.pay}</li> : null}
          {one.stack.slice(0, 5).map((word) => <li key={word}>{wordOf(word)}</li>)}
          {one.stack.length > 5 ? <li>+{one.stack.length - 5}</li> : null}
        </ul>
      ) : null}

      <footer className="an-f">
        <span>
          {event ? <Swap>{people === 0 ? "Personne d’inscrit" : people === 1 ? "1 personne y va" : `${people} y vont`}</Swap>
            : one.nature === "offre" && one.mine ? "Candidature envoyée" : null}
        </span>
        {event && me ? (
          <button type="button" className={`btn ${going ? "soft" : "pri"}`} aria-pressed={going} disabled={busy} onClick={() => void toggle()}>
            {going ? <FxIcon name="check" size={17} /> : null}
            {going ? "J’y vais" : "Participer"}
          </button>
        ) : null}
        {event && one.nature === "evenement" ? null : <Link href={href} className={`btn ${event ? "soft" : "pri"}`}>{OPEN[one.nature]}</Link>}
      </footer>
    </article>
  );
});
