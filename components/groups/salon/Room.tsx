"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChatComposer } from "@/components/ChatComposer";
import { FxIcon } from "@/components/flamme/FxIcon";
import { SlowLine } from "@/components/groups/SlowLine";
import { NameThread, ThreadMenu } from "@/components/groups/salon/ThreadParts";
import { RoomActions } from "@/components/groups/salon/RoomActions";
import { RoomMessage, type RowActs } from "@/components/groups/salon/RoomMessage";
import { SalonForward } from "@/components/groups/salon/SalonForward";
import { deliverRow, useRoom } from "@/components/groups/salon/useRoom";
import type { Fellow, SalonApi } from "@/components/groups/salon/useSalon";
import type { ThreadsApi } from "@/components/groups/salon/useThreads";
import { MediaLightbox } from "@/components/MediaLightbox";
import { MessageAttachmentButtons } from "@/components/MessageAttachments";
import { NO_REACTIONS, NO_VOTES } from "@/components/messages/DmMessage";
import { EmojiSheet } from "@/components/messages/EmojiSheet";
import { ThreadSkeleton } from "@/components/messages/InboxParts";
import { MessageInfo, WhoReacted } from "@/components/messages/MessageInfo";
import { PollSheet } from "@/components/messages/PollSheet";
import { SendFiles } from "@/components/messages/SendFiles";
import { deliver } from "@/components/messages/useThread";
import { useWall } from "@/components/messages/useWall";
import { useWriter } from "@/components/messages/useWriter";
import { DownButton, SendingLine, useDrop, WritingLine } from "@/components/messages/WallParts";
import { useToast } from "@/components/Toast";
import { TypingLine } from "@/components/TypingDots";
import { useTyping } from "@/hooks/useTyping";
import type { Peer, Person } from "@/lib/conversations";
import { waitText } from "@/lib/groups/roles";
import { citedIn, fetchChannelReads, kindIcon, nameOfChannel, roleTag, salonAddress, type RoomRow, type SalonChannel, type SalonThread } from "@/lib/groups/salon";
import { draftMessage } from "@/lib/message-delivery";
import { plainText } from "@/lib/message-format";
import { attachmentColumns } from "@/lib/message-media";
import { pollText } from "@/lib/message-poll";
import { messagePreview } from "@/lib/message-preview";
import { dayHeading, dayStamp, extractOf, follows } from "@/lib/message-thread";
import { play } from "@/lib/sounds";
import { HOUSE_STICKERS, stickerById } from "@/lib/sticker-catalog";
import type { StickerRowView } from "@/lib/stickers";
import { clockTime } from "@/lib/utils";

const HELLO = HOUSE_STICKERS.find((sticker) => sticker.builtin === "coucou")?.id ?? HOUSE_STICKERS[0].id;
export const titleOfFellow = (one: Fellow | undefined, salon: Pick<SalonApi, "roles">): string =>
  !one ? "" : one.role === "owner" ? "Créateur" : one.role === "moderator" ? "Modérateur" : salon.roles.find((role) => role.id === one.roleId)?.name ?? "";
/** Une suite de lignes du même auteur ; un robot et son créateur ne se mêlent pas. */
const goesOn = (a: RoomRow | undefined, b: RoomRow): boolean => follows(a, b) && (a?.webhook_id ?? null) === (b.webhook_id ?? null) && a?.author_name === b.author_name && !b.reply_to_id;

const inSeconds = (seconds: number) => Date.now() + seconds * 1000;

export type Target = { channel?: string; thread?: string | null; message?: string | null };

