"use client";

import { useCallback, useEffect, useState } from "react";
import { communitiesChanged, fetchCard, fetchCommunityBySlug, fetchMine, fetchParts, isCommunityStaff, NO_PARTS, seeCommunity, type CommunityCard, type CommunityParts, type MyCommunity } from "@/lib/communities";
import { api } from "@/lib/api/client";
import type { Community } from "@/lib/types";

/** Une communauté ouverte : ce qu'elle est, ce que j'y suis, et ce qui l'entoure. */
export function useCommunity(slug: string, me: string | null) {
  const [place, setPlace] = useState<Community | null | undefined>(undefined);
  const [card, setCard] = useState<CommunityCard | null>(null);
  const [mine, setMine] = useState<MyCommunity | null>(null);
  const [parts, setParts] = useState<CommunityParts>(NO_PARTS);

  const load = useCallback(async () => {
    const [found, its, all] = await Promise.all([fetchCommunityBySlug(slug), me ? fetchCard(slug) : null, me ? fetchMine() : []]);
    return { found, its, own: all.find((one) => one.id === found?.id) ?? null, around: found ? await fetchParts(found.id) : NO_PARTS };
  }, [slug, me]);
  const reload = useCallback(async () => {
    const { found, its, own, around } = await load();
    setPlace(found); setCard(its); setMine(own); setParts(around);
  }, [load]);
  useEffect(() => {
    let alive = true;
    void load().then(({ found, its, own, around }) => {
      if (!alive) return;
      setPlace(found); setCard(its); setMine(own); setParts(around);
      // La visite efface la pastille ; les nouveautés de cette fois restent comptées dans `own`.
      if (own) void seeCommunity(own.id).then(() => communitiesChanged());
    }, () => { if (alive) setPlace(null); });
    return () => { alive = false; };
  }, [load]);

  const id = place?.id;
  const reloadParts = useCallback(async () => { if (id) setParts(await fetchParts(id)); }, [id]);
  const reloadMine = useCallback(async () => { setMine((await fetchMine()).find((one) => one.id === id) ?? null); }, [id]);
  // Les entrées et sorties des autres : seul le compte bouge.
  useEffect(() => {
    if (!id) return;
    let alive = true;
    const count = () => void fetchCommunityBySlug(slug).then((next) => { if (alive && next) setPlace((prev) => (prev ? { ...prev, member_count: next.member_count } : prev)); });
    const channel = api.channel(`community-members-${id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "community_members", filter: `community_id=eq.${id}` }, count)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "community_members", filter: `community_id=eq.${id}` }, count)
      .subscribe();
    return () => { alive = false; void api.removeChannel(channel); };
  }, [id, slug]);

  return {
    place, card, mine, parts, role: mine?.role ?? null, staff: isCommunityStaff(mine?.role), owner: mine?.role === "owner", canManageContent: mine?.role === "owner" || mine?.can_manage_content === true, inside: mine !== null,
    change: useCallback((next: Partial<Community>) => setPlace((prev) => (prev ? { ...prev, ...next } : prev)), []),
    changeMine: useCallback((next: Partial<MyCommunity>) => setMine((prev) => (prev ? { ...prev, ...next } : prev)), []),
    reload, reloadParts, reloadMine,
  };
}
export type CommunityApi = ReturnType<typeof useCommunity>;
