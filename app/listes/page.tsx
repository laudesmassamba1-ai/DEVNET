"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { EmptyState, Loading } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { ListForm } from "@/components/lists/ListSheet";
import { useSession } from "@/hooks/useSession";
import { fetchLists, type UserList } from "@/lib/lists";
import { toneFor } from "@/lib/ui/tone";

/** Tes listes : chacune ouvre le fil des personnes que tu y as mises. */
export default function ListsPage() {
  const { profile } = useSession();
  const [lists, setLists] = useState<UserList[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [creating, setCreating] = useState(false);
  const me = profile?.id;
  const load = useCallback(async () => {
    if (!me) return;
    const res = await fetchLists(me);
    setLists(res.lists);
    setFailed(Boolean(res.error));
  }, [me]);
  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  const create = <button type="button" className="btn pri" onClick={() => setCreating(true)}><FxIcon name="plus" size={18} /> Nouvelle liste</button>;
  return (
    <AppShell title="Listes">
      {!lists ? <Loading label="Chargement de tes listes" /> : failed ? (
        <EmptyState title="Listes indisponibles" art="coucou" hint="Vérifie ta connexion." action={<button type="button" className="btn soft" onClick={() => void load()}>Réessayer</button>} />
      ) : lists.length === 0 ? (
        <EmptyState title="Aucune liste" art="livres" hint="Range des personnes dans une liste pour lire leurs publications à part." action={create} />
      ) : (
        <>
          <div className="pg-top">{create}</div>
          <ul className="lsg casc">
            {lists.map((one) => {
              const tone = toneFor(one.id);
              return (
                <li key={one.id}>
                  <Link href={`/listes/${one.id}`} style={{ "--bgc": tone.bg, "--fgc": tone.fg } as React.CSSProperties}>
                    <b>{one.name}</b>
                    {one.description ? <span>{one.description}</span> : null}
                    <small>{one.members.length} membre{one.members.length > 1 ? "s" : ""}{one.is_public ? ", publique" : ", privée"}</small>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {creating && me ? <ListForm me={me} list={null} onClose={() => setCreating(false)} onSaved={() => void load()} /> : null}
    </AppShell>
  );
}
