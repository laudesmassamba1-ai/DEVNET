"use client";

import { useEffect, useMemo, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { SlideMark } from "@/components/flamme/SlideMark";
import { ConversationSkeleton, InboxEmpty } from "@/components/messages/InboxParts";
import { InboxRow } from "@/components/messages/InboxRow";
import { PeerAvatar } from "@/components/messages/PeerAvatar";
import { MuteChoice } from "@/components/messages/QuietSheet";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { filterConversations, isGroup, titleOf, type Peer } from "@/lib/conversations";
import { arrange, isUnread, type InboxTab, type Standing } from "@/lib/inbox";
import { readDraft } from "@/lib/message-drafts";
import { plainText } from "@/lib/message-format";
import { excerpt, searchMessages, type SearchHit } from "@/lib/message-search";
import { clearConversation, removePerson } from "@/lib/private-groups";
import type { Seen } from "@/lib/privacy";
import { isArchived, isMuted } from "@/lib/quiet";
import { markConversationRead } from "@/lib/reads";
import { listTime } from "@/lib/utils";

/** La liste des conversations : chercher, trier, ranger. */
export function Inbox({ me, peers, standing, seen, openId, failed, requests, onOpen, onNew, onReload, onArrange, onSeen, onGone }: {
  me: string;
  peers: Peer[] | null;
  standing: Record<string, Standing>;
  seen: Seen;
  openId: string | null;
  failed: boolean;
  requests: React.ReactNode;
  onOpen: (peer: Peer, message?: string) => void;
  onNew: () => void;
  onReload: () => void;
  onArrange: (id: string, values: Partial<Standing>) => Promise<string | null>;
  onSeen: (id: string) => void;
  onGone: (id: string) => void;
}) {
  const [words, setWords] = useState("");
  const [tab, setTab] = useState<InboxTab>("all");
  const [menu, setMenu] = useState<Peer | null>(null);
  const [found, setFound] = useState<{ words: string; hits: SearchHit[] } | null>(null);
  const asked = words.trim();
  const searching = asked.length > 0;

  const rows = useMemo(() => {
    const near = filterConversations(peers, asked);
    return near && arrange(near, standing, searching ? "all" : tab, searching);
  }, [peers, asked, standing, tab, searching]);
  const waiting = useMemo(() => (peers ?? []).filter((one) => isUnread(standing[one.conv.id]) && !isArchived(standing[one.conv.id]?.archived_at, one.conv.last_message_at) && !isMuted(standing[one.conv.id]?.muted_until)).length, [peers, standing]);
  const groups = peers?.some((one) => isGroup(one.conv)) ?? false;
  const archives = (peers ?? []).filter((one) => !standing[one.conv.id]?.hidden && isArchived(standing[one.conv.id]?.archived_at, one.conv.last_message_at)).length;

  // Chercher un mot fouille aussi tous les messages, pas seulement le dernier.
  useEffect(() => {
    if (asked.length < 2) return;
    let alive = true;
    const timer = setTimeout(() => void searchMessages({ words: asked, where: "prive" }).then(({ hits }) => { if (alive) setFound({ words: asked, hits }); }), 320);
    return () => { alive = false; clearTimeout(timer); };
  }, [asked]);
  const hits = found && found.words === asked ? found.hits.filter((hit) => peers?.some((one) => one.conv.id === hit.place)) : null;

  const tabs: [InboxTab, string][] = [["all", "Toutes"], ["unread", waiting > 0 ? `Non lues ${waiting}` : "Non lues"], ...(groups ? [["groups", "Groupes"] as [InboxTab, string]] : []), ["favorites", "Épinglées"], ...(archives > 0 ? [["archived", "Archives"] as [InboxTab, string]] : [])];

  return (
    <div className="list">
      <header className="hdr">
        <h1 className="disp">Messages</h1>
        <button type="button" className="ib dn-ib-raised" aria-label="Nouvelle conversation" data-tour="messages-new" onClick={onNew}><FxIcon name="edit" size={20} /></button>
      </header>
      <label className="search">
        <FxIcon name="search" size={20} />
        <input value={words} onChange={(e) => setWords(e.target.value)} placeholder="Rechercher" aria-label="Rechercher une conversation ou un message" onKeyDown={(e) => { if (e.key === "Escape") setWords(""); }} />
        {searching ? <button type="button" className="ms-x" aria-label="Effacer la recherche" onClick={() => setWords("")}><FxIcon name="x" size={17} /></button> : null}
      </label>
      {searching ? null : (
        <div className="tabs overflow-x-auto" role="tablist" aria-label="Filtrer les conversations">
          <SlideMark on={tab} />
          {tabs.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{label}</button>)}
        </div>
      )}
      {searching ? null : requests}

      {rows === null ? failed ? (
        <div className="dn-empty" role="alert"><b>Tes conversations ne se sont pas chargées</b><button type="button" className="btn soft" onClick={onReload}>Réessayer</button></div>
      ) : <ConversationSkeleton /> : null}
      {rows && rows.length > 0 ? (
        <div className="dm-list casc" key={searching ? "recherche" : tab}>
          <SlideMark on={openId ?? undefined} tone="var(--raised)" />
          {rows.map((peer) => (
            <InboxRow key={peer.conv.id} peer={peer} me={me} standing={standing[peer.conv.id]} seen={seen[peer.other?.id ?? ""]} draft={readDraft(peer.conv.id)} typing={false}
              open={openId === peer.conv.id} onOpen={onOpen} onMenu={setMenu} />
          ))}
        </div>
      ) : null}
      {rows?.length === 0 && !(searching && (hits === null ? asked.length > 1 : hits.length > 0)) ? <InboxEmpty reason={searching ? "search" : tab} onNew={onNew} onAll={() => { setWords(""); setTab("all"); }} /> : null}

      {searching && asked.length > 1 ? (
        <section className="ms-hits" aria-live="polite">
          {hits === null ? <p className="lvs-note">Recherche dans les messages…</p> : hits.length > 0 ? (
            <>
              <h2>Dans les messages</h2>
              <ul>
                {hits.map((hit) => {
                  const peer = peers!.find((one) => one.conv.id === hit.place)!;
                  const part = excerpt(plainText(hit.text ?? "") || hit.media_name || "", asked);
                  return (
                    <li key={hit.id}>
                      <button type="button" onClick={() => onOpen(peer, hit.id)}>
                        <PeerAvatar peer={peer} px={36} />
                        <span><b>{titleOf(peer)}</b><small>{listTime(hit.created_at)}</small></span>
                        <p>{hit.author_id === me ? "Toi : " : isGroup(peer.conv) ? `${hit.author_name} : ` : ""}{part.before}<mark className="ms-hit">{part.hit}</mark>{part.after}</p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : null}
        </section>
      ) : null}
      {menu ? <RowMenu key={menu.conv.id} peer={menu} me={me} standing={standing[menu.conv.id]} onClose={() => setMenu(null)} onArrange={onArrange} onSeen={onSeen} onGone={onGone} /> : null}
    </div>
  );
}

/** Ranger une conversation sans l'ouvrir. */
function RowMenu({ peer, me, standing, onClose, onArrange, onSeen, onGone }: {
  peer: Peer; me: string; standing: Standing | undefined; onClose: () => void; onArrange: (id: string, values: Partial<Standing>) => Promise<string | null>; onSeen: (id: string) => void; onGone: (id: string) => void;
}) {
  const toast = useToast();
  const [view, setView] = useState<"tout" | "sons" | "sur">("tout");
  const id = peer.conv.id;
  const group = isGroup(peer.conv) && peer.conv.participants.includes(me);
  const archived = isArchived(standing?.archived_at, peer.conv.last_message_at);
  const unread = isUnread(standing);
  const set = async (values: Partial<Standing>, said: string) => {
    onClose();
    const error = await onArrange(id, values);
    toast(error ?? said, error ? "err" : "ok");
  };
  async function leave() {
    onClose();
    const error = group ? await removePerson(id, me) : await clearConversation(id, true);
    if (error) return toast(error, "err");
    toast(group ? "Tu as quitté le groupe" : "Conversation supprimée");
    onGone(id);
  }
  return (
    <Sheet open onClose={onClose} title={view === "sons" ? "Notifications" : view === "sur" ? (group ? "Quitter le groupe ?" : "Supprimer la conversation ?") : titleOf(peer)}>
      {view === "sons" ? <div className="fm"><MuteChoice until={standing?.muted_until ?? null} onPick={(until) => void set({ muted_until: until }, until ? "Conversation en sourdine" : "Son remis")} /></div> : view === "sur" ? (
        <div className="fm">
          <p>{group ? "Tu ne recevras plus ses messages. Il faudra une invitation pour revenir." : "Elle disparaît de ta liste avec ses messages. Elle revient si on t'écrit."}</p>
          <button type="button" className="ev-b ms-danger" onClick={() => void leave()}>{group ? "Quitter" : "Supprimer chez moi"}</button>
          <button type="button" className="ev-b" onClick={() => setView("tout")}>Annuler</button>
        </div>
      ) : (
        <div className="dm-acts">
          <button type="button" onClick={() => void set({ pinned_at: standing?.pinned_at ? null : new Date().toISOString() }, standing?.pinned_at ? "Conversation désépinglée" : "Conversation épinglée en haut")}><FxIcon name="pin" size={20} /> {standing?.pinned_at ? "Désépingler" : "Épingler en haut"}</button>
          {unread
            ? <button type="button" onClick={() => { onClose(); onSeen(id); void markConversationRead(id, me); }}><FxIcon name="checks" size={20} /> Marquer comme lue</button>
            : <button type="button" onClick={() => void set({ marked_unread: true }, "Marquée comme non lue")}><FxIcon name="msg" size={20} /> Marquer comme non lue</button>}
          <button type="button" onClick={() => setView("sons")}><FxIcon name={isMuted(standing?.muted_until) ? "bell" : "belloff"} size={20} /> {isMuted(standing?.muted_until) ? "Remettre le son" : "Mettre en sourdine"}</button>
          <button type="button" onClick={() => void set({ archived_at: archived ? null : new Date().toISOString() }, archived ? "Conversation remise dans la liste" : "Conversation archivée")}><FxIcon name="inbox" size={20} /> {archived ? "Sortir des archives" : "Archiver"}</button>
          <button type="button" className="dm-del" onClick={() => setView("sur")}><FxIcon name={group ? "logout" : "trash"} size={20} /> {group ? "Quitter le groupe" : "Supprimer"}</button>
        </div>
      )}
    </Sheet>
  );
}
