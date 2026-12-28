"use client";

import { useToast } from "@/components/Toast";
import { isMuted, muteEnd, MUTES, setGroupMute } from "@/lib/quiet";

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

/** Sourdine d'un salon. */
export function GroupMute({ group, until, onChanged }: { group: string; until: string | null; onChanged: (until: string | null) => void }) {
  const toast = useToast();
  return <MuteChoice until={until} onPick={(next) => void setGroupMute(group, next).then((error) => {
    if (error) return toast("Ça n'a pas marché, réessaie", "err");
    onChanged(next);
    toast(next ? "Salon en sourdine" : "Son remis");
  })} />;
}
