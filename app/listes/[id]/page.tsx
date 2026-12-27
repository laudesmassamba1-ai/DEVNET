"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Avatar, EmptyState, Loading } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { ListForm } from "@/components/lists/ListSheet";
import { ProfilePosts } from "@/components/profile/ProfilePosts";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { useSession } from "@/hooks/useSession";
import { dropList, fetchList, setInList } from "@/lib/lists";

type Data = NonNullable<Awaited<ReturnType<typeof fetchList>>>;

/** Le fil d'une liste, et ses membres. */
export default function ListPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const toast = useToast();
  const { profile } = useSession();
  const [data, setData] = useState<Data | null | undefined>(undefined);
  const [panel, setPanel] = useState<"" | "membres" | "modifier" | "supprimer">("");
  const load = useCallback(async () => setData(await fetchList(id)), [id]);
  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  if (data === undefined) return <AppShell title="Liste"><Loading label="Chargement de la liste" /></AppShell>;
  if (data === null) return <AppShell title="Liste"><EmptyState title="Liste introuvable" art="loupe" hint="Elle est privée, ou elle a été supprimée." action={<Link href="/listes" className="btn soft">Tes listes</Link>} /></AppShell>;
  const { list, people, posts } = data;
  const mine = list.owner_id === profile?.id;

  async function remove() {
    const error = await dropList(list.id);
    if (error) return toast("La liste n'a pas été supprimée, réessaie", "err");
    router.replace("/listes");
  }
  return (
    <AppShell title={list.name}>
      <div className="pg-top">
        <button type="button" className="btn soft" onClick={() => setPanel("membres")}><FxIcon name="users" size={18} /> {people.length} membre{people.length > 1 ? "s" : ""}</button>
        {mine ? <button type="button" className="btn soft" onClick={() => setPanel("modifier")}><FxIcon name="edit" size={18} /> Modifier</button> : null}
        {mine ? <button type="button" className="btn soft" aria-label="Supprimer la liste" onClick={() => setPanel("supprimer")}><FxIcon name="trash" size={18} /></button> : null}
      </div>
      {list.description ? <p className="meta" style={{ padding: "0 16px 12px" }}>{list.description}</p> : null}
      <ProfilePosts me={profile?.id ?? null} mine={false} posts={posts} onReload={load}
        onChange={(next) => setData((prev) => (prev ? { ...prev, posts: (typeof next === "function" ? next(prev.posts) : next) ?? [] } : prev))}
        empty={<EmptyState title={people.length ? "Rien de publié pour l’instant" : "Cette liste est vide"} art="cafe" hint={people.length ? undefined : "Ouvre un profil, puis « Listes » pour y ajouter la personne."} />} />

      <Sheet open={panel === "membres"} onClose={() => setPanel("")} title="Membres">
        {people.length === 0 ? <p className="lvs-note">Personne dans cette liste.</p> : null}
        <ul className="sec-l">
          {people.map((one) => (
            <li key={one.id}>
              <Avatar name={one.prenom} handle={one.pseudo} src={one.avatar_url} color={one.avatar_color} px={42} />
              <span><Link href={`/u/${one.pseudo}`}><b>{one.prenom}</b></Link><small>@{one.pseudo}</small></span>
              {mine || one.id === profile?.id ? <button type="button" className="ev-b" onClick={() => void setInList(list.id, one.id, false).then((error) => (error ? toast("Ça n'a pas marché, réessaie", "err") : load()))}>Retirer</button> : null}
            </li>
          ))}
        </ul>
      </Sheet>
      <Sheet open={panel === "supprimer"} onClose={() => setPanel("")} title={`Supprimer « ${list.name} » ?`}
        footer={<button type="button" className="ev-b" data-kind="out" onClick={() => void remove()}>Supprimer la liste</button>}>
        <p className="lvs-note">Les membres ne sont pas prévenus et tu continues de les suivre.</p>
      </Sheet>
      {panel === "modifier" && profile ? <ListForm me={profile.id} list={list} onClose={() => setPanel("")} onSaved={() => void load()} /> : null}
    </AppShell>
  );
}
