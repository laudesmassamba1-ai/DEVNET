"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { LiveSheet } from "@/components/live/LiveSheet";
import { fetchLives } from "@/lib/lives";
import { useHosting } from "@/lib/live-on";
import { toneFor } from "@/lib/ui/tone";
import type { LiveWithHost } from "@/lib/types";

/** Les directs en cours, relus chaque demi-minute tant que l'écran est visible. */
export function useLives(): LiveWithHost[] | null {
  const [lives, setLives] = useState<LiveWithHost[] | null>(null);
  const read = useCallback(async () => {
    const rows = await fetchLives();
    if (rows) setLives(rows);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- première lecture, puis relecture périodique
    void read();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void read();
    }, 30_000);
    return () => clearInterval(timer);
  }, [read]);
  return lives;
}

const STAGE = { voix: ["mic", "Voix"], camera: ["video", "Caméra"], ecran: ["screen", "Écran"] } as const;

export function LiveCard({ live }: { live: LiveWithHost }) {
  const [icon, stage] = STAGE[live.stage ?? "voix"];
  const mine = useHosting()?.live.id === live.id;
  const tone = toneFor(live.host?.pseudo ?? live.id, live.host?.avatar_color);
  return (
    <Link href={`/live/${live.id}`} className="lvc" style={{ "--bgc": tone.bg, "--fgc": tone.fg } as React.CSSProperties}>
      <span>
        <span className="lvc-top">
          <span className="lv-on">Direct</span>
          <span className="lvc-stage"><FxIcon name={icon} size={18} /> {stage}</span>
        </span>
        <b>{live.title}</b>
      </span>
      <span className="lvc-host">
        <Avatar name={live.host?.prenom} handle={live.host?.pseudo} color={live.host?.avatar_color} src={live.host?.avatar_url} px={40} />
        <span>
          {live.host?.prenom ?? "Compte supprimé"}
          {live.listeners ? <small>{live.listeners} à l&apos;écoute</small> : null}
        </span>
        <span className="lvc-go"><FxIcon name={mine ? "expand" : "head"} size={18} /> {mine ? "Ta salle" : "Écouter"}</span>
      </span>
    </Link>
  );
}

/** La section « En direct » d'Explorer : elle mène à la salle, pas à un post. */
export function LiveSection({ me }: { me: string | null }) {
  const router = useRouter();
  const lives = useLives();
  const [launching, setLaunching] = useState(false);
  if (lives === null) return null;

  return (
    <section aria-label="En direct">
      <div className="sec-t">
        <h2 className="disp">En direct</h2>
        {me ? <button type="button" onClick={() => setLaunching(true)}>Lancer un direct</button> : null}
      </div>
      {lives.length > 0 ? (
        <div className="lvc-row" data-overflow-ok>
          {lives.map((live) => <LiveCard key={live.id} live={live} />)}
        </div>
      ) : (
        <p className="lvc-none">
          {me ? "Personne n'est en direct. Ouvre un salon, parle de ce que tu construis." : "Personne n'est en direct pour le moment."}
        </p>
      )}
      {launching && me ? (
        <LiveSheet me={me} onClose={() => setLaunching(false)} onSchedule={() => router.push("/agenda?nouveau=direct")} />
      ) : null}
    </section>
  );
}
