"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AnnonceCard } from "@/components/annonces/AnnonceCard";
import { Communiques } from "@/components/annonces/Communiques";
import { NATURES } from "@/components/annonces/look";
import { PublishSheet } from "@/components/annonces/PublishSheet";
import { EmptyState, Loading } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { SlideMark } from "@/components/flamme/SlideMark";
import { useAnnonces } from "@/lib/annonces/client";
import { alternate, keyOf, type Nature } from "@/lib/annonces/model";

type Filter = "tout" | Nature;

const MORE: Partial<Record<Filter, { href: string; label: string }>> = {
  offre: { href: "/offres", label: "Chercher une offre, suivre tes candidatures" },
  hackathon: { href: "/hackathons", label: "Tous les hackathons, même terminés" },
  evenement: { href: "/agenda", label: "Ouvrir l’agenda" },
  projet: { href: "/projects", label: "Tous les projets" },
};
const EMPTY: Record<Filter, string> = {
  tout: "Aucune annonce",
  offre: "Aucune offre ouverte",
  hackathon: "Aucun hackathon prévu",
  evenement: "Aucun rendez-vous prévu",
  projet: "Aucun projet ne recrute",
};

/**
 * Le tableau des annonces : l'onglet du fil et la page `/annonces`.
 *
 * « Tout » suit l'ordre de parution en alternant les genres, pour qu'une offre
 * ne se perde pas sous dix projets. Les rendez-vous seuls se lisent dans
 * l'ordre où ils arrivent.
 */
export function Board({ me }: { me: string | null }) {
  const { data, failed, reload } = useAnnonces(me);
  const [filter, setFilter] = useState<Filter>("tout");
  const [writing, setWriting] = useState(false);
  const shown = useMemo(() => {
    if (filter === "tout") return alternate(data?.annonces ?? []);
    const list = (data?.annonces ?? []).filter((one) => one.nature === filter);
    return filter === "hackathon" || filter === "evenement"
      ? list.sort((a, b) => Date.parse(a.starts_at ?? a.created_at) - Date.parse(b.starts_at ?? b.created_at))
      : list;
  }, [data, filter]);
  const more = MORE[filter];
  const first = filter === "tout" ? null : filter;

  return (
    <div className="an-b">
      <div className="an-top">
        <button type="button" className="btn pri" onClick={() => setWriting(true)} disabled={!me}><FxIcon name="plus" size={18} /> Publier une annonce</button>
      </div>
      <div className="tags" role="tablist" aria-label="Genre d’annonce" data-overflow-ok>
        <SlideMark on={filter} />
        {([["tout", "Tout"], ...NATURES.map((one) => [one.id, one.label])] as [Filter, string][]).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={filter === id} className={`chip${filter === id ? " on" : ""}`} onClick={() => setFilter(id)}>{label}</button>
        ))}
      </div>
      <Communiques list={data?.communiques ?? []} />
      {!data && failed ? (
        <EmptyState title="Annonces indisponibles" art="coucou" hint="Vérifie ta connexion." action={<button type="button" className="btn soft" onClick={() => void reload()}>Réessayer</button>} />
      ) : !data ? <Loading label="Chargement des annonces" /> : shown.length === 0 ? (
        <EmptyState title={EMPTY[filter]} art="loupe" hint="Publie la première, elle paraîtra aussi dans le fil." />
      ) : (
        <div className="an-l">{shown.map((one) => <AnnonceCard key={`${keyOf(one)}:${one.mine}`} one={one} me={me} />)}</div>
      )}
      {more ? <Link href={more.href} className="an-more">{more.label}<FxIcon name="chev" size={18} /></Link> : null}
      {writing && me ? <PublishSheet me={me} first={first === "projet" ? null : first} onClose={() => setWriting(false)} onDone={() => { setWriting(false); void reload(); }} /> : null}
    </div>
  );
}
