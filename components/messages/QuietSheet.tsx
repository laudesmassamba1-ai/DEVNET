"use client";

import { useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { isMuted, muteEnd, MUTES, setConversation, setGroupMute } from "@/lib/quiet";

/** Combien de temps couper le son. */
export function MuteChoice({ until, onPick }: { until: string | null; onPick: (until: string | null) => void }) {
  const muted = isMuted(until);
  return (
    <fieldset className="cx">
      <legend>{muted ? `En sourdine${until!.startsWith("2100") ? "" : ` jusqu'au ${new Date(until!).toLocaleString("fr", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`}` : "Couper les notifications"}</legend>
      <div className="pck">
        {muted ? <button type="button" onClick={() => onPick(null)}>Remettre le son</button> : MUTES.map((one) => (
          <button key={one.label} type="button" onClick={() => onPick(muteEnd(one.hours))}>{one.label}</button>
        ))}
      </div>
    </fieldset>
  );
}

/** Sourdine et archive d'une conversation privée. */
export function ConversationTools({ me, id, archived, mutedUntil, onChanged }: {
  me: string; id: string; archived: boolean; mutedUntil: string | null; onChanged: (left: boolean) => void;
}) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  async function save(values: Parameters<typeof setConversation>[2], said: string, left = false) {
    const error = await setConversation(me, id, values);
    if (error) return toast("Ça n'a pas marché, réessaie", "err");
    toast(said);
    setOpen(false);
    onChanged(left);
  }
  return (
    <>
      <button type="button" className="ib" aria-label="Sourdine et archive" onClick={() => setOpen(true)}><FxIcon name={isMuted(mutedUntil) ? "belloff" : "more"} size={20} /></button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Cette conversation">
        <div className="fm">
          <MuteChoice until={mutedUntil} onPick={(until) => void save({ muted_until: until }, until ? "Conversation en sourdine" : "Son remis")} />
          <button type="button" className="ev-b" onClick={() => void save({ archived_at: archived ? null : new Date().toISOString() }, archived ? "Conversation remise dans la liste" : "Conversation archivée", !archived)}>
            <FxIcon name="inbox" size={18} /> {archived ? "Sortir des archives" : "Archiver"}
          </button>
          {archived ? null : <p className="lvs-note">Elle revient dans la liste au prochain message.</p>}
        </div>
      </Sheet>
    </>
  );
}

/** Sourdine d'un salon. */
export function GroupMute({ group, until, onChanged }: { group: string; until: string | null; onChanged: (until: string | null) => void }) {
  const toast = useToast();
  return <MuteChoice until={until} onPick={(next) => void setGroupMute(group, next).then((error) => {
    if (error) return toast("Ça n'a pas marché, réessaie", "err");
    onChanged(next);
    toast(next ? "Salon en sourdine" : "Son remis");
  })} />;
}
