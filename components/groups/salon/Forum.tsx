"use client";

import { useEffect, useMemo, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { HouseArt } from "@/components/flamme/HouseArt";
import { FxIcon } from "@/components/flamme/FxIcon";
import { SlideMark } from "@/components/flamme/SlideMark";
import type { SalonApi } from "@/components/groups/salon/useSalon";
import type { ThreadsApi } from "@/components/groups/salon/useThreads";
import { deliverRow } from "@/components/groups/salon/useRoom";
import { CodePart } from "@/components/messages/MessageText";
import { focusOnMount } from "@/lib/focus-on-mount";
import { Sheet } from "@/components/Sheet";
import { Skeleton } from "@/components/Skeleton";
import { useToast } from "@/components/Toast";
import type { Person } from "@/lib/conversations";
import { fold } from "@/lib/fold";
import { waitText } from "@/lib/groups/roles";
import { citedIn, fetchRows, nameOfChannel, openThread, type RoomRow, type SalonChannel, type SalonThread } from "@/lib/groups/salon";
import { plainText } from "@/lib/message-format";
import { attachmentColumns, type MessageAttachment } from "@/lib/message-media";
import { messagePreview } from "@/lib/message-preview";
import { extractOf } from "@/lib/message-thread";
import { prepareFile, sortFiles } from "@/lib/message-upload";
import type { GroupMessage } from "@/lib/types";
import { listTime } from "@/lib/utils";

const SORTS = [
  { id: "actifs", label: "Actifs", keep: () => true },
  { id: "recents", label: "Récents", keep: () => true },
  { id: "attente", label: "Sans réponse", keep: (one: SalonThread) => one.replies === 0 && !one.closed },
] as const;
type Sort = (typeof SORTS)[number]["id"];

/** Un canal forum : un sujet par question. */
export function Forum({ salon, channel, threads, me, onBack, onOpen, onAbout, onMembers, membersOpen }: {
  salon: SalonApi; channel: SalonChannel; threads: ThreadsApi; me: Person;
  onBack: () => void; onOpen: (thread: string) => void; onAbout: (what: "canal" | "chercher") => void; onMembers: () => void; membersOpen: boolean;
}) {
  const [sort, setSort] = useState<Sort>("actifs");
  const [words, setWords] = useState("");
  const [asking, setAsking] = useState(false);
  const [roots, setRoots] = useState<Map<string, GroupMessage>>(new Map());
  const { list } = threads;
  const { read } = salon;
  useEffect(() => { read(channel.id); }, [channel.id, read]);

  const missing = useMemo(() => (list ?? []).filter((one) => !roots.has(one.id)).map((one) => one.id).join(","), [list, roots]);
  useEffect(() => {
    if (!missing) return;
    let alive = true;
    void fetchRows(missing.split(",")).then((rows) => { if (alive && rows.length > 0) setRoots((prev) => new Map([...prev, ...rows.map((one) => [one.id, one] as const)])); });
    return () => { alive = false; };
  }, [missing]);

  const needle = fold(words.trim());
  const rows = useMemo(() => {
    const rule = SORTS.find((one) => one.id === sort)!;
    const at = (one: SalonThread) => (sort === "actifs" ? one.last_at : one.created_at);
    return (list ?? []).filter((one) => rule.keep(one) && (!needle || fold(`${one.title} ${roots.get(one.id)?.text ?? ""}`).includes(needle)))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || (at(a) < at(b) ? 1 : -1));
  }, [list, needle, roots, sort]);
  const quiet = Boolean(salon.mine?.quiet_until && !salon.staff && new Date(salon.mine.quiet_until) > new Date());
  const write = salon.inside && !quiet;

  return (
    <>
      <div className="th">
        <button type="button" className="ib back" aria-label="Retour aux canaux" onClick={onBack}><FxIcon name="back" size={24} /></button>
        <button type="button" className="th-peer" aria-haspopup="dialog" aria-label={`Infos du canal ${nameOfChannel(channel)}`} onClick={() => onAbout("canal")}>
          <span className="gm-hash" aria-hidden="true"><FxIcon name="layers" size={20} /></span>
          <span className="who"><b><span>{nameOfChannel(channel)}</span></b><small>{channel.topic || "Un sujet par question"}</small></span>
        </button>
        <button type="button" className="ib" aria-label="Chercher dans le salon" onClick={() => onAbout("chercher")}><FxIcon name="search" size={20} /></button>
        <button type="button" className="ib" aria-label="Membres" aria-expanded={membersOpen} onClick={onMembers}><FxIcon name="users" size={20} /></button>
      </div>
      <div className="feed fo">
        <div className="fo-top">
          <label className="search fo-q"><FxIcon name="search" size={19} /><input value={words} placeholder="Chercher un sujet" aria-label="Chercher un sujet" onChange={(e) => setWords(e.target.value)} /></label>
          {write ? <button type="button" className="btn pri" onClick={() => setAsking(true)}><FxIcon name="edit" size={18} />Nouveau sujet</button> : null}
        </div>
        <div className="fo-t" role="tablist" aria-label="Ordre des sujets">
          <SlideMark on={sort} />
          {SORTS.map((one) => <button key={one.id} type="button" role="tab" aria-selected={sort === one.id} onClick={() => setSort(one.id)}>{one.label}</button>)}
        </div>
        {list === null ? <div role="status"><span className="sr-only">Chargement des sujets</span>{[0, 1, 2].map((i) => <Skeleton key={i} className="fo-wait" />)}</div> : rows.length === 0 ? (
          <div className="dn-empty">
            <HouseArt file={needle || sort === "attente" ? "loupe" : "coucou"} />
            <b>{needle ? "Aucun sujet ne correspond" : sort === "attente" ? "Tous les sujets ont une réponse" : "Pas encore de sujet"}</b>
            {!needle && sort !== "attente" && write ? <button type="button" className="btn soft" onClick={() => setAsking(true)}>Poser la première question</button> : null}
          </div>
        ) : (
          <ul className="fo-l casc">
            {rows.map((one) => {
              const root = roots.get(one.id);
              const author = salon.people.get(root?.author_id ?? one.created_by ?? "");
              const extract = root && !root.is_code ? extractOf(plainText(root.text || messagePreview(root)), 150) : "";
              return (
                <li key={one.id}>
                  <button type="button" className="fo-c" data-closed={one.closed || undefined} onClick={() => onOpen(one.id)}>
                    <Avatar name={author?.prenom ?? root?.author_name ?? "?"} handle={author?.pseudo} color={author?.color ?? root?.author_color} src={author?.photo} px={40} />
                    <span className="fo-m">
                      <span className="fo-b">{one.pinned ? <FxIcon name="pin" size={15} /> : null}{one.closed ? <FxIcon name="lock" size={15} /> : null}<b>{one.title}</b></span>
                      {extract && extract !== one.title ? <span className="fo-x">{extract}</span> : null}
                      <small>{author?.name ?? root?.author_name ?? "Ancien membre"}, {listTime(one.last_at)}</small>
                    </span>
                    {root?.media_type === "image" && root.media_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className="fo-i" src={root.media_url} alt="" loading="lazy" />
                    ) : null}
                    <span className="fo-n" data-none={one.replies === 0 || undefined} aria-label={`${one.replies} réponse${one.replies > 1 ? "s" : ""}`}><FxIcon name="msg" size={17} />{one.replies}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {asking ? <NewTopic salon={salon} channel={channel} me={me} known={list ?? []} onClose={() => setAsking(false)} onOpened={(one) => { threads.put(one); setAsking(false); onOpen(one.id); }} /> : null}
    </>
  );
}

/** Poser une question : un titre, ce qu'on a essayé, une image si besoin. */
function NewTopic({ salon, channel, me, known, onClose, onOpened }: { salon: SalonApi; channel: SalonChannel; me: Person; known: SalonThread[]; onClose: () => void; onOpened: (thread: SalonThread) => void }) {
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [code, setCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const asked = fold(title.trim()).split(/\s+/).filter((one) => one.length > 3);
  /** Une question proche a peut-être déjà sa réponse. */
  const near = asked.length === 0 ? [] : known.filter((one) => asked.filter((word) => fold(one.title).includes(word)).length >= Math.min(2, asked.length)).slice(0, 3);
  const ready = title.trim().length >= 2 && (text.trim().length > 0 || file !== null);
  async function go() {
    if (busy || !ready) return;
    setBusy(true);
    let attachment: MessageAttachment | undefined;
    if (file) {
      const done = await prepareFile(file, () => undefined);
      if (!done.attachment) { setBusy(false); return toast(done.error ?? "Ce fichier n'est pas parti", "err"); }
      attachment = done.attachment;
    }
    const row = {
      id: crypto.randomUUID(), group_id: salon.id, channel_id: channel.id, thread_id: null, author_id: me.id, author_name: salon.people.get(me.id)?.name ?? me.prenom, author_color: me.avatar_color,
      text: text.trim(), is_code: code, created_at: new Date().toISOString(), ...attachmentColumns(attachment), mentions: citedIn(text, salon.members ?? [], salon.roles).filter((id) => id !== me.id),
    } as RoomRow;
    const { row: sent, said, wait } = await deliverRow(row);
    if (!sent) { setBusy(false); return toast(wait !== undefined ? `Mode lent : tu pourras écrire dans ${waitText(wait)}` : said ?? "Ton sujet n'est pas parti, réessaie", "err"); }
    const { thread, error } = await openThread(salon.id, channel.id, sent.id, me.id, title.trim());
    setBusy(false);
    if (!thread) return toast(error ?? "Ton sujet n'est pas parti, réessaie", "err");
    onOpened(thread);
  }
  return (
    <Sheet open onClose={onClose} title="Nouveau sujet" footer={<button type="button" className="ev-cta" disabled={busy || !ready} onClick={() => void go()}>{busy ? "Envoi…" : "Publier"}</button>}>
      <div className="fm">
        <label>Ta question<input ref={focusOnMount} className="cx-in" value={title} maxLength={100} placeholder="Ma boucle ne s'arrête jamais" onChange={(e) => setTitle(e.target.value)} /></label>
        {near.length > 0 ? <section className="fo-near" aria-live="polite"><h3>Déjà posé ?</h3>{near.map((one) => <button key={one.id} type="button" onClick={() => onOpened(one)}><span>{one.title}</span><small>{one.replies} réponse{one.replies > 1 ? "s" : ""}</small></button>)}</section> : null}
        <label>{code ? "Ton code" : "Ce que tu as essayé"}<textarea className="cx-in" data-code={code || undefined} rows={6} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} /></label>
        {code && text.trim() ? <CodePart text={text} /> : null}
        <div className="pck">
          <button type="button" aria-pressed={code} onClick={() => setCode((on) => !on)}>C&apos;est du code</button>
          <label className="fo-file"><input type="file" className="sr-only" onChange={(e) => { const { kept, refused } = sortFiles([...(e.target.files ?? [])]); if (refused) toast(refused, "err"); setFile(kept[0] ?? null); e.target.value = ""; }} />{file ? file.name : "Joindre un fichier"}</label>
          {file ? <button type="button" onClick={() => setFile(null)}>Retirer</button> : null}
        </div>
      </div>
    </Sheet>
  );
}
