"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Avatar } from "@/components/Avatar";
import { NewCommunity } from "@/components/communities/NewCommunity";
import { useToast } from "@/components/Toast";
import { useSession } from "@/hooks/useSession";
import { FxIcon } from "@/components/flamme/FxIcon";
import {
  VISIBILITY_LABEL, fetchCommunities,
  fetchMyCommunityIds, joinCommunity,
} from "@/lib/communities";
import type { Community } from "@/lib/types";
import { SpaceCard, SpaceSkeleton } from "@/components/flamme/SpaceCard";
import { HouseArt } from "@/components/flamme/HouseArt";

/**
 * Communautés — la liste des fils publics, dans le balisage de la
 * maquette (`.search`, `.sec-t`, `.row`, `.btn`). Créer une communauté
 * ouvre la feuille existante ; rien de la logique n'a changé.
 */
export default function CommunitiesPage() {
  const { profile } = useSession();
  const toast = useToast();
  const router = useRouter();

  const [communities, setCommunities] = useState<Community[] | null>(null);
  const [myIds, setMyIds] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    setCommunities(await fetchCommunities());
  }, []);

  const loadMine = useCallback(async () => {
    if (!profile?.id) return;
    setMyIds(await fetchMyCommunityIds(profile.id));
  }, [profile]);

  useEffect(() => {
    let alive = true;
    fetchCommunities().then((rows) => {
      if (alive) setCommunities(rows);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    void (async () => {
      await loadMine();
    })();
  }, [loadMine]);

  async function join(c: Community) {
    if (!profile) return;
    const { error } = await joinCommunity(c.id, profile.id);
    // Rejoindre deux fois n'est pas une erreur d'écran : la clé primaire
    // `(community_id, user_id)` refuse le doublon, et c'est tant mieux.
    if (error && !/duplicate|unique/i.test(error)) {
      return toast(`Erreur : ${error}`, "err");
    }
    setMyIds((prev) => new Set(prev).add(c.id));
    setCommunities((prev) =>
      (prev ?? []).map((x) =>
        x.id === c.id ? { ...x, member_count: (x.member_count || 0) + 1 } : x,
      ),
    );
    toast("Communauté rejointe");
  }

  const q = query.trim().toLowerCase();
  const visible = (communities ?? []).filter(
    (c) => !q
      || c.name.toLowerCase().includes(q)
      || c.description.toLowerCase().includes(q),
  );

  const amMember = (c: Community) => myIds.has(c.id) || c.created_by === profile?.id;
  const mine = visible.filter(amMember);
  const others = visible.filter((c) => !amMember(c));

  return (
    <AppShell
      title="Communautés"
      path="~/communautés"
      action={
        <button
          type="button"
          className="btn pri"
          style={{ height: 36, padding: "0 14px", fontSize: 13 }}
          data-tour="communities-new"
          onClick={() => setOpen(true)}
        >
          <FxIcon name="plus" size={16} />
          Créer
        </button>
      }
    >
      <div data-tour="communities-list">
        <label className="search" style={{ marginTop: 4 }}>
          <FxIcon name="search" size={20} />
          <input
            aria-label="Rechercher une communauté"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher une communauté"
          />
        </label>

        {communities === null && (
          <SpaceSkeleton label="Chargement des communautés" />
        )}

        {communities !== null && visible.length === 0 && (
          <div className="dn-empty" role="status">
            <HouseArt file="loupe" />
            <b>{q ? "Aucun résultat" : "Pas encore de communauté"}</b>
            <p>{q ? "Essaie un autre nom, ou crée cette communauté." : "Tu peux créer la première."}</p>
          </div>
        )}

        {mine.length > 0 && (
          <>
            <div className="sec-t">
              <h2 className="disp">Mes communautés</h2>
              <span className="meta">{mine.length}</span>
            </div>
            <div className="sp-grid casc">
              {mine.map((c) => (
                <SpaceCard
                  key={c.id}
                  seed={c.slug}
                  icon={c.icon}
                  name={c.name}
                  description={c.description}
                  members={c.member_count}
                  label={VISIBILITY_LABEL[c.visibility]}
                  href={`/communities/${c.slug}`}
                />
              ))}
            </div>
          </>
        )}

        {others.length > 0 && (
          <>
            <div className="sec-t" style={{ paddingTop: 18 }}>
              <h2 className="disp">Découvrir</h2>
              <span className="meta">{others.length}</span>
            </div>
            <div className="sp-grid casc">
              {others.map((c) => (
                <SpaceCard
                  key={c.id}
                  seed={c.slug}
                  icon={c.icon}
                  name={c.name}
                  description={c.description}
                  members={c.member_count}
                  label={VISIBILITY_LABEL[c.visibility]}
                  onJoin={() => join(c)}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {open ? (
        <NewCommunity
          onClose={() => setOpen(false)}
          onCreated={(slug) => {
            setOpen(false);
            router.push(`/communities/${slug}`);
          }}
        />
      ) : null}
    </AppShell>
  );
}
