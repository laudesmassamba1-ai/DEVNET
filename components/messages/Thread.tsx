"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { CallButtons, participantsFromUsers } from "@/components/calls/CallButtons";
import { ChatComposer } from "@/components/ChatComposer";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Swap } from "@/components/flamme/Swap";
import { MediaLightbox } from "@/components/MediaLightbox";
import { MessageAttachmentButtons } from "@/components/MessageAttachments";
import { DmActions, DmMessage, NO_REACTIONS, NO_VOTES, type BubbleActs } from "@/components/messages/DmMessage";
import { EmojiSheet } from "@/components/messages/EmojiSheet";
import { ForwardSheet } from "@/components/messages/ForwardSheet";
import { ThreadSkeleton } from "@/components/messages/InboxParts";
import { MessageInfo, WhoReacted } from "@/components/messages/MessageInfo";
import { PeerAvatar } from "@/components/messages/PeerAvatar";
import { PollSheet } from "@/components/messages/PollSheet";
import { SendFiles } from "@/components/messages/SendFiles";
import { TalkInfo } from "@/components/messages/TalkInfo";
import { useThread } from "@/components/messages/useThread";
import { useWall } from "@/components/messages/useWall";
import { useWriter } from "@/components/messages/useWriter";
import { DownButton, LookBar, SendingLine, useDrop, WritingLine, type Look } from "@/components/messages/WallParts";
import { useToast } from "@/components/Toast";
import { TypingLine } from "@/components/TypingDots";
import { useTyping } from "@/hooks/useTyping";
import { api } from "@/lib/api/client";
import { isAdminOf, isGroup, mayEditIn, mayWriteIn, titleOf, type Peer, type Person } from "@/lib/conversations";
import type { Standing } from "@/lib/inbox";
import { createForwardedMessage, draftMessage, type MessageRow } from "@/lib/message-delivery";
import { durationLabel, eventLine } from "@/lib/message-events";
import { plainText } from "@/lib/message-format";
import { pollText, type MessagePollDraft } from "@/lib/message-poll";
import { messagePreview } from "@/lib/message-preview";
import { dayHeading, dayStamp, extractOf, follows, mentionsIn } from "@/lib/message-thread";
import { isOnline, seenLabel, type Seen } from "@/lib/privacy";
import { receiptFor } from "@/lib/reads";
import { play } from "@/lib/sounds";
import { HOUSE_STICKERS, stickerById } from "@/lib/sticker-catalog";
import type { StickerRowView } from "@/lib/stickers";
import type { UserLite } from "@/lib/types";


/** Le sticker maison qui part avec « Dire bonjour ». */
const HELLO = HOUSE_STICKERS.find((sticker) => sticker.builtin === "coucou")?.id ?? HOUSE_STICKERS[0].id;

