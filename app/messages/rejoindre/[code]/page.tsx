"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { GroupPhoto } from "@/components/messages/PeerAvatar";
import { useToast } from "@/components/Toast";
import { useSession } from "@/hooks/useSession";
import { joinByCode, previewInvite, type GroupPreview } from "@/lib/private-groups";
import { invalidateCache } from "@/lib/queryCache";

/** Entrer dans un groupe de messages avec un lien. */
export default function JoinTalkPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const { profile } = useSession();
  const router = useRouter();
  const toast = useToast();
  const [group, setGroup] = useState<GroupPreview | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!profile?.id) return;
    let alive = true;
    void previewInvite(code).then(({ data, error }) => {
      if (!alive) return;
      if (error || !data) return setProblem(error ?? "Ce lien ne marche plus. Demande-en un nouveau à la personne qui te l'a envoyé.");
      if (data.inside) return router.replace(`/messages?c=${data.id}`);
      setGroup(data);
    });
    return () => { alive = false; };
  }, [code, profile?.id, router]);

  async function enter() {
    setBusy(true);
    const { data, error } = await joinByCode(code);
    if (error || !data) { setBusy(false); return toast(error ?? "Tu n'as pas pu entrer dans ce groupe", "err"); }
    invalidateCache("conversations");
    router.replace(`/messages?c=${data}`);
  }
  return (
    <AppShell title="Invitation" path="~/messages">
      <div className="ms-door">
        {problem ? (
          <><h1 className="disp">Lien inconnu</h1><p>{problem}</p><Link className="btn soft" href="/messages">Mes messages</Link></>
        ) : !group ? <p role="status">Lecture de l&apos;invitation…</p> : (
          <>
            <GroupPhoto id={group.id} title={group.title} photo={group.photo_url} px={112} />
            <h1 className="disp">{group.title}</h1>
            {group.about ? <p>{group.about}</p> : null}
            <p className="meta">{group.members} personnes{group.known.length > 0 ? `, dont ${group.known.slice(0, 3).join(", ")}` : ""}</p>
            {group.full ? <p role="status">Le groupe est complet.</p> : <button type="button" className="btn pri" disabled={busy} onClick={() => void enter()}>{busy ? "Entrée…" : "Rejoindre le groupe"}</button>}
          </>
        )}
      </div>
    </AppShell>
  );
}
