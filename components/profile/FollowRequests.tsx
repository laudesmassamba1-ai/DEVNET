"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { useToast } from "@/components/Toast";
import { invalidateCache } from "@/lib/queryCache";
import { answerFollowRequest, fetchFollowRequests, type FollowRequest } from "@/lib/profile-extras";

/** Qui attend ton accord pour te suivre. Absent quand personne n'attend. */
export function FollowRequests({ me }: { me: string }) {
  const toast = useToast();
  const [list, setList] = useState<FollowRequest[]>([]);
  const [busy, setBusy] = useState("");

  useEffect(() => {
    let alive = true;
    void fetchFollowRequests(me).then((res) => {
      if (alive) setList(res.list);
    });
    return () => {
      alive = false;
    };
  }, [me]);

  if (list.length === 0) return null;
  async function answer(one: FollowRequest, accept: boolean) {
    setBusy(one.follower_id);
    const { error } = await answerFollowRequest(one.follower_id, accept);
    setBusy("");
    if (error) return toast(error, "err");
    setList((prev) => prev.filter((was) => was.follower_id !== one.follower_id));
    invalidateCache("notificationPage");
    toast(accept ? `${one.person.prenom} peut voir tes publications` : "Demande refusée");
  }

  return (
    <section className="frq" id="demandes" aria-label="Demandes d'abonnement">
      <h2 className="disp">{list.length > 1 ? `${list.length} demandes d'abonnement` : "Une demande d'abonnement"}</h2>
      <ul className="sec-l">
        {list.map((one) => (
          <li key={one.follower_id}>
            <Avatar name={one.person.prenom} handle={one.person.pseudo} src={one.person.avatar_url} color={one.person.avatar_color} px={44} />
            <span><Link href={`/u/${one.person.pseudo}`}><b>{one.person.prenom}</b></Link><small>@{one.person.pseudo}</small></span>
            <button type="button" className="ev-b" data-kind="or" disabled={busy === one.follower_id} onClick={() => void answer(one, true)}>Accepter</button>
            <button type="button" className="ev-b" disabled={busy === one.follower_id} onClick={() => void answer(one, false)}>Refuser</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
