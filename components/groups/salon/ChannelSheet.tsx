"use client";

import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { NotifyChoice } from "@/components/groups/salon/NotifyChoice";
import type { Target } from "@/components/groups/salon/Room";
import { ThreadLine } from "@/components/groups/salon/ThreadParts";
import type { SalonApi } from "@/components/groups/salon/useSalon";
import { Go } from "@/components/messages/Rows";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { fetchSharedGroupPinnedIds, toggleSharedGroupPin } from "@/lib/group-pins";
import { focusOnMount } from "@/lib/focus-on-mount";
import { waitText } from "@/lib/groups/roles";
import { fetchRows, fetchThreads, kindIcon, KINDS, nameOfChannel, salonAddress, type SalonChannel, type SalonThread } from "@/lib/groups/salon";
import { excerpt, searchMessages, type SearchHit } from "@/lib/message-search";
import { plainText } from "@/lib/message-format";
import { messagePreview } from "@/lib/message-preview";
import { isMuted } from "@/lib/quiet";
import type { GroupMessage } from "@/lib/types";
import { listTime } from "@/lib/utils";

export type ChannelView = "canal" | "fils" | "epingles" | "alertes";

/** Tout ce qui entoure un canal : son sujet, ses épingles, ses fils, ses alertes. */
export function ChannelSheet({ salon, channel, me, start, onClose, onGo, onSettings }: {
  salon: SalonApi; channel: SalonChannel; me: string; start: ChannelView; onClose: () => void; onGo: (to: Target) => void; onSettings: () => void;
}) {
  const toast = useToast();
  const [view, setView] = useState<ChannelView>(start);
  const [threads, setThreads] = useState<SalonThread[] | null>(null);
  const [pins, setPins] = useState<GroupMessage[] | null>(null);
  const state = salon.board[channel.id];
  const name = nameOfChannel(channel);
  const written = channel.kind === "texte" || channel.kind === "annonces";
  useEffect(() => {
    let alive = true;
    if (channel.kind !== "vocal") void fetchThreads(channel.id).then((next) => { if (alive) setThreads(next); });
    if (written) void fetchSharedGroupPinnedIds(salon.id, channel.id).then((ids) => fetchRows([...ids])).then((rows) => { if (alive) setPins(rows.sort((a, b) => (a.created_at < b.created_at ? 1 : -1))); });
    return () => { alive = false; };
  }, [channel.id, channel.kind, salon.id, written]);
  const go = (to: Target) => { onClose(); onGo({ channel: channel.id, ...to }); };
  const back = <button type="button" className="ms-back" onClick={() => setView("canal")}><FxIcon name="back" size={18} />{name}</button>;
  const title = view === "fils" ? "Fils" : view === "epingles" ? "Messages épinglés" : view === "alertes" ? "Alertes du canal" : name;

  return (
    <Sheet open onClose={onClose} title={title}>
      {view === "canal" ? (
        <>
          <p className="gm-about"><FxIcon name={kindIcon(channel)} size={18} /><span>{channel.topic || KINDS.find((one) => one.id === channel.kind)?.say}{channel.is_private ? " Canal privé." : ""}{channel.slow_s ? ` Un message toutes les ${waitText(channel.slow_s)}.` : ""}</span></p>
          <div className="ms-gos">
            {salon.inside ? <Go icon={isMuted(state?.muted_until) ? "belloff" : "bell"} label="Alertes" say={isMuted(state?.muted_until) ? "En sourdine" : state?.notify_level ? { tout: "Chaque message", mentions: "Quand on me cite", rien: "Jamais" }[state.notify_level] : "Comme le salon"} onClick={() => setView("alertes")} /> : null}
            {written ? <Go icon="pin" label="Messages épinglés" count={pins?.length} onClick={() => setView("epingles")} /> : null}
            {written ? <Go icon="fork" label="Fils" count={threads?.length} onClick={() => setView("fils")} /> : null}
          </div>
          <div className="dm-acts">
            {salon.inside && (state?.unread || state?.mentions) ? <button type="button" onClick={() => { salon.read(channel.id); onClose(); }}><FxIcon name="checks" size={20} /> Tout marquer comme lu</button> : null}
            <button type="button" onClick={() => void navigator.clipboard.writeText(`${window.location.origin}${salonAddress(salon.id, channel.slug)}`).then(() => { toast("Lien copié"); onClose(); }, () => toast("Le lien n'a pas pu être copié", "err"))}><FxIcon name="link" size={20} /> Copier le lien du canal</button>
            {salon.rights.has("canaux") ? <button type="button" onClick={() => { onClose(); onSettings(); }}><FxIcon name="settings" size={20} /> Régler ce canal</button> : null}
          </div>
        </>
      ) : null}
      {view === "alertes" ? <div className="ms-view">{back}<NotifyChoice salon={salon} channel={channel} /></div> : null}
      {view === "fils" ? (
        <div className="ms-view">{back}
          {threads === null ? <p className="lvs-note" role="status">Chargement…</p> : threads.length === 0 ? <p className="lvs-note">Aucun fil ici. Tiens un message, puis « Ouvrir un fil ».</p> : (
            <ul className="ms-info">{threads.map((one) => <ThreadLine key={one.id} thread={one} onOpen={() => go({ thread: one.id })} />)}</ul>
          )}
        </div>
      ) : null}
      {view === "epingles" ? (
        <div className="ms-view">{back}
          {pins === null ? <p className="lvs-note" role="status">Chargement…</p> : pins.length === 0 ? <p className="lvs-note">Rien d&apos;épinglé dans ce canal.</p> : (
            <ul className="gm-pins">
              {pins.map((one) => {
                const who = one.webhook_id ? undefined : salon.people.get(one.author_id);
                return (
                  <li key={one.id}>
                    <button type="button" onClick={() => go({ thread: one.thread_id ?? null, message: one.id })}>
                      <Avatar name={who?.prenom ?? one.author_name} handle={who?.pseudo} color={who?.color ?? one.author_color} src={who?.photo} px={36} />
                      <span><b>{who?.name ?? one.author_name}<small>{listTime(one.created_at)}</small></b><span>{plainText(messagePreview(one)) || "Pièce jointe"}</span></span>
                    </button>
                    {salon.rights.has("epingler") ? <button type="button" className="ib" aria-label="Désépingler" onClick={() => void toggleSharedGroupPin(salon.id, channel.id, one.id, me).then(({ error }) => { if (error) return toast("L'épingle n'est pas partie, réessaie", "err"); setPins((prev) => prev?.filter((two) => two.id !== one.id) ?? prev); })}><FxIcon name="x" size={18} /></button> : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </Sheet>
  );
}

/** Chercher dans tout le salon, ou dans un seul canal. */
export function SalonSearch({ salon, channel, onClose, onGo }: { salon: SalonApi; channel: SalonChannel | null; onClose: () => void; onGo: (to: Target) => void }) {
  const [words, setWords] = useState("");
  const [only, setOnly] = useState(false);
  const [from, setFrom] = useState("");
  const [held, setHeld] = useState<{ words: string; hits: SearchHit[]; next: string | null; error?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const asked = words.trim();
  const { id } = salon;
  useEffect(() => {
    if (asked.length < 2) return;
    let alive = true;
    const timer = setTimeout(() => void searchMessages({ words: asked, where: "salon", place: id }).then((page) => { if (alive) setHeld({ words: asked, ...page }); }), 260);
    return () => { alive = false; clearTimeout(timer); };
  }, [asked, id]);
  const found = held && held.words === asked ? held : null;
  const authors = found ? [...new Map(found.hits.map((hit) => [hit.author_id, hit.author_name])).entries()] : [];
  const rows = found?.hits.filter((hit) => (!only || hit.channel === channel?.id) && (!from || hit.author_id === from)) ?? [];
  async function more() {
    if (!found?.next || busy) return;
    setBusy(true);
    const page = await searchMessages({ words: asked, where: "salon", place: id, before: found.next });
    setBusy(false);
    setHeld((prev) => (prev && prev.words === asked ? { ...prev, hits: [...prev.hits, ...page.hits], next: page.next } : prev));
  }
  return (
    <Sheet open onClose={onClose} title="Chercher">
      <div className="ms-pick">
        <label className="search ms-pick__q"><FxIcon name="search" size={20} /><input ref={focusOnMount} value={words} placeholder="Un mot, un nom de fichier" aria-label="Chercher dans le salon" onChange={(e) => { setWords(e.target.value); setFrom(""); }} /></label>
        <div className="pck">
          {channel ? <button type="button" aria-pressed={only} onClick={() => setOnly((on) => !on)}>Dans {nameOfChannel(channel)}</button> : null}
          {authors.length > 1 ? authors.slice(0, 5).map(([key, name]) => <button key={key} type="button" aria-pressed={from === key} onClick={() => setFrom(from === key ? "" : key)}>De {salon.people.get(key)?.name ?? name}</button>) : null}
        </div>
        <section className="ms-hits" aria-live="polite">
          {asked.length < 2 ? <p className="lvs-note">Cherche dans tous les canaux que tu peux lire.</p> : !found ? <p className="lvs-note">Recherche…</p> : found.error ? <p className="lvs-note" role="alert">{found.error}</p> : rows.length === 0 ? <p className="lvs-note">Rien trouvé.</p> : (
            <ul>
              {rows.map((hit) => {
                const where = salon.channels?.find((one) => one.id === hit.channel);
                const part = excerpt(plainText(hit.text ?? "") || hit.media_name || "", asked);
                return (
                  <li key={hit.id}>
                    <button type="button" onClick={() => { onClose(); onGo({ channel: hit.channel ?? undefined, thread: hit.thread ?? null, message: hit.id }); }}>
                      <span><b>{salon.people.get(hit.author_id)?.name ?? hit.author_name}</b><small>{where ? `${nameOfChannel(where)}, ` : ""}{listTime(hit.created_at)}</small></span>
                      <p>{part.before}<mark className="ms-hit">{part.hit}</mark>{part.after}</p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {found?.next ? <button type="button" className="ev-b" disabled={busy} onClick={() => void more()}>{busy ? "Recherche…" : "Chercher plus loin"}</button> : null}
        </section>
      </div>
    </Sheet>
  );
}
