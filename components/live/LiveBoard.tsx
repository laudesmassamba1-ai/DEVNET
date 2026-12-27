"use client";

import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { ObjectCard } from "@/components/ObjectCard";
import { Body } from "@/components/live/LiveChat";
import { RoundCard } from "@/components/live/RoundCard";
import { useRoom, type LiveFeed } from "@/lib/live-feed";
import { objectOf } from "@/lib/objects";

/**
 * Ce que l'hôte met devant tout le monde : une manche, une question de la
 * salle, un message, un lien. Le chat vit dessous.
 */
export function LiveBoard({ feed, lead, canPlay, still, onProblem }: {
  feed: LiveFeed;
  lead: boolean;
  canPlay: boolean;
  /** L'hôte reste dans sa salle : ses liens ne mènent nulle part. */
  still: boolean;
  onProblem: (text: string) => void;
}) {
  const live = useRoom(feed, (room) => room.live, null);
  const round = useRoom(feed, (room) => room.round, null);
  const spot = useRoom(feed, (room) => room.spot, null);
  const aired = useRoom(feed, (room) => room.questions.find((one) => one.state === "antenne"), undefined);
  if (!live) return null;
  const object = live.pin_href ? objectOf(live.pin_href) : null;
  if (!live.prompt && !round && !spot && !aired && !object) return null;
  return (
    <div className="lv-board">
      {round ? <RoundCard key={round.id} feed={feed} round={round} lead={lead} canPlay={canPlay} onProblem={onProblem} /> : null}
      {aired ? (
        <div className="lv-aired">
          <Avatar name={aired.author?.prenom} handle={aired.author?.pseudo} color={aired.author?.avatar_color} src={aired.author?.avatar_url} px={36} />
          <p><small>Question de {aired.author?.prenom ?? "la salle"}</small><b>{aired.body}</b></p>
          {lead ? <button type="button" onClick={() => void feed.air(aired, "repondue")}><FxIcon name="check" size={18} /> Répondu</button> : null}
        </div>
      ) : null}
      {live.prompt ? (
        <div className="lv-ask">
          <small>{live.host?.prenom ?? "L'hôte"} demande</small>
          <b>{live.prompt}</b>
          {lead ? <button type="button" className="lv-ask__off" aria-label="Retirer la question" onClick={() => void feed.change({ prompt: "" })}><FxIcon name="x" size={18} /></button> : null}
        </div>
      ) : null}
      {spot ? (
        <div className="lv-spot">
          <Avatar name={spot.author?.prenom} handle={spot.author?.pseudo} color={spot.author?.avatar_color} src={spot.author?.avatar_url} px={32} />
          <p><small>{spot.author?.prenom ?? "La salle"}</small><Body text={spot.body} /></p>
          {lead ? <button type="button" aria-label="Ne plus mettre en avant" onClick={() => void feed.spotlight(null)}><FxIcon name="x" size={18} /></button> : null}
        </div>
      ) : null}
      {object ? <div className="lv-pin"><ObjectCard object={object} still={still} /></div> : null}
    </div>
  );
}
