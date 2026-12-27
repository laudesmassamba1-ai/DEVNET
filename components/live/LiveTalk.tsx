"use client";

import { useEffect, useState } from "react";
import { SlideMark } from "@/components/flamme/SlideMark";
import { LiveChat, LiveComposer } from "@/components/live/LiveChat";
import { LiveQuestions } from "@/components/live/LiveQuestions";
import { useRoom, type LiveFeed } from "@/lib/live-feed";
import type { LiveChatLine } from "@/lib/lives";
import { roundsWork } from "@/lib/live-pulse";

const NO_LINES: LiveChatLine[] = [];
const NOBODY: string[] = [];

/** Les secondes à attendre quand l'hôte ralentit le chat. */
function useWait(feed: LiveFeed, sent: number): number {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    const read = () => setLeft(feed.waitToSay());
    const timer = setInterval(() => {
      read();
      if (feed.waitToSay() === 0) clearInterval(timer);
    }, 500);
    return () => clearInterval(timer);
  }, [feed, sent]);
  return left;
}

/** Les deux conversations d'une salle : le chat, et les questions. */
export function LiveTalk({ feed, me, lead, tab, onTab, tools, extras = [], children, onProblem }: {
  feed: LiveFeed;
  me: string | null;
  lead: boolean;
  /** `chat`, `questions`, ou un onglet de `extras`. */
  tab: string;
  onTab: (tab: string) => void;
  /** Les réglages du chat, côté hôte. */
  tools?: React.ReactNode;
  extras?: { id: string; label: string; body: React.ReactNode }[];
  /** Ce qui se tient à côté des messages : les réactions. */
  children?: React.ReactNode;
  onProblem: (text: string) => void;
}) {
  const lines = useRoom(feed, (room) => room.lines, NO_LINES);
  const hostId = useRoom(feed, (room) => room.live?.host_id, undefined) ?? "";
  const host = useRoom(feed, (room) => room.live?.host?.prenom, undefined) ?? "l'hôte";
  const asked = useRoom(feed, (room) => room.questions.filter((one) => one.state === "attente").length, 0);
  const hushed = useRoom(feed, (room) => room.hushed, NOBODY);
  const prompt = useRoom(feed, (room) => Boolean(room.live?.prompt), false);
  const [sent, setSent] = useState(0);
  const wait = useWait(feed, sent);
  const silenced = Boolean(me) && !lead && hushed.includes(me!);
  const extra = extras.find((one) => one.id === tab);
  const talks = tab !== "questions";

  async function say(body: string): Promise<boolean> {
    const problem = talks ? await feed.say(body) : await feed.question(body);
    setSent(Date.now());
    if (problem) onProblem(problem);
    return !problem;
  }

  return (
    <>
      {roundsWork() ? (
        <div className="lt-tabs">
          <div role="tablist" aria-label="Conversation">
            <SlideMark on={tab} tone="var(--tx)" />
            <button type="button" role="tab" aria-selected={tab === "chat"} onClick={() => onTab("chat")}>Chat</button>
            <button type="button" role="tab" aria-selected={!talks} onClick={() => onTab("questions")}>Questions{asked > 0 ? <i>{asked}</i> : null}</button>
            {extras.map((one) => <button key={one.id} type="button" role="tab" aria-selected={tab === one.id} onClick={() => onTab(one.id)}>{one.label}</button>)}
          </div>
          {tools}
        </div>
      ) : null}
      {extra ? <div className="lt-extra">{extra.body}</div> : <div className="lv-mid">
        {talks ? <LiveChat feed={feed} lines={lines} hostId={hostId} me={me} lead={lead} hushed={hushed} onProblem={onProblem} /> : <LiveQuestions feed={feed} me={me} lead={lead} onProblem={onProblem} />}
        {children}
      </div>}
      {!me || extra ? null : silenced ? (
        <p className="lv-hushed" role="status">{host} t&apos;a retiré la parole pour ce direct. Tu peux continuer à regarder.</p>
      ) : talks || !lead ? (
        <LiveComposer
          key={tab}
          plain={!talks}
          limit={talks ? 280 : 200}
          disabled={talks && wait > 0}
          placeholder={!talks ? `Ta question à ${host}…` : wait > 0 ? `Chat ralenti : ${wait} s` : prompt && !lead ? "Répondre…" : "Écrire dans le chat…"}
          onSay={say}
        />
      ) : null}
    </>
  );
}
