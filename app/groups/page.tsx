"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { FxIcon } from "@/components/flamme/FxIcon";
import { HouseArt } from "@/components/flamme/HouseArt";
import { SpaceCard, SpaceSkeleton } from "@/components/flamme/SpaceCard";
import { NewSalon } from "@/components/groups/NewSalon";
import { GroupPhoto } from "@/components/messages/PeerAvatar";
import { useToast } from "@/components/Toast";
import { useSession } from "@/hooks/useSession";
import { api } from "@/lib/api/client";
import { fold } from "@/lib/fold";
import { faceOf, fetchMyGroups, readGroup, type MyGroup } from "@/lib/groups/salon";
import { cachedQuery, invalidateCache, peekCachedQuery } from "@/lib/queryCache";
import { isMuted } from "@/lib/quiet";
import type { Group } from "@/lib/types";
import { listTime } from "@/lib/utils";

const SORTS = [
  { id: "monde", label: "Les plus suivis" },
  { id: "recents", label: "Les plus récents" },
] as const;

export default function GroupsPage() {
  const { profile } = useSession();
  const toast = useToast();
  const router = useRouter();
  const me = profile?.id ?? null;
  const [groups, setGroups] = useState<Group[] | null>(() => (typeof window === "undefined" ? null : peekCachedQuery<Group[]>("groupsList")));
  const [mine, setMine] = useState<Map<string, MyGroup> | null>(null);
  const [words, setWords] = useState("");
  const [about, setAbout] = useState("");
  const [sort, setSort] = useState<(typeof SORTS)[number]["id"]>("monde");
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    const [rows, standing] = await Promise.all([
      cachedQuery("groupsList", [], async () => {
        const { data } = await api.from("groups").select("*").order("created_at", { ascending: false });
        return (data as Group[]) ?? [];
      }, 60_000),
      me ? fetchMyGroups() : Promise.resolve([]),
    ]);
    return { rows, standing: new Map(standing.map((one) => [one.id, one])) };
  }, [me]);
  useEffect(() => {
    let alive = true;
    void load().then(({ rows, standing }) => { if (alive) { setGroups(rows); setMine(standing); } }, () => { if (alive) setGroups((prev) => prev ?? []); });
    return () => { alive = false; };
  }, [load]);

  async function join(group: Group) {
    if (!me) return router.push("/login");
    // Sur demande : la page du salon montre ses règles et la porte.
    if (group.visibility === "demande" || group.rules) return router.push(`/groups/${group.id}`);
    const { error } = await api.from("group_members").insert({ group_id: group.id, user_id: me, role: "member" });
    // Entrer deux fois n'est pas une faute.
    if (error && !/duplicate|unique/i.test(error.message)) return toast("Tu n'as pas pu entrer, réessaie", "err");
    invalidateCache("groupsList");
    invalidateCache("groupMemberships");
    router.push(`/groups/${group.id}`);
  }
  async function readAll() {
    const waiting = [...(mine?.values() ?? [])].filter((one) => one.unread || one.mentions);
    setMine((prev) => new Map([...(prev ?? [])].map(([id, one]) => [id, { ...one, unread: false, mentions: 0 }])));
    const results = await Promise.all(waiting.map((one) => readGroup(one.id)));
    if (results.some((one) => one.error)) { toast("Certains salons n'ont pas suivi, réessaie", "err"); setMine((await load()).standing); }
    window.dispatchEvent(new Event("devnet:unread-changed"));
  }

  const needle = fold(words.trim());
  const visible = useMemo(() => (groups ?? []).filter((one) => !needle || fold(`${one.name} ${one.description}`).includes(needle)), [groups, needle]);
  const inside = visible.filter((one) => mine?.has(one.id)).sort((a, b) => {
    const [x, y] = [mine!.get(a.id)!, mine!.get(b.id)!];
    return Number(y.mentions > 0) - Number(x.mentions > 0) || (y.last_at ?? "").localeCompare(x.last_at ?? "");
  });
  const others = visible.filter((one) => mine && !mine.has(one.id));
  const topics = [...new Set(others.map((one) => one.category).filter(Boolean))].sort();
  const found = others.filter((one) => !about || one.category === about)
    .sort((a, b) => (sort === "monde" ? (b.member_count || 0) - (a.member_count || 0) : b.created_at.localeCompare(a.created_at)));
  const unread = inside.some((one) => mine!.get(one.id)!.unread || mine!.get(one.id)!.mentions);

  return (
    <AppShell title="Salons" path="~/salons" action={<button type="button" className="btn pri sl-new" data-tour="groups-new" onClick={() => setCreating(true)}><FxIcon name="plus" size={16} />Créer</button>}>
      <div data-tour="groups-list">
        <label className="search sl-q"><FxIcon name="search" size={20} /><input aria-label="Chercher un salon" value={words} onChange={(e) => setWords(e.target.value)} placeholder="Chercher un salon" /></label>
        {groups === null || mine === null ? <SpaceSkeleton label="Chargement des salons" /> : visible.length === 0 ? (
          <div className="dn-empty" role="status">
            <HouseArt file={needle ? "loupe" : "coucou"} />
            <b>{needle ? "Aucun salon ne correspond" : "Pas encore de salon"}</b>
            <button type="button" className="btn soft" onClick={() => setCreating(true)}>Créer un salon</button>
          </div>
        ) : null}

        {inside.length > 0 ? (
          <section>
            <div className="sec-t"><h2 className="disp">Mes salons</h2>{unread ? <button type="button" className="dm-link" onClick={() => void readAll()}>Tout marquer comme lu</button> : null}</div>
            <ul className="sl-l casc">
              {inside.map((one) => {
                const its = mine!.get(one.id)!;
                const quiet = isMuted(its.muted_until);
                return (
                  <li key={one.id}>
                    <Link href={`/groups/${one.id}`} className="sl-c" data-unread={(its.unread && !quiet) || undefined}>
                      <GroupPhoto id={one.id} title={one.name} photo={faceOf(one)} px={54} />
                      <span><b>{one.name}</b><small>{one.description || `${one.member_count} membre${one.member_count > 1 ? "s" : ""}`}</small></span>
                      <span className="sl-e">{its.last_at ? <time dateTime={its.last_at}>{listTime(its.last_at)}</time> : null}{its.mentions > 0 ? <i className="sal-n">{its.mentions}</i> : quiet ? <FxIcon name="belloff" size={16} /> : its.unread ? <i className="sl-dot" aria-label="Non lu" /> : null}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {others.length > 0 ? (
          <section>
            <div className="sec-t sl-t"><h2 className="disp">Découvrir</h2>
              <label className="fdp"><span className="sr-only">Ordre</span><select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>{SORTS.map((one) => <option key={one.id} value={one.id}>{one.label}</option>)}</select></label>
            </div>
            {topics.length > 1 ? <div className="pck sl-p" data-overflow-ok><button type="button" aria-pressed={!about} onClick={() => setAbout("")}>Tous</button>{topics.map((one) => <button key={one} type="button" aria-pressed={about === one} onClick={() => setAbout(about === one ? "" : one)}>{one}</button>)}</div> : null}
            <div className="sp-grid casc" key={`${about}${sort}`}>
              {found.map((one) => (
                <SpaceCard key={one.id} seed={one.id} icon={one.emoji} photo={faceOf(one)} name={one.name} description={one.description} members={Math.max(1, one.member_count || 1)}
                  label={one.visibility === "demande" ? "Sur demande" : one.category} joinLabel={one.visibility === "demande" || one.rules ? "Voir" : undefined} onJoin={() => join(one)} />
              ))}
            </div>
          </section>
        ) : null}
      </div>
      {creating ? <NewSalon onClose={() => setCreating(false)} onCreated={(id) => { invalidateCache("groupsList"); invalidateCache("groupMemberships"); router.push(`/groups/${id}`); }} /> : null}
    </AppShell>
  );
}
