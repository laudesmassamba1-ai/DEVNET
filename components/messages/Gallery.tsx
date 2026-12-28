"use client";

import { useEffect, useState } from "react";
import { SlideMark } from "@/components/flamme/SlideMark";
import { FileCard } from "@/components/messages/FileCard";
import { InlineExternalLink } from "@/components/InlineExternalLink";
import { api } from "@/lib/api/client";
import type { MessageRow } from "@/lib/message-delivery";
import { searchMessages } from "@/lib/message-search";
import { splitContent } from "@/lib/text";
import type { DirectMessage } from "@/lib/types";
import { listTime } from "@/lib/utils";

type Tab = "photos" | "fichiers" | "liens";
const TABS: { id: Tab; label: string; none: string }[] = [
  { id: "photos", label: "Photos et vidéos", none: "Aucune photo dans cette conversation." },
  { id: "fichiers", label: "Fichiers", none: "Aucun fichier dans cette conversation." },
  { id: "liens", label: "Liens", none: "Aucun lien dans cette conversation." },
];

/** Tout ce qui a été partagé dans une conversation. */
export function Gallery({ conversation, onView, onJump }: { conversation: string; onView: (message: MessageRow) => void; onJump: (id: string) => void }) {
  const [tab, setTab] = useState<Tab>("photos");
  const [rows, setRows] = useState<{ tab: Tab; list: { id: string; text: string; created_at: string; media_url?: string; media_type?: string; media_name?: string; media_size?: number; author_name?: string }[] } | null>(null);
  useEffect(() => {
    let alive = true;
    const read = async () => {
      if (tab === "liens") return (await searchMessages({ words: "http", where: "prive", place: conversation })).hits;
      const { data } = await api.from("direct_messages").select("*").eq("conversation_id", conversation)
        .in("media_type", tab === "photos" ? ["image", "video"] : ["file"]).order("created_at", { ascending: false }).limit(90);
      return ((data as DirectMessage[] | null) ?? []).filter((one) => !one.deleted_at);
    };
    void read().then((list) => { if (alive) setRows({ tab, list }); }, () => { if (alive) setRows({ tab, list: [] }); });
    return () => { alive = false; };
  }, [conversation, tab]);
  const list = rows?.tab === tab ? rows.list : null;
  return (
    <div>
      <div className="gd-t" role="tablist" aria-label="Contenu partagé">
        <SlideMark on={tab} />
        {TABS.map((one) => <button key={one.id} type="button" role="tab" aria-selected={tab === one.id} onClick={() => setTab(one.id)}>{one.label}</button>)}
      </div>
      {list === null ? <p className="lvs-note" role="status">Chargement…</p> : list.length === 0 ? <p className="lvs-note">{TABS.find((one) => one.id === tab)!.none}</p> : tab === "photos" ? (
        <ul className="ms-grid">
          {list.map((one) => (
            <li key={one.id}>
              <button type="button" aria-label={`${one.media_type === "video" ? "Vidéo" : "Photo"} de ${one.author_name ?? "quelqu'un"}, ${listTime(one.created_at)}`} onClick={() => onView(one as MessageRow)}>
                {one.media_type === "video" ? <video src={one.media_url} muted playsInline preload="metadata" />
                  /* eslint-disable-next-line @next/next/no-img-element */
                  : <img src={one.media_url} alt="" loading="lazy" decoding="async" />}
              </button>
            </li>
          ))}
        </ul>
      ) : tab === "fichiers" ? (
        <ul className="ms-files">{list.map((one) => <li key={one.id}><FileCard url={one.media_url ?? ""} name={one.media_name ?? ""} size={one.media_size ?? 0} /><small>{one.author_name}, {listTime(one.created_at)}</small></li>)}</ul>
      ) : (
        <ul className="ms-files">
          {list.flatMap((one) => splitContent(one.text).filter((part) => part.href).map((part, i) => (
            <li key={`${one.id}-${i}`}>
              <InlineExternalLink href={part.href!} text={part.text} />
              <button type="button" className="dm-link" onClick={() => onJump(one.id)}>{one.author_name ? `${one.author_name}, ` : ""}{listTime(one.created_at)}</button>
            </li>
          )))}
        </ul>
      )}
    </div>
  );
}

/** Mes messages importants dans cette conversation. */
export function Starred({ conversation, ids, onJump }: { conversation: string; ids: ReadonlySet<string>; onJump: (id: string) => void }) {
  const [list, setList] = useState<DirectMessage[] | null>(null);
  useEffect(() => {
    let alive = true;
    const wanted = [...ids].slice(0, 200);
    const read = wanted.length === 0 ? Promise.resolve([]) : api.from("direct_messages").select("*").eq("conversation_id", conversation).in("id", wanted).order("created_at", { ascending: false }).then(({ data }) => (data as DirectMessage[] | null) ?? []);
    void Promise.resolve(read).then((rows) => { if (alive) setList(rows.filter((one) => !one.deleted_at)); });
    return () => { alive = false; };
  }, [conversation, ids]);
  if (list === null) return <p className="lvs-note" role="status">Chargement…</p>;
  if (list.length === 0) return <p className="lvs-note">Garde un message dans tes importants depuis ses actions. Toi seul les vois.</p>;
  return (
    <ul className="ms-hits">
      {list.map((one) => (
        <li key={one.id}><button type="button" onClick={() => onJump(one.id)}><span><b>{one.author_name}</b><small>{listTime(one.created_at)}</small></span><p>{one.text || one.media_name || "Pièce jointe"}</p></button></li>
      ))}
    </ul>
  );
}
