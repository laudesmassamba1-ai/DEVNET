"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { api } from "@/lib/api/client";
import { cachedQuery } from "@/lib/queryCache";
import type { Group } from "@/lib/types";

/**
 * La colonne des salons de la maquette (`.srv`) : une tuile de couleur par
 * groupe rejoint, un trait blanc devant celui qui est ouvert, et la porte
 * vers les autres. Mêmes requêtes en cache que la page Salons.
 */
export function GroupRail({ me, current }: { me: string | null; current: string }) {
  const [groups, setGroups] = useState<Group[]>([]);

  useEffect(() => {
    if (!me) return;
    let alive = true;
    void Promise.all([
      cachedQuery("groupsList", [], async () => {
        const { data } = await api
          .from("groups").select("*").order("created_at", { ascending: false });
        return (data as Group[]) ?? [];
      }, 60_000),
      cachedQuery("groupMemberships", [me], async () => {
        const { data } = await api.from("group_members").select("group_id").eq("user_id", me);
        return (data as { group_id: string }[] | null) ?? [];
      }, 60_000),
    ]).then(([all, mine]) => {
      if (!alive) return;
      const ids = new Set(mine.map((m) => m.group_id));
      setGroups(all.filter((g) => ids.has(g.id) || g.created_by === me || g.id === current));
    }).catch(() => {
      // La colonne est un raccourci : sans réponse, la page Salons reste là.
    });
    return () => {
      alive = false;
    };
  }, [me, current]);

  return (
    <nav className="srv" aria-label="Tes salons">
      {groups.map((g) => (
        <Link
          key={g.id}
          href={`/groups/${g.id}`}
          className={g.id === current ? "sel" : undefined}
          aria-current={g.id === current ? "page" : undefined}
          aria-label={g.name}
          title={g.name}
        >
          <Avatar handle={g.id} name={g.name} px={52} />
        </Link>
      ))}
      <hr />
      <Link href="/groups" className="dn-srv-more" aria-label="Tous les salons" title="Tous les salons">
        <FxIcon name="plus" size={24} />
      </Link>
    </nav>
  );
}
