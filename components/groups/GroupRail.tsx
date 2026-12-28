"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { GroupPhoto } from "@/components/messages/PeerAvatar";
import { api } from "@/lib/api/client";
import { faceOf, fetchMyGroups, type MyGroup } from "@/lib/groups/salon";
import { cachedQuery } from "@/lib/queryCache";
import { isMuted } from "@/lib/quiet";
import type { Group } from "@/lib/types";

/**
 * La colonne des salons : une tuile par salon rejoint, un trait devant celui
 * qui est ouvert, un trait court devant ceux où il reste à lire.
 */
export function GroupRail({ me, current }: { me: string | null; current: string }) {
  const [groups, setGroups] = useState<Group[]>([]);
  const [mine, setMine] = useState<MyGroup[]>([]);

  const load = useCallback(async () => {
    const [all, standing] = await Promise.all([
      cachedQuery("groupsList", [], async () => {
        const { data } = await api.from("groups").select("*").order("created_at", { ascending: false });
        return (data as Group[]) ?? [];
      }, 60_000),
      fetchMyGroups(),
    ]);
    return { all, standing };
  }, []);
  useEffect(() => {
    if (!me) return;
    let alive = true;
    // La colonne est un raccourci : sans réponse, la page Salons reste là.
    const read = () => void load().then(({ all, standing }) => { if (alive) { setGroups(all); setMine(standing); } }, () => undefined);
    read();
    window.addEventListener("devnet:unread-changed", read);
    const timer = setInterval(() => { if (document.visibilityState === "visible") read(); }, 60_000);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("devnet:unread-changed", read);
    };
  }, [me, load]);

  const state = new Map(mine.map((one) => [one.id, one]));
  const shown = groups.filter((one) => state.has(one.id) || one.id === current);
  return (
    <nav className="srv" aria-label="Tes salons">
      {shown.map((one) => {
        const here = one.id === current;
        const its = state.get(one.id);
        const unread = !here && Boolean(its?.unread) && !isMuted(its?.muted_until);
        const cited = here ? 0 : its?.mentions ?? 0;
        return (
          <Link key={one.id} href={`/groups/${one.id}`} className={here ? "sel" : unread ? "unr" : undefined} aria-current={here ? "page" : undefined}
            aria-label={`${one.name}${cited ? `, ${cited} pour toi` : unread ? ", non lu" : ""}`} title={one.name}>
            <GroupPhoto id={one.id} title={one.name} photo={faceOf(one)} px={52} />
            {cited > 0 ? <i className="sal-n">{cited > 9 ? "9+" : cited}</i> : null}
          </Link>
        );
      })}
      <hr />
      <Link href="/groups" className="dn-srv-more" aria-label="Tous les salons" title="Tous les salons"><FxIcon name="plus" size={24} /></Link>
    </nav>
  );
}
