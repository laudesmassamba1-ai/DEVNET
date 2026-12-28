"use client";

import { Avatar } from "@/components/Avatar";
import { useCall } from "@/components/calls/CallContext";
import { participantsFromUsers } from "@/components/calls/CallButtons";
import { FxIcon } from "@/components/flamme/FxIcon";
import type { SalonApi } from "@/components/groups/salon/useSalon";
import { nameOfChannel, type SalonChannel } from "@/lib/groups/salon";

/** Un canal vocal : qui parle, et la porte pour entrer. */
export function VoiceRoom({ salon, channel, me, onBack, onAbout, onPerson, onMembers, membersOpen }: {
  salon: SalonApi; channel: SalonChannel; me: string; onBack: () => void; onAbout: () => void; onPerson: (id: string) => void; onMembers: () => void; membersOpen: boolean;
}) {
  const { begin, call, phase, speaking, micOn, toggleMic, hangUp, restore } = useCall();
  const here = call?.scope === "vocal" && call.contextId === channel.id;
  const busy = phase !== "idle" && !here;
  const joined = here ? call.participants.filter((one) => one.state === "joined").map((one) => one.userId) : [];
  const voices = [...new Set([...(here ? [me] : []), ...joined, ...(salon.board[channel.id]?.voices ?? []).filter((id) => here || id !== me)])];
  const name = nameOfChannel(channel);
  const enter = (kind: "audio" | "video") => begin({
    scope: "vocal", kind, contextId: channel.id, title: `${name}, ${salon.group?.name ?? "salon"}`,
    participants: participantsFromUsers([...salon.people.values()].filter((one) => one.id !== me && voices.includes(one.id)).map((one) => one.row.user!)),
  });
  return (
    <>
      <div className="th">
        <button type="button" className="ib back" aria-label="Retour aux canaux" onClick={onBack}><FxIcon name="back" size={24} /></button>
        <button type="button" className="th-peer" aria-haspopup="dialog" aria-label={`Infos du canal ${name}`} onClick={onAbout}>
          <span className="gm-hash" aria-hidden="true"><FxIcon name="vol" size={20} /></span>
          <span className="who"><b><span>{name}</span></b><small>{channel.topic || "Canal vocal"}</small></span>
        </button>
        <button type="button" className="ib" aria-label="Membres" aria-expanded={membersOpen} onClick={onMembers}><FxIcon name="users" size={20} /></button>
      </div>
      <div className="feed vo">
        <h2 className="disp">{voices.length === 0 ? "Personne ne parle ici" : voices.length === 1 ? (voices[0] === me ? "Tu es là, les autres peuvent entrer" : "Une personne est là") : `${voices.length} personnes sont là`}</h2>
        {voices.length > 0 ? (
          <ul className="vo-l">
            {voices.map((id) => {
              const one = salon.people.get(id);
              return (
                <li key={id}><button type="button" data-voice={here && speaking.includes(id) || undefined} onClick={() => onPerson(id)}>
                  <Avatar name={one?.prenom ?? "?"} handle={one?.pseudo} color={one?.color} src={one?.photo} px={84} /><span>{id === me ? "Toi" : one?.name ?? "Quelqu'un"}</span>
                </button></li>
              );
            })}
          </ul>
        ) : <p>Entre, et les autres verront que tu es là. Personne n&apos;est appelé.</p>}
        <div className="vo-a">
          {here ? (
            <>
              <button type="button" className="btn soft" aria-pressed={!micOn} onClick={toggleMic}><FxIcon name={micOn ? "mic" : "micoff"} size={19} />{micOn ? "Couper mon micro" : "Remettre mon micro"}</button>
              <button type="button" className="btn soft" onClick={restore}><FxIcon name="expand" size={18} />Voir l&apos;appel</button>
              <button type="button" className="btn vo-out" onClick={hangUp}><FxIcon name="phoneoff" size={19} />Sortir</button>
            </>
          ) : (
            <>
              <button type="button" className="btn pri" disabled={busy || !salon.inside} onClick={() => enter("audio")}><FxIcon name="mic" size={19} />Entrer</button>
              <button type="button" className="btn soft" disabled={busy || !salon.inside} onClick={() => enter("video")}><FxIcon name="video" size={19} />Avec la caméra</button>
            </>
          )}
        </div>
        {busy ? <p role="status">Tu es déjà dans un appel. Raccroche pour entrer ici.</p> : null}
      </div>
    </>
  );
}
