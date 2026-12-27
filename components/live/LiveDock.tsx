"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { VoiceLine } from "@/components/live/VoiceLine";
import { hangUp, mute, playSound, useListening } from "@/lib/live-listen";
import { toneFor } from "@/lib/ui/tone";

/** Le direct qu'on écoute, réduit : il suit d'une section à l'autre. */
export function LiveDock() {
  const pathname = usePathname();
  const on = useListening();
  if (!on || pathname === `/live/${on.live.id}`) return null;
  const { live, state, muted, blocked, ended, analyser } = on;
  const host = live.host;
  const tone = toneFor(host?.pseudo ?? "devnet", host?.avatar_color);
  const text = ended ? "Le direct est terminé" : on.stage ? (on.stage.mic ? "Tu es à l'antenne, micro ouvert" : "Tu es à l'antenne, micro coupé") : state === "direct" ? (host?.prenom ?? "En direct") : "Reconnexion…";

  return (
    <aside className="ld" id="live-dock" aria-label="Direct en cours d’écoute" style={{ "--bgc": tone.bg, "--fgc": tone.fg } as React.CSSProperties}>
      <Link href={`/live/${live.id}`} className="ld-go" aria-label={`Revenir dans la salle : ${live.title}`}>
        <Avatar name={host?.prenom} handle={host?.pseudo} color={host?.avatar_color} src={host?.avatar_url} px={38} />
        <span className="ld-txt">
          <b>{live.title}</b>
          <small role="status">{text}</small>
        </span>
        <VoiceLine analyser={muted ? null : analyser} weight={4} className="ld-line" />
      </Link>
      {ended ? null : (
        <button type="button" aria-label={blocked ? "Activer le son" : muted ? "Remettre le son" : "Couper le son"} onClick={() => (blocked ? void playSound() : mute(!muted))}>
          <FxIcon name={blocked || muted ? "volx" : "vol"} size={21} />
        </button>
      )}
      <button type="button" aria-label="Quitter le direct" onClick={hangUp}>
        <FxIcon name="x" size={21} />
      </button>
    </aside>
  );
}
