"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { EmptyState, Loading } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { SlideMark } from "@/components/flamme/SlideMark";
import { OfferForm } from "@/components/offers/OfferForm";
import { useSession } from "@/hooks/useSession";
import { fetchOffers, isOpen, kindOf, OFFER_KINDS, STATES, whereOf, type Application, type Offer, type OfferKind } from "@/lib/offers";
import { timeAgo } from "@/lib/utils";

type Filter = "tout" | "moi" | OfferKind;

/** Les offres ouvertes ; celles qui demandent tes langages passent devant. */
export default function OffersPage() {
  const router = useRouter();
  const { profile } = useSession();
  const me = profile?.id;
  const [data, setData] = useState<{ offers: Offer[]; applied: Application[]; error: string | null } | null>(null);
  const [filter, setFilter] = useState<Filter>("tout");
  const [query, setQuery] = useState("");
  const [writing, setWriting] = useState(false);
  const load = useCallback(async () => {
    if (me) setData(await fetchOffers(me));
  }, [me]);
  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  const applied = useMemo(() => new Map((data?.applied ?? []).map((one) => [one.offer_id, one.state])), [data]);
  const shown = useMemo(() => {
    const words = query.trim().toLowerCase();
    const mine = profile?.langages ?? [];
    const fit = (one: Offer) => one.stack.filter((lang) => mine.includes(lang)).length;
    return (data?.offers ?? [])
      .filter((one) => (filter === "moi" ? one.author_id === me || applied.has(one.id) : isOpen(one) && (filter === "tout" || one.kind === filter)))
      .filter((one) => !words || `${one.title} ${one.company} ${one.place} ${one.stack.join(" ")}`.toLowerCase().includes(words))
      .sort((a, b) => fit(b) - fit(a) || b.created_at.localeCompare(a.created_at));
  }, [data, filter, query, me, applied, profile?.langages]);

  return (
    <AppShell title="Offres">
      <div className="pg-top"><button type="button" className="btn pri" onClick={() => setWriting(true)}><FxIcon name="plus" size={18} /> Publier une offre</button></div>
      <label className="search"><FxIcon name="search" size={20} /><input type="search" value={query} aria-label="Chercher une offre" placeholder="Métier, ville, langage" onChange={(e) => setQuery(e.target.value)} /></label>
      <div className="tags" role="tablist" aria-label="Type d’offre" data-overflow-ok>
        <SlideMark on={filter} />
        {([["tout", "Toutes"], ...OFFER_KINDS.map((one) => [one.id, one.label]), ["moi", "Les miennes"]] as [Filter, string][]).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={filter === id} className={`chip${filter === id ? " on" : ""}`} onClick={() => setFilter(id)}>{label}</button>
        ))}
      </div>
      {!data ? <Loading label="Chargement des offres" /> : data.error ? (
        <EmptyState title="Offres indisponibles" art="coucou" hint="Vérifie ta connexion." action={<button type="button" className="btn soft" onClick={() => void load()}>Réessayer</button>} />
      ) : shown.length === 0 ? (
        <EmptyState title={query ? "Aucun résultat" : filter === "moi" ? "Rien à toi pour l’instant" : "Aucune offre ouverte"} art="loupe" hint={filter === "moi" ? "Tes offres et tes candidatures arrivent ici." : "Reviens plus tard, ou publie la première."} />
      ) : (
        <ul className="ofl casc">
          {shown.map((one) => {
            const kind = kindOf(one.kind);
            const state = applied.get(one.id);
            return (
              <li key={one.id}>
                <Link href={`/offres/${one.id}`}>
                  <span className="ofl-k" style={{ "--bgc": `var(--av-${kind.tone})`, "--fgc": `var(--av-${kind.tone}-fg)` } as React.CSSProperties}>{kind.label}</span>
                  <b>{one.title}</b>
                  <span>{one.company}, {whereOf(one)}</span>
                  <small>{[one.stack.slice(0, 4).join(", "), isOpen(one) ? `publiée ${timeAgo(one.created_at)}` : "fermée", state ? `candidature ${STATES[state].toLowerCase()}` : ""].filter(Boolean).join(" · ")}</small>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {writing && me ? <OfferForm me={me} offer={null} onClose={() => setWriting(false)} onSaved={(id) => router.push(`/offres/${id}`)} /> : null}
    </AppShell>
  );
}
