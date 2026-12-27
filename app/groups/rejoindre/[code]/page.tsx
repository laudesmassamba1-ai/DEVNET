"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { EmptyState, Loading } from "@/components/Avatar";
import { HouseArt } from "@/components/flamme/HouseArt";
import { useToast } from "@/components/Toast";
import { useSession } from "@/hooks/useSession";
import { plainError } from "@/lib/api/call";
import { invitePreview, joinByCode, type InvitePreview } from "@/lib/groups/admin";
import { invalidateCache } from "@/lib/queryCache";

/** Une invitation à un salon : ce qu'on rejoint, ses règles, puis entrer. */
export default function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const router = useRouter();
  const toast = useToast();
  const { session, loading } = useSession();
  const [group, setGroup] = useState<InvitePreview | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (loading) return;
    if (!session) return router.replace(`/login?next=${encodeURIComponent(`/groups/rejoindre/${code}`)}`);
    let alive = true;
    void invitePreview(code).then(({ data }) => {
      if (!alive) return;
      if (data?.member) router.replace(`/groups/${data.id}`);
      else setGroup(data);
    });
    return () => {
      alive = false;
    };
  }, [code, loading, session, router]);

  async function join() {
    setBusy(true);
    const { data, error } = await joinByCode(code);
    setBusy(false);
    if (error || !data) return toast(plainError(error, "Entrée impossible, réessaie"), "err");
    invalidateCache("groupsList");
    invalidateCache("groupMemberships");
    router.replace(`/groups/${data}`);
  }
  return (
    <AppShell title="Invitation">
      {group === undefined ? <Loading label="Lecture de l’invitation" /> : group === null ? (
        <EmptyState title="Invitation périmée" art="dort" hint="Demande un nouveau lien à la personne qui te l’a envoyée." action={<Link href="/groups" className="btn soft">Voir les salons</Link>} />
      ) : (
        <div className="jg">
          <HouseArt file="coucou" />
          <h1 className="disp">{group.name}</h1>
          <p>{group.description}</p>
          <p>{group.member_count} membre{group.member_count > 1 ? "s" : ""}</p>
          {group.rules ? <section><h3>Règles du salon</h3><p>{group.rules}</p></section> : null}
          <button type="button" className="btn pri" disabled={busy} onClick={() => void join()}>Entrer dans le salon</button>
        </div>
      )}
    </AppShell>
  );
}