/** Un canal ouvert, ou un de ses fils. Monté une fois par endroit (`key`). */
export function Room({ salon, channel, thread, threads, me, stickers, jumpTo, onBack, onGo, onPerson, onAbout, onMembers, membersOpen, onStickerAdded }: {
  salon: SalonApi;
  channel: SalonChannel;
  /** Le fil montré, ou `null` pour le canal. */
  thread: SalonThread | null;
  threads: ThreadsApi;
  me: Person;
  stickers: Map<string, StickerRowView>;
  /** Un sticker créé à l'instant doit être lisible dans la bulle avant même la réponse du serveur. */
  onStickerAdded?: (sticker: StickerRowView) => void;
  jumpTo: string | null;
  onBack: () => void;
  onGo: (to: Target) => void;
  onPerson: (id: string) => void;
  /** Les réglages et les listes du canal. */
  onAbout: (what: "canal" | "fils" | "epingles" | "chercher") => void;
  onMembers: () => void;
  membersOpen: boolean;
}) {
  const toast = useToast();
  const { people, rights, mine, members, roles, emojis } = salon;
  const [readAt] = useState(thread ? null : salon.board[channel.id]?.read_at ?? null);
  const forum = channel.kind === "forum";
  const room = useRoom({ salon: { id: salon.id, listen: salon.listen, watch: salon.watch, read: thread && !forum ? salon.readThread : salon.read }, channel: channel.id, thread: thread?.id ?? null, me: me.id, readAt });
  const { messages, reactions, votes, starred, pins, unread, post, forgetUnread } = room;
  const prefix = thread ? "gt-" : "gm-";
  const field = `${prefix}composer`;
  const name = nameOfChannel(channel);

  const quietUntil = mine?.quiet_until ? Date.parse(mine.quiet_until) : 0;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!quietUntil) return;
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, [quietUntil]);
  const silent = quietUntil > now && !salon.staff;
  const reader = channel.kind === "annonces" && !rights.has("annoncer");
  const shut = Boolean(thread?.closed) && !rights.has("effacer");
  const write = salon.inside && !silent && !reader && !shut;

  const others = useMemo(() => [...people.keys()].filter((id) => id !== me.id), [people, me.id]);
  const { peers: writing, notifyTyping, stopTyping } = useTyping(write ? `gc-typing-${thread?.id ?? channel.id}` : null, me.id, others);
  const names = useMemo(() => new Map([...people].map(([id, one]) => [id, one.name])), [people]);
  const persons = useMemo(() => new Map<string, Person>([...people].map(([id, one]) => [id, { ...one.row.user, prenom: one.name } as unknown as Person])), [people]);
  const typing = writing.map((one) => names.get(one.userId)).filter((one): one is string => Boolean(one));
  const citables = useMemo(() => [
    ...roles.map((one) => ({ id: one.id, prenom: one.name, pseudo: roleTag(one.name), kind: "role" as const })),
    ...[...people.values()].filter((one) => one.id !== me.id).map((one) => ({ id: one.id, prenom: one.name, pseudo: one.pseudo, avatar_color: one.color, avatar_url: one.photo })),
  ], [people, roles, me.id]);

  const [acting, setActing] = useState<RoomRow | null>(null);
  const [emojiFor, setEmojiFor] = useState<string | null>(null);
  const [whoFor, setWhoFor] = useState<string | null>(null);
  const [infoFor, setInfoFor] = useState<{ message: RoomRow; marks: Record<string, string | null> } | null>(null);
  const [forwarding, setForwarding] = useState<RoomRow | null>(null);
  const [naming, setNaming] = useState<RoomRow | null>(null);
  const [polling, setPolling] = useState(false);
  const [menu, setMenu] = useState(false);
  const [viewing, setViewing] = useState<RoomRow | null>(null);

  const { wall, bottom, below, down, show, onScroll } = useWall({ messages, me: me.id, jumpTo, more: room.more, older: room.older, reach: room.reach, prefix });

  /* ── Le mode lent ── */
  const lent = channel.slow_s > 0 && !rights.has("effacer") && !salon.staff;
  const [until, setUntil] = useState(0);
  const [held, setHeld] = useState(false);
  const onHeld = useCallback((next: boolean) => setHeld(next), []);

  const draft = (text: string, more: Partial<RoomRow>): RoomRow => ({
    id: crypto.randomUUID(), group_id: salon.id, channel_id: channel.id, thread_id: thread?.id ?? null, author_id: me.id, author_name: people.get(me.id)?.name ?? me.prenom, author_color: me.avatar_color,
    text, is_code: false, created_at: new Date().toISOString(), deliveryStatus: "sending", ...more,
  } as RoomRow);
  const launch = async (row: RoomRow): Promise<boolean> => {
    stopTyping();
    forgetUnread();
    const { ok, wait } = await post(row);
    if (wait !== undefined) {
      setUntil(inSeconds(wait));
      pen.giveBack(row.text);
    } else if (ok && lent) setUntil(inSeconds(channel.slow_s));
    return ok;
  };
  const pen = useWriter<RoomRow>({
    place: `salon:${channel.id}${thread ? `:${thread.id}` : ""}`, field, open: write && !held,
    onEdit: (message, text, code) => void room.edit(message, text, code, citedIn(text, members ?? [], roles).filter((id) => id !== me.id)),
    onPost: async ({ text, attachment, code, replyTo }) => {
      await launch(draft(text, { ...attachmentColumns(attachment), is_code: code, reply_to_id: replyTo?.id ?? null, mentions: citedIn(text, members ?? [], roles).filter((id) => id !== me.id) }));
    },
  });
  const drop = useDrop(write && !held, pen.take);

  async function forward(message: RoomRow, channels: SalonChannel[], peers: Peer[]) {
    const { thread_id: _t, reply_to_id: _r, poll: _p, mentions: _m, ...kept } = message;
    const sent = await Promise.all([
      ...channels.map((one) => deliverRow({ ...draft(message.text, kept), id: crypto.randomUUID(), author_id: me.id, author_name: me.prenom, webhook_id: null, event: "", created_at: new Date().toISOString(), channel_id: one.id, thread_id: null, reply_to_id: null, forwarded: true, mentions: [] }).then((res) => Boolean(res.row))),
      ...peers.map((one) => deliver({
        ...draftMessage(one.conv.id, me, message.text), is_code: message.is_code, gif_url: message.gif_url, gif_alt: message.gif_alt, sticker_id: message.sticker_id, media_url: message.media_url, media_type: message.media_type,
        media_waveform: message.media_waveform, media_duration_ms: message.media_duration_ms, media_name: message.media_name, media_size: message.media_size, forwarded: true,
      }).then((res) => Boolean(res.row || res.status === "queued"))),
    ]);
    const passed = sent.filter(Boolean).length;
    if (passed === sent.length) toast(passed > 1 ? `Transféré à ${passed} endroits` : "Transféré");
    else toast(passed === 0 ? "Le transfert n'est pas passé, réessaie" : `Transféré à ${passed} endroits sur ${sent.length}`, "err");
  }

  /* ── Ce que les lignes demandent. L'objet ne change jamais. ── */
  const openThreadOf = (message: RoomRow) => (threads.byId.has(message.id) ? onGo({ thread: message.id }) : setNaming(message));
  const latest = useRef({ room, show, reply: pen.reply, onPerson, openThreadOf });
  useEffect(() => { latest.current = { room, show, reply: pen.reply, onPerson, openThreadOf }; });
  const [act] = useState<RowActs>(() => ({
    open: setActing,
    reply: (message) => latest.current.reply(message),
    react: (id, emoji) => void latest.current.room.react(id, emoji),
    emoji: setEmojiFor,
    who: setWhoFor,
    retry: (id) => latest.current.room.retry(id),
    vote: (message, choice, on) => void latest.current.room.vote(message, choice, on),
    endPoll: (id) => void latest.current.room.endPoll(id),
    view: (id) => setViewing([latest.current.room.root, ...(latest.current.room.messages ?? [])].find((one) => one?.id === id) ?? null),
    jump: (id) => void latest.current.show(id),
    person: (id) => latest.current.onPerson(id),
    thread: (message) => latest.current.openThreadOf(message),
  }));

  const byId = useMemo(() => new Map([...(room.root ? [room.root] : []), ...(messages ?? [])].map((one) => [one.id, one as RoomRow])), [messages, room.root]);
  const photos = useMemo(() => [...byId.values()].filter((one) => one.media_url && (one.media_type === "image" || one.media_type === "video")), [byId]);
  const written = pen.editing ?? pen.replyTo;
  const place = viewing ? photos.findIndex((one) => one.id === viewing.id) : -1;

  const line = (m: RoomRow, first: boolean) => {
    const parent = m.reply_to_id ? byId.get(m.reply_to_id) ?? null : undefined;
    const fellow = people.get(m.author_id);
    return (
      <RoomMessage
        prefix={prefix} message={m} me={me} fellow={m.webhook_id ? undefined : fellow} title={titleOfFellow(fellow, salon)} first={first} parent={parent} parentFellow={parent ? people.get(parent.author_id) : undefined}
        sticker={stickerById(stickers, m.sticker_id)} thread={thread ? undefined : threads.byId.get(m.id)} starred={starred.has(m.id)} pinned={pins.includes(m.id)}
        cited={(m.author_id !== me.id || Boolean(m.webhook_id)) && Boolean(m.mentions?.includes(me.id) || (parent && parent.author_id === me.id && !parent.webhook_id))}
        reactions={reactions[m.id] ?? NO_REACTIONS} votes={votes[m.id] ?? NO_VOTES} names={names} found="" write={write} act={act}
      />
    );
  };

  return (
    <>
      <div className="th">
        <button type="button" className={`ib${thread ? "" : " back"}`} aria-label={thread ? "Fermer le fil" : "Retour aux canaux"} onClick={onBack}><FxIcon name={thread && !forum ? "x" : "back"} size={thread && !forum ? 21 : 24} /></button>
        <button type="button" className="th-peer" aria-haspopup="dialog" aria-label={thread ? `Réglages du fil ${thread.title}` : `Infos du canal ${name}`} onClick={() => (thread ? setMenu(true) : onAbout("canal"))}>
          <span className="gm-hash" aria-hidden="true"><FxIcon name={thread ? "fork" : kindIcon(channel)} size={20} /></span>
          <span className="who"><b><span>{thread ? thread.title : name}</span>{thread?.closed ? <FxIcon name="lock" size={14} /> : null}</b><small>{thread ? `${forum ? "Sujet de" : "Fil de"} ${name}` : channel.topic || (channel.kind === "annonces" ? "Annonces" : "Canal de texte")}</small></span>
        </button>
        {thread ? <button type="button" className="ib" aria-label="Réglages du fil" aria-haspopup="dialog" onClick={() => setMenu(true)}><FxIcon name="more" size={20} /></button> : (
          <>
            {pins.length > 0 ? <button type="button" className="ib sal-desk" aria-label={`Messages épinglés, ${pins.length}`} onClick={() => onAbout("epingles")}><FxIcon name="pin" size={20} /></button> : null}
            {threads.list?.length ? <button type="button" className="ib sal-desk" aria-label={`Fils, ${threads.list.length}`} onClick={() => onAbout("fils")}><FxIcon name="fork" size={20} /></button> : null}
            <button type="button" className="ib" aria-label="Chercher dans le salon" onClick={() => onAbout("chercher")}><FxIcon name="search" size={20} /></button>
            <button type="button" className="ib" aria-label="Membres" aria-expanded={membersOpen} onClick={onMembers}><FxIcon name="users" size={20} /></button>
          </>
        )}
      </div>

      <div className="feed dm-wall gm-wall" ref={wall} onScroll={(e) => onScroll(e.currentTarget)} {...drop}>
        <div className="ms-rows">
          {messages === null ? room.failed ? (
            <div className="dn-empty" role="alert"><b>Le canal ne s&apos;est pas chargé</b><button type="button" className="btn soft" onClick={() => void room.reload()}>Réessayer</button></div>
          ) : <ThreadSkeleton /> : room.more ? <p className="ms-older" role="status">Messages plus anciens…</p> : thread ? (
            <div className="gm-root">{room.root ? line(room.root, true) : <p className="lvs-note">Le message qui a ouvert ce fil n&apos;est plus là.</p>}
              <p className="gm-count">{thread.replies === 0 ? "Aucune réponse pour l'instant" : `${thread.replies} réponse${thread.replies > 1 ? "s" : ""}`}</p></div>
          ) : (
            <div className="gm-intro">
              <span className="gm-hash" aria-hidden="true"><FxIcon name={kindIcon(channel)} size={30} /></span>
              <h2 className="disp">{name}</h2>
              <p>{channel.topic || "C'est le début du canal."}</p>
              {channel.is_private ? <p className="gm-lock"><FxIcon name="lock" size={15} />Seules les personnes choisies voient ce canal.</p> : null}
            </div>
          )}
          {messages?.map((m, i) => {
            const before = messages[i - 1];
            const day = !before || dayStamp(before.created_at) !== dayStamp(m.created_at);
            const cut = unread?.id === m.id;
            const who = names.get(m.author_id) ?? m.author_name;
            return (
              <Fragment key={m.id}>
                {day && !(thread && i === 0) ? <div className="day">{dayHeading(m.created_at)}</div> : null}
                {cut ? <div className="ms-new"><span>{unread.count} nouveau{unread.count > 1 ? "x" : ""} message{unread.count > 1 ? "s" : ""}</span></div> : null}
                {m.event === "rejoint" ? (
                  <p className="gm-event" id={`${prefix}${m.id}`}><FxIcon name="hand" size={17} /><span><button type="button" onClick={() => onPerson(m.author_id)}>{who}</button> vient d&apos;entrer dans le salon.</span><time dateTime={m.created_at}>{clockTime(m.created_at)}</time>
                    {m.author_id !== me.id && write && people.has(m.author_id) && stickers.has(HELLO) ? <button type="button" className="gm-hi" onClick={() => void launch(draft("", { sticker_id: HELLO, reply_to_id: m.id }))}>Dire bonjour</button> : null}</p>
                ) : m.event === "epingle" ? (
                  <p className="gm-event" id={`${prefix}${m.id}`}><FxIcon name="pin" size={17} /><span>{who} a épinglé <button type="button" onClick={() => m.reply_to_id && void show(m.reply_to_id)}>un message</button>.</span><time dateTime={m.created_at}>{clockTime(m.created_at)}</time></p>
                ) : line(m, day || cut || !goesOn(before, m))}
              </Fragment>
            );
          })}
          <TypingLine names={typing} />
        </div>
      </div>

      <div className="compo gm-compo">
        {bottom ? null : <DownButton below={below} onDown={() => down(true)} />}
        {pen.sending ? <SendingLine sending={pen.sending} /> : written ? (
          <WritingLine editing={Boolean(pen.editing)} title={pen.editing ? "Tu modifies" : written.author_id === me.id && !written.webhook_id ? "Réponse à toi" : `Réponse à ${written.webhook_id ? written.author_name : names.get(written.author_id) ?? written.author_name}`}
            extract={extractOf(plainText(messagePreview(written))) || "Pièce jointe"} onCancel={pen.cancel} />
        ) : null}
        {write && lent ? <SlowLine seconds={channel.slow_s} until={until} onHeld={onHeld} /> : null}
        {write ? (
          <ChatComposer
            id={field} value={pen.field} resetKey={pen.reset} people={citables} emojis={emojis} held={held && !pen.editing}
            onValueChange={pen.change} onSend={() => void pen.send()} onTyping={notifyTyping} onFiles={pen.take}
            onEditLast={() => {
              const last = messages?.findLast((one) => one.author_id === me.id && !one.webhook_id && one.text && !one.poll && !one.event && !one.deliveryStatus);
              if (last) pen.edit(last);
            }}
            onEscape={written ? pen.cancel : undefined}
            attachments={<MessageAttachmentButtons disabled={held || Boolean(pen.sending) || Boolean(pen.editing)} onGif={(gif) => void pen.send({ kind: "gif", gif })} onSticker={(one) => { onStickerAdded?.(one); void pen.send({ kind: "sticker", stickerId: one.id }); }} onFiles={pen.take} onPoll={() => setPolling(true)} />}
            onVoice={pen.editing || pen.sending || held ? undefined : pen.sendVoice} code={pen.code} onToggleCode={pen.toggleCode}
            placeholder={pen.editing ? "Corriger…" : pen.code ? "Code…" : thread ? "Répondre…" : `Écrire dans ${name}…`}
          />
        ) : <p className="ms-closed">{!salon.inside ? "Entre dans le salon pour écrire." : silent ? `L'équipe t'a coupé la parole encore ${waitText(Math.max(60, Math.ceil((quietUntil - now) / 60_000) * 60))}.` : shut ? "Ce fil est fermé." : "Seule l'équipe écrit dans ce canal."}</p>}
      </div>

      {acting ? (
        <RoomActions message={acting} me={me.id} starred={starred.has(acting.id)} pinned={pins.includes(acting.id)} threaded={!thread && threads.byId.has(acting.id)} mineReaction={new Set((reactions[acting.id] ?? []).filter((one) => one.mine).map((one) => one.emoji))}
          may={{ write, thread: write && !thread && !forum && !acting.thread_id, pin: rights.has("epingler"), erase: rights.has("effacer") }} onClose={() => setActing(null)} onReact={(emoji) => void room.react(acting.id, emoji)} onMoreEmojis={() => setEmojiFor(acting.id)}
          on={{
            reply: () => act.reply(acting), thread: () => openThreadOf(acting), forward: () => setForwarding(acting), edit: () => pen.edit(acting), pin: () => void room.pin(acting.id), star: () => void room.star(acting.id),
            copy: () => void navigator.clipboard.writeText(acting.text).then(() => toast("Texte copié"), () => toast("Le texte n'a pas pu être copié", "err")),
            link: () => void navigator.clipboard.writeText(`${window.location.origin}${salonAddress(salon.id, channel.slug, thread?.id, acting.id)}`).then(() => toast("Lien copié"), () => toast("Le lien n'a pas pu être copié", "err")),
            later: () => void room.readLater(acting.id).then((ok) => { if (ok) { onBack(); void salon.reloadBoard(); } }),
            info: () => { const message = acting; void fetchChannelReads(channel.id).then((marks) => setInfoFor({ message, marks })); },
            remove: () => void room.remove(acting.id).then((ok) => { if (ok && thread?.id === acting.id) onBack(); }),
          }} />
      ) : null}
      <EmojiSheet open={emojiFor !== null} onClose={() => setEmojiFor(null)} onPick={(emoji) => { if (emojiFor) void room.react(emojiFor, emoji); }} extra={emojis.length > 0 ? { label: "Emojis du salon", emojis } : undefined} />
      {whoFor ? <WhoReacted reactions={reactions[whoFor] ?? []} people={persons} me={me.id} onMine={(emoji) => void room.react(whoFor, emoji)} onClose={() => setWhoFor(null)} /> : null}
      {infoFor ? <MessageInfo message={infoFor.message as never} people={[...persons.values()].filter((one) => one.id !== me.id && one.id in infoFor.marks)} marks={infoFor.marks} onClose={() => setInfoFor(null)} /> : null}
      {forwarding ? <SalonForward message={forwarding} me={me.id} channels={salon.channels ?? []} onClose={() => setForwarding(null)} onSend={(to, talks) => void forward(forwarding, to, talks)} /> : null}
      {naming ? <NameThread group={salon.id} channel={channel.id} me={me.id} message={naming} onClose={() => setNaming(null)} onOpened={(one) => { threads.put(one); setNaming(null); onGo({ thread: one.id }); }} /> : null}
      {thread && menu ? <ThreadMenu thread={thread} forum={forum} address={salonAddress(salon.id, channel.slug, thread.id)} may={{ change: thread.created_by === me.id || rights.has("effacer"), pin: rights.has("epingler") }} onClose={() => setMenu(false)} onChanged={(values) => threads.put({ ...thread, ...values })} /> : null}
      <PollSheet open={polling} onClose={() => setPolling(false)} onSend={(poll) => { play("envoi"); void launch(draft(pollText(poll), { poll: poll.many ? "plusieurs" : "un" })); }} />
      <SendFiles files={pen.files} onChange={pen.setFiles} onSend={(caption) => void pen.sendFiles(pen.files, caption)} to={thread ? thread.title : name} />
      <MediaLightbox image={viewing?.media_url ? { src: viewing.media_url, alt: `Envoyé par ${viewing.author_name}`, caption: viewing.text || viewing.author_name, video: viewing.media_type === "video" } : null}
        onClose={() => setViewing(null)} place={place >= 0 && photos.length > 1 ? `${place + 1} sur ${photos.length}` : undefined}
        onMove={place >= 0 && photos.length > 1 ? (by) => setViewing(photos[(place + by + photos.length) % photos.length]) : undefined} />
    </>
  );
}
