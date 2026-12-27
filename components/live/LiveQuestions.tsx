"use client";

import { useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Swap } from "@/components/flamme/Swap";
import { haptic } from "@/lib/haptics";
import { useRoom, type LiveFeed } from "@/lib/live-feed";
import type { LiveQuestion } from "@/lib/types";

const NONE: LiveQuestion[] = [];

/** Les questions de la salle, les plus appuyées d'abord. L'hôte en prend une. */
export function LiveQuestions({ feed, me, lead, onProblem }: { feed: LiveFeed; me: string | null; lead: boolean; onProblem: (text: string) => void }) {
  const questions = useRoom(feed, (room) => room.questions, NONE);
  const [busy, setBusy] = useState("");
  const waiting = questions.filter((one) => one.state === "attente").sort((a, b) => b.votes - a.votes || a.created_at.localeCompare(b.created_at));

  async function run(id: string, work: Promise<string | null>, problem: string) {
    setBusy(id);
    const refused = await work;
    setBusy("");
    if (refused) onProblem(problem);
  }

  const aired = questions.some((one) => one.state === "antenne");
  if (waiting.length === 0) {
    return <p className="lv-none lq-none">{lead ? (aired ? "Plus de question en attente." : "Personne n'a encore posé de question. Dis à la salle que l'onglet est ouvert.") : "Pose ta question. Les autres peuvent l'appuyer pour qu'elle remonte."}</p>;
  }
  return (
    <ul className="lq" aria-label="Questions de la salle">
      {waiting.map((one) => {
        const mine = one.author_id === me;
        return (
          <li key={one.id}>
            <button
              type="button"
              className="lq-up"
              aria-pressed={one.voted ?? false}
              disabled={!me || mine || lead}
              data-haptic="none"
              aria-label={`${one.votes} appui${one.votes > 1 ? "s" : ""}. ${one.voted ? "Retirer le tien" : "Appuyer cette question"}`}
              onClick={() => {
                haptic("light");
                void feed.back(one).then((problem) => problem && onProblem(problem));
              }}
            >
              <FxIcon name="up" size={20} full={one.voted ?? false} />
              <Swap>{one.votes}</Swap>
            </button>
            <div>
              <small>
                <Avatar name={one.author?.prenom} handle={one.author?.pseudo} color={one.author?.avatar_color} src={one.author?.avatar_url} px={22} />
                {mine ? "Toi" : (one.author?.prenom ?? "Compte supprimé")}
              </small>
              <p>{one.body}</p>
            </div>
            {lead ? (
              <button type="button" className="lq-go" disabled={busy === one.id} onClick={() => void run(one.id, feed.air(one, "antenne"), "La question n'est pas passée à l'écran, réessaie.")}>Répondre</button>
            ) : null}
            {lead || mine ? (
              <button type="button" className="lq-x" aria-label="Retirer cette question" disabled={busy === one.id} onClick={() => void run(one.id, feed.withdraw(one), "La question n'a pas pu être retirée.")}><FxIcon name="x" size={18} /></button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
