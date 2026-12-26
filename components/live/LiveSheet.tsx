"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sheet } from "@/components/Sheet";
import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";
import { startLive } from "@/lib/lives";
import { MAX_VIEWERS } from "@/lib/live-stream";
import type { LiveStage } from "@/lib/types";

const CHOICES: { stage: LiveStage; icon: FxIconName; label: string; tone: number }[] = [
  { stage: "voix", icon: "mic", label: "Voix", tone: 1 },
  { stage: "camera", icon: "video", label: "Caméra", tone: 3 },
  { stage: "ecran", icon: "screen", label: "Écran", tone: 2 },
];

/** Lancer un direct tout de suite, ou passer à l'agenda pour le programmer. */
export function LiveSheet({
  me,
  onClose,
  onSchedule,
}: {
  me: string;
  onClose: () => void;
  onSchedule: () => void;
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [stage, setStage] = useState<LiveStage>("voix");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function go(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (title.trim().length < 3) return setError("Donne un titre d'au moins 3 caractères");
    setBusy(true);
    const { live, error: failed } = await startLive(me, title, stage);
    if (failed || !live) {
      setBusy(false);
      return setError("Le direct n'a pas pu s'ouvrir. Réessaie.");
    }
    router.push(`/live/${live.id}`);
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Lancer un direct"
      footer={
        <>
          {error ? <p role="alert" className="ev-err">{error}</p> : null}
          <button type="submit" form="lv-new" className="ev-cta" disabled={busy}>
            {busy ? "Ouverture…" : "Passer en direct"}
          </button>
          <button type="button" className="ev-cta ev-cta--soft" onClick={onSchedule}>
            <FxIcon name="calplus" size={20} /> Programmer pour plus tard
          </button>
        </>
      }
    >
      <form id="lv-new" onSubmit={(event) => void go(event)} className="grid gap-5" noValidate>
        <div>
          <label htmlFor="lv-title" className="label mb-1.5 block text-chalk">De quoi vas-tu parler ?</label>
          <input id="lv-title" className="skc-field" value={title} maxLength={90} onChange={(e) => setTitle(e.target.value)} placeholder="Je débogue mon API en Go" />
        </div>
        <div className="lvs" role="group" aria-label="Ce que tu montres">
          {CHOICES.map((c) => (
            <button
              key={c.stage}
              type="button"
              aria-pressed={stage === c.stage}
              onClick={() => setStage(c.stage)}
              style={{ "--bgc": `var(--av-${c.tone})`, "--fgc": `var(--av-${c.tone}-fg)` } as React.CSSProperties}
            >
              <FxIcon name={c.icon} size={30} />
              {c.label}
            </button>
          ))}
        </div>
        <p className="lvs-note">
          Tu pourras changer pendant le direct. Jusqu&apos;à {MAX_VIEWERS} personnes t&apos;entendent en même temps, les autres suivent par le chat.
        </p>
      </form>
    </Sheet>
  );
}