/** Une conversation ouverte. Montée une fois par conversation (`key`). */
export function Thread({ peer, me, peers, standing, seen, stickers, jumpTo, onBack, onRead, onArrange, onPerson, onGroupWith, onChanged, onLeft, onStickerAdded }: {
  peer: Peer;
  me: Person;
  peers: Peer[];
  standing: Standing | undefined;
  seen: Seen;
  stickers: Map<string, StickerRowView>;
  /** Un sticker créé à l'instant doit être lisible dans la bulle avant même la réponse du serveur. */
  onStickerAdded?: (sticker: StickerRowView) => void;
  /** Un message à montrer en arrivant : résultat de recherche. */
  jumpTo: string | null;
  onBack: () => void;
  onRead: (id: string) => void;
  onArrange: (id: string, values: Partial<Standing>) => Promise<string | null>;
  onPerson: (person: UserLite) => void;
  onGroupWith: (person: UserLite) => void;
  onChanged: () => void;
  onLeft: () => void;
}) {
  const toast = useToast();
  const { conv } = peer;
  const id = conv.id;
  const group = isGroup(conv);
  const title = titleOf(peer);
  const admin = isAdminOf(conv, me.id);
  const alone = !group && !peer.other;
  const write = mayWriteIn(conv, me.id) && !alone;
  const [readAt] = useState(standing?.read_at ?? null);
  const thread = useThread({ conv, me, readAt, onRead });
  const { messages, reactions, votes, starred, pins, marks, unread, post } = thread;
  const { peers: writing, notifyTyping, stopTyping } = useTyping(`dm-typing-${id}`, me.id, conv.participants);

  const [acting, setActing] = useState<MessageRow | null>(null);
  const [emojiFor, setEmojiFor] = useState<string | null>(null);
  const [whoFor, setWhoFor] = useState<string | null>(null);
  const [infoFor, setInfoFor] = useState<MessageRow | null>(null);
  const [forwarding, setForwarding] = useState<MessageRow[]>([]);
  const [chosen, setChosen] = useState<Set<string> | null>(null);
  const [polling, setPolling] = useState(false);
  const [about, setAbout] = useState(false);
  const [viewing, setViewing] = useState<MessageRow | null>(null);
  const [pinAt, setPinAt] = useState(0);
  const [look, setLook] = useState<Look | null>(null);

  const people = useMemo(() => new Map([...peer.people, me].map((one) => [one.id, one])), [peer.people, me]);
  const names = useMemo(() => new Map([...people].map(([key, one]) => [key, one.prenom])), [people]);
  const typingNames = writing.map((one) => names.get(one.userId)).filter((one): one is string => Boolean(one));

  const { wall, bottom, below, down, show, onScroll } = useWall({ messages, me: me.id, jumpTo, more: thread.more, older: thread.older, reach: thread.reach, prefix: "dm-msg-" });
  const { forgetUnread } = thread;
  const pen = useWriter<MessageRow>({
    place: id, field: "dm-composer", open: write,
    refuse: (files) => (peer.other?.dm_media === false && files.some((file) => /^(image|video|audio)\//.test(file.type)) ? `${title} n'accepte pas les photos, vidéos et notes vocales.` : null),
    onEdit: (message, text, code) => void thread.edit(message, text, code),
    onPost: async ({ text, attachment, code, replyTo }) => {
      stopTyping();
      forgetUnread();
      const message = draftMessage(id, me, text, attachment, { reply_to_id: replyTo?.id ?? null, is_code: code, mentions: mentionsIn(text, peer.people) });
      if (await post(message)) onChanged();
    },
  });
  const drop = useDrop(write, pen.take);
  const sendPoll = (poll: MessagePollDraft) => {
    play("envoi");
    void post(draftMessage(id, me, pollText(poll), undefined, { poll: poll.many ? "plusieurs" : "un" })).then((ok) => { if (ok) onChanged(); });
  };
  async function forward(list: MessageRow[], to: Peer[]) {
    setChosen(null);
    const sorted = [...list].sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
    const results: boolean[] = [];
    for (const target of to) {
      for (const [i, one] of sorted.entries()) {
        results.push(await post(createForwardedMessage(one, target.conv.id, { id: me.id, name: me.prenom }, crypto.randomUUID(), new Date(Date.now() + i).toISOString())));
      }
    }
    if (results.every(Boolean)) toast(to.length > 1 ? `Transféré à ${to.length} conversations` : `Transféré à ${titleOf(to[0])}`);
    onChanged();
  }
  const copy = (list: MessageRow[]) => {
    const body = list.filter((one) => one.text).map((one) => (list.length > 1 ? `${one.author_name} : ${one.text}` : one.text)).join("\n");
    if (!body) return toast("Il n'y a pas de texte à copier", "err");
    void navigator.clipboard.writeText(body).then(() => toast(list.length > 1 ? "Messages copiés" : "Texte copié"), () => toast("Le texte n'a pas pu être copié", "err"));
  };

  /* ── Ce que les bulles demandent. L'objet ne change jamais. ── */
  const latest = useRef({ thread, show, reply: pen.reply, messages });
  useEffect(() => { latest.current = { thread, show, reply: pen.reply, messages }; });
  const [act] = useState<BubbleActs>(() => ({
    open: setActing,
    reply: (message) => latest.current.reply(message),
    react: (one, emoji) => void latest.current.thread.react(one, emoji),
    who: (message) => setWhoFor(message.id),
    retry: (one) => latest.current.thread.retry(one),
    vote: (message, choice, on) => void latest.current.thread.vote(message, choice, on),
    endPoll: (one) => void latest.current.thread.endPoll(one),
    view: (one) => setViewing(latest.current.messages?.find((row) => row.id === one) ?? null),
    jump: (one) => void latest.current.show(one),
    select: (one) => setChosen((prev) => {
      const next = new Set(prev);
      if (!next.delete(one)) next.add(one);
      return next;
    }),
  }));

  /* ── Stories citées ── */
  const [stories, setStories] = useState<Record<string, { caption: string } | null>>({});
  const missing = useMemo(() => [...new Set((messages ?? []).flatMap((one) => (one.story_id && !(one.story_id in stories) ? [one.story_id] : [])))].join(","), [messages, stories]);
  useEffect(() => {
    if (!missing) return;
    let alive = true;
    const wanted = missing.split(",");
    void api.from("stories").select("id, caption").in("id", wanted).then(({ data }) => {
      if (!alive) return;
      const known = new Map(((data as { id: string; caption: string | null }[] | null) ?? []).map((one) => [one.id, { caption: one.caption ?? "" }]));
      setStories((prev) => ({ ...prev, ...Object.fromEntries(wanted.map((one) => [one, known.get(one) ?? null])) }));
    });
    return () => { alive = false; };
  }, [missing]);

  const words = look?.words.trim() ?? "";
  const written = pen.editing ?? pen.replyTo;
  const byId = useMemo(() => new Map((messages ?? []).map((one) => [one.id, one])), [messages]);
  const photos = useMemo(() => (messages ?? []).filter((one) => one.media_url && !one.deleted_at && (one.media_type === "image" || one.media_type === "video")), [messages]);
  const pinned = pins.map((one) => byId.get(one)).filter((one): one is MessageRow => Boolean(one && !one.deleted_at));
  const pin = pinned.length > 0 ? pinned[pinAt % pinned.length] : null;
  const selection = chosen ? (messages ?? []).filter((one) => chosen.has(one.id)) : [];
  const under = typingNames.length > 0 ? (group ? `${typingNames[0]} écrit…` : "écrit…")
    : group ? peer.people.map((one) => one.prenom).join(", ") || "Toi seul" : seenLabel(seen[peer.other?.id ?? ""]) ?? (peer.other ? `@${peer.other.pseudo}` : "Ce compte n'existe plus");
  const place = viewing ? photos.findIndex((one) => one.id === viewing.id) : -1;
  const readers = Object.keys(marks).filter((one) => one !== me.id);

  return (
    <>
      {chosen ? (
        <div className="th ms-bar">
          <button type="button" className="ib" aria-label="Arrêter la sélection" onClick={() => setChosen(null)}><FxIcon name="x" size={22} /></button>
          <b aria-live="polite"><Swap>{chosen.size}</Swap> sélectionné{chosen.size > 1 ? "s" : ""}</b>
          <button type="button" className="ib" aria-label="Copier" disabled={chosen.size === 0} onClick={() => { copy(selection); setChosen(null); }}><FxIcon name="copy" size={20} /></button>
          <button type="button" className="ib" aria-label="Transférer" disabled={chosen.size === 0} onClick={() => setForwarding(selection)}><FxIcon name="share" size={20} /></button>
          <button type="button" className="ib" aria-label="Supprimer chez moi" disabled={chosen.size === 0} onClick={() => { void thread.remove([...chosen], false); setChosen(null); }}><FxIcon name="trash" size={20} /></button>
        </div>
      ) : look ? (
        <LookBar look={look} onLook={setLook} ask={{ where: "prive", place: id }} label="Chercher dans la conversation" onShow={(hit) => void show(hit.id)} />
      ) : (
        <div className="th">
          <button type="button" className="ib back" aria-label="Retour aux conversations" onClick={onBack}><FxIcon name="back" size={24} /></button>
          <button type="button" className="th-peer" aria-label={`Infos de ${title}`} aria-haspopup="dialog" onClick={() => setAbout(true)}>
            <PeerAvatar peer={peer} px={42} seen={seen[peer.other?.id ?? ""]} />
            <span className="who">
              <b><span>{title}</span>{durationLabel(conv.ttl_s) ? <FxIcon name="timer" size={14} /> : null}</b>
              <small className={typingNames.length > 0 ? "typ" : undefined} data-on={!group && isOnline(seen[peer.other?.id ?? ""])}>{under}</small>
            </span>
          </button>
          {alone || (group && peer.people.length === 0) ? null : (
            <CallButtons scope={group ? "prive" : "direct"} contextId={group ? id : peer.other!.id} title={title} participants={participantsFromUsers(peer.people)} />
          )}
          <button type="button" className="ib ms-desk" aria-label="Chercher dans la conversation" onClick={() => setLook({ words: "", hits: null, at: 0 })}><FxIcon name="search" size={20} /></button>
          <button type="button" className="ib" aria-label="Infos et réglages" aria-haspopup="dialog" onClick={() => setAbout(true)}><FxIcon name="more" size={20} /></button>
        </div>
      )}

      {pin ? (
        <div className="dm-pin">
          <FxIcon name="pin" size={18} />
          <button type="button" className="dm-pin__go" onClick={() => { void show(pin.id); setPinAt((n) => (n + 1) % pinned.length); }}>
            <b>{pinned.length > 1 ? `Épinglé ${(pinAt % pinned.length) + 1} sur ${pinned.length}` : "Épinglé"}</b> {extractOf(plainText(messagePreview(pin))) || "Pièce jointe"}
          </button>
          {mayEditIn(conv, me.id) ? <button type="button" className="ib" aria-label="Désépingler" onClick={() => void thread.pin(pin.id, false)}><FxIcon name="x" size={18} /></button> : null}
        </div>
      ) : null}

      <div className="feed dm-wall" ref={wall} onScroll={(e) => onScroll(e.currentTarget)} {...drop}>
        <div className="ms-rows">
          {messages === null ? thread.failed ? (
            <div className="dn-empty" role="alert"><b>La conversation ne s&apos;est pas chargée</b><button type="button" className="btn soft" onClick={() => void thread.reload()}>Réessayer</button></div>
          ) : <ThreadSkeleton /> : thread.more ? <p className="ms-older" role="status">Messages plus anciens…</p> : (
            <div className="dm-intro">
              <PeerAvatar peer={peer} px={84} />
              <b>{title}</b>
              {group ? <span className="ms-sub">{conv.about || `${conv.participants.length} personnes`}</span> : peer.other ? <button type="button" className="dm-link" onClick={() => setAbout(true)}>@{peer.other.pseudo}</button> : null}
              {messages.length === 0 && write && stickers.has(HELLO) ? <button type="button" className="btn pri" onClick={() => void pen.send({ kind: "sticker", stickerId: HELLO })}><FxIcon name="smile" size={18} />Dire bonjour</button> : null}
            </div>
          )}
          {messages?.map((m, i) => {
            const before = messages[i - 1];
            const day = !before || dayStamp(before.created_at) !== dayStamp(m.created_at);
            const cut = unread?.id === m.id;
            const mine = m.author_id === me.id;
            return (
              <Fragment key={m.id}>
                {day ? <div className="day">{dayHeading(m.created_at)}</div> : null}
                {cut ? <div className="ms-new"><span>{unread.count} nouveau{unread.count > 1 ? "x" : ""} message{unread.count > 1 ? "s" : ""}</span></div> : null}
                {m.event ? <p className="ms-event" id={`dm-msg-${m.id}`}>{eventLine(m, names, me.id)}</p> : (
                  <DmMessage
                    message={m} me={me} mine={mine} author={group ? people.get(m.author_id) ?? null : undefined}
                    parent={m.reply_to_id ? byId.get(m.reply_to_id) ?? null : undefined} sticker={stickerById(stickers, m.sticker_id)}
                    story={m.story_id ? stories[m.story_id] ?? null : undefined}
                    receipt={!mine ? null : group ? (readers.length > 0 && readers.every((one) => marks[one] && Date.parse(marks[one]!) >= Date.parse(m.created_at)) ? "lu" : "envoye") : receiptFor(m.created_at, marks, me.id).state}
                    latest={i === messages.length - 1} starred={starred.has(m.id)} pinned={pins.includes(m.id)}
                    reactions={reactions[m.id] ?? NO_REACTIONS} votes={votes[m.id] ?? NO_VOTES} names={names}
                    first={day || cut || !follows(before, m)} last={!follows(m, messages[i + 1]) || unread?.id === messages[i + 1]?.id}
                    selecting={chosen !== null} selected={chosen?.has(m.id) ?? false} found={look && words.length >= 2 ? words : ""} act={act}
                  />
                )}
              </Fragment>
            );
          })}
          <TypingLine names={typingNames} />
        </div>
      </div>

      <div className="compo">
        {bottom ? null : <DownButton below={below} onDown={() => down(true)} />}
        {pen.sending ? <SendingLine sending={pen.sending} /> : written ? (
          <WritingLine editing={Boolean(pen.editing)} title={pen.editing ? "Tu modifies" : written.author_id === me.id ? "Réponse à toi" : `Réponse à ${names.get(written.author_id) ?? written.author_name}`}
            extract={extractOf(plainText(messagePreview(written))) || "Pièce jointe"} onCancel={pen.cancel} />
        ) : null}
        {write ? (
          <ChatComposer
            id="dm-composer" value={pen.field} resetKey={pen.reset} people={group ? peer.people : undefined}
            onValueChange={pen.change} onSend={() => void pen.send()} onTyping={notifyTyping} onFiles={pen.take}
            onEditLast={() => {
              const last = messages?.findLast((one) => one.author_id === me.id && one.text && !one.poll && !one.event && !one.deleted_at && !one.deliveryStatus);
              if (last) pen.edit(last);
            }}
            onEscape={written ? pen.cancel : undefined}
            attachments={<MessageAttachmentButtons disabled={Boolean(pen.sending) || Boolean(pen.editing)} onGif={(gif) => void pen.send({ kind: "gif", gif })} onSticker={(one) => { onStickerAdded?.(one); void pen.send({ kind: "sticker", stickerId: one.id }); }} onFiles={pen.take} onPoll={() => setPolling(true)} />}
            onVoice={pen.editing || pen.sending ? undefined : pen.sendVoice} code={pen.code} onToggleCode={pen.toggleCode}
            placeholder={pen.editing ? "Corriger…" : pen.code ? "Code…" : "Message…"}
          />
        ) : <p className="ms-closed">{alone ? "Ce compte n'existe plus. Tu peux encore lire la conversation." : !conv.participants.includes(me.id) ? "Tu ne fais plus partie de ce groupe." : "Seuls les administrateurs peuvent écrire dans ce groupe."}</p>}
      </div>

      {acting ? (
        <DmActions message={acting} me={me.id} starred={starred.has(acting.id)} pinned={pins.includes(acting.id)} mineReaction={new Set((reactions[acting.id] ?? []).filter((one) => one.mine).map((one) => one.emoji))}
          may={{ write, pin: mayEditIn(conv, me.id), erase: admin }} onClose={() => setActing(null)} onReact={(emoji) => void thread.react(acting.id, emoji)} onMoreEmojis={() => setEmojiFor(acting.id)}
          onDelete={(everyone) => void thread.remove([acting.id], everyone).then(onChanged)}
          on={{
            reply: () => act.reply(acting), copy: () => copy([acting]), forward: () => setForwarding([acting]), select: () => setChosen(new Set([acting.id])),
            star: () => void thread.star(acting.id), pin: () => void thread.pin(acting.id, !pins.includes(acting.id)), edit: () => pen.edit(acting),
            info: group ? () => setInfoFor(acting) : undefined,
            alone: group && acting.author_id !== me.id && people.has(acting.author_id) ? () => onPerson(people.get(acting.author_id)!) : undefined,
          }} />
      ) : null}
      <EmojiSheet open={emojiFor !== null} onClose={() => setEmojiFor(null)} onPick={(emoji) => { if (emojiFor) void thread.react(emojiFor, emoji); }} />
      {whoFor ? <WhoReacted reactions={reactions[whoFor] ?? []} people={people} me={me.id} onMine={(emoji) => void thread.react(whoFor, emoji)} onClose={() => setWhoFor(null)} /> : null}
      <MessageInfo message={infoFor} people={peer.people} marks={marks} onClose={() => setInfoFor(null)} />
      <ForwardSheet key={forwarding.map((one) => one.id).join()} messages={forwarding} peers={peers} me={me.id} onClose={() => setForwarding([])} onSend={(to) => void forward(forwarding, to)} />
      <PollSheet open={polling} onClose={() => setPolling(false)} onSend={sendPoll} />
      <SendFiles files={pen.files} onChange={pen.setFiles} onSend={(caption) => void pen.sendFiles(pen.files, caption)} to={title} />
      {about ? (
        <TalkInfo peer={peer} me={me.id} standing={standing} seen={seen} starred={starred} onClose={() => setAbout(false)} onArrange={(values) => onArrange(id, values)}
          on={{ search: () => setLook({ words: "", hits: null, at: 0 }), view: setViewing, jump: (one) => void show(one), person: onPerson, group: onGroupWith, changed: onChanged, cleared: thread.emptied, left: onLeft }} />
      ) : null}
      <MediaLightbox image={viewing?.media_url ? { src: viewing.media_url, alt: `Envoyé par ${viewing.author_name}`, caption: viewing.text || viewing.author_name, video: viewing.media_type === "video" } : null}
        onClose={() => setViewing(null)} place={place >= 0 && photos.length > 1 ? `${place + 1} sur ${photos.length}` : undefined}
        onMove={place >= 0 && photos.length > 1 ? (by) => setViewing(photos[(place + by + photos.length) % photos.length]) : undefined} />
    </>
  );
}
