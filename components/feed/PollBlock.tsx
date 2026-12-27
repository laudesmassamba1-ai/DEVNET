"use client";

import { useEffect, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Swap } from "@/components/flamme/Swap";
import { useToast } from "@/components/Toast";
import { knownPoll, loadPoll, pollShares, votePoll, type Poll } from "@/lib/polls";
import { haptic } from "@/lib/haptics";

function remaining(iso: string): string {
  const minutes = Math.max(1, Math.round((Date.parse(iso) - Date.now()) / 60_000));
  if (minutes < 60) return `encore ${minutes} min`;
  if (minutes < 48 * 60) return `encore ${Math.round(minutes / 60)} h`;
  return `encore ${Math.round(minutes / 1440)} jours`;
}

/**
 * Le sondage d'une publication. Les parts restent cachées tant qu'on n'a pas
 * voté : elles pèseraient sur le choix. Toucher sa réponse la retire.
 */
export function PollBlock({ postId, me }: { postId: string; me: string | null }) {
  const toast = useToast();
  const [poll, setPoll] = useState<Poll | null>(() => knownPoll(postId) ?? null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void loadPoll(postId).then((found) => {
      if (alive) setPoll(found);
    });
    return () => {
      alive = false;
    };
  }, [postId]);

  if (!poll) return null;
  const shown = poll.mine.length > 0 || !poll.open || poll.author_id === me;
  const shares = pollShares(poll);
  const top = Math.max(...poll.options.map((one) => one.votes));

  async function choose(id: string) {
    if (!poll || !me || busy || !poll.open) return;
    setBusy(true);
    haptic("light");
    const res = await votePoll(poll, id);
    setBusy(false);
    if (res.error || !res.poll) return toast(res.error ?? "Ton vote n'est pas passé, réessaie", "err");
    setPoll(res.poll);
  }

  return (
    <section className="pol" aria-label={`Sondage : ${poll.question}`} data-shown={shown || undefined}>
      <b className="pol-q">{poll.question}</b>
      <ul>
        {poll.options.map((one, i) => {
          const mine = poll.mine.includes(one.id);
          return (
            <li key={one.id}>
              <button
                type="button"
                aria-pressed={mine}
                aria-label={shown ? `${one.label}, ${shares[i]} %` : one.label}
                disabled={!me || !poll.open || busy}
                data-top={shown && one.votes === top && top > 0 ? "" : undefined}
                style={{ "--part": shown ? shares[i] / 100 : 0 } as React.CSSProperties}
                onClick={() => void choose(one.id)}
              >
                <span className="pol-l">
                  {one.label}
                  {mine ? <FxIcon name="check" size={16} /> : null}
                </span>
                {shown ? <span className="pol-n"><Swap>{`${shares[i]} %`}</Swap></span> : null}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="pol-f">
        {poll.voters} vote{poll.voters > 1 ? "s" : ""} · {poll.open ? remaining(poll.closes_at) : "terminé"}
        {poll.multiple && poll.open ? " · plusieurs réponses possibles" : ""}
      </p>
    </section>
  );
}
