"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { RemoteImage } from "@/components/RemoteImage";
import { HouseArt } from "@/components/flamme/HouseArt";
import { RemoveForm } from "@/components/communities/TeamTools";
import type { CommunityApi } from "@/components/communities/useCommunity";
import { useToast } from "@/components/Toast";
import { plainError } from "@/lib/api/call";
import { answerRequest, fetchQueue, moderate, queueSize, type Queue as Rows, type Reported, type Waiting } from "@/lib/communities-team";
import { listTime } from "@/lib/utils";

/** Ce qui attend l'équipe : à relire, signalé, et les demandes d'entrée. */
export function Queue({ api, onChange }: { api: CommunityApi; onChange: () => void }) {
  const toast = useToast();
  const [rows, setRows] = useState<Rows | null | undefined>(undefined);
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const place = api.place!;
  const load = useCallback(() => fetchQueue(place.id), [place.id]);
  useEffect(() => {
    let alive = true;
    void load().then((next) => { if (alive) setRows(next); });
    return () => { alive = false; };
  }, [load]);
  async function run(key: string, work: Promise<string | null>, said: string) {
    setBusy(key);
    const error = await work;
    if (error) toast(plainError(error, "Ça n'a pas marché, réessaie"), "err");
    else { toast(said); setRemoving(null); onChange(); }
    setRows(await load());
    setBusy("");
    await api.reloadMine();
  }
  if (rows === undefined) return <p className="lvs-note" role="status">Chargement…</p>;
  if (rows === null) return <p className="lvs-note">La file ne s&apos;est pas chargée. Referme et réessaie.</p>;
  if (queueSize(rows) === 0) return <div className="dn-empty"><HouseArt file="coche" /><b>Rien n&apos;attend</b><p>Les publications à relire, les signalements et les demandes arrivent ici.</p></div>;
  const said = (one: Waiting | Reported) => <Link href={`/post/${"post_id" in one ? one.post_id : one.id}`} className="cm-q__b">{one.title ? <b>{one.title}</b> : null}<span>{one.text || ("link_url" in one && (one.link_url || (one.code ? "Du code" : "Une image"))) || "Sans texte"}</span></Link>;
  const by = (one: Waiting | Reported, when: string) => <p className="cm-q__a"><Avatar name={one.author?.prenom} handle={one.author?.pseudo} src={one.author?.avatar_url} color={one.author?.avatar_color} px={30} /><b>{one.author?.prenom ?? "Compte supprimé"}</b><time dateTime={when}>{listTime(when)}</time></p>;
  return (
    <div className="cm-q">
      {rows.waiting.length > 0 ? (
        <section><h3>À relire<span>{rows.waiting.length}</span></h3>
          <ul>{rows.waiting.map((one) => (
            <li key={one.id} aria-busy={busy === one.id}>
              {by(one, one.created_at)}{said(one)}
              {one.media_url && one.media_type === "image" ? <RemoteImage src={one.media_url} alt="" loading="lazy" /> : null}
              {removing === one.id ? <RemoveForm rules={api.parts.rules} label="Refuser" busy={busy === one.id} onRemove={(why) => void run(one.id, moderate("post", one.id, "retirer", why), "Refusée, son auteur est prévenu")} />
                : <div className="cm-q__do"><button type="button" className="ev-b" data-kind="or" disabled={busy !== ""} onClick={() => void run(one.id, moderate("post", one.id, "remettre"), "Elle est dans le fil")}>Accepter</button><button type="button" className="ev-b" disabled={busy !== ""} onClick={() => setRemoving(one.id)}>Refuser</button></div>}
            </li>
          ))}</ul>
        </section>
      ) : null}
      {rows.reported.length > 0 ? (
        <section><h3>Signalé<span>{rows.reported.length}</span></h3>
          <ul>{rows.reported.map((one) => (
            <li key={one.id} aria-busy={busy === one.id}>
              {by(one, one.since)}{said(one)}
              <ul className="cm-q__w">{one.why.map((why, i) => <li key={i}><b>{why.rule}</b>{why.note ? <span>{why.note}</span> : null}</li>)}</ul>
              {removing === one.id ? <RemoveForm rules={api.parts.rules} label={one.type === "post" ? "Retirer la publication" : "Retirer le commentaire"} busy={busy === one.id} onRemove={(why) => void run(one.id, moderate(one.type, one.id, "retirer", why), one.type === "post" ? "Publication retirée" : "Commentaire retiré")} />
                : <div className="cm-q__do"><button type="button" className="ev-b" data-kind="out" disabled={busy !== ""} onClick={() => setRemoving(one.id)}>Retirer</button><button type="button" className="ev-b" disabled={busy !== ""} onClick={() => void run(one.id, moderate(one.type, one.id, "classer"), "Signalement classé")}>Laisser en place</button></div>}
            </li>
          ))}</ul>
        </section>
      ) : null}
      {rows.requests.length > 0 ? (
        <section><h3>Demandes d&apos;entrée<span>{rows.requests.length}</span></h3>
          <ul>{rows.requests.map((one) => (
            <li key={one.user.id} aria-busy={busy === one.user.id}>
              <p className="cm-q__a"><Avatar name={one.user.prenom} handle={one.user.pseudo} src={one.user.avatar_url} color={one.user.avatar_color} px={30} /><Link href={`/u/${one.user.pseudo}`}><b>{one.user.prenom}</b></Link><time dateTime={one.created_at}>{listTime(one.created_at)}</time></p>
              {one.note ? <p className="cm-q__n">{one.note}</p> : null}
              <div className="cm-q__do"><button type="button" className="ev-b" data-kind="or" disabled={busy !== ""} onClick={() => void run(one.user.id, answerRequest(place.id, one.user.id, true), `${one.user.prenom} est membre`)}>Accepter</button><button type="button" className="ev-b" disabled={busy !== ""} onClick={() => void run(one.user.id, answerRequest(place.id, one.user.id, false), "Demande refusée")}>Refuser</button></div>
            </li>
          ))}</ul>
        </section>
      ) : null}
    </div>
  );
}
