"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sheet } from "@/components/Sheet";
import { FxIcon } from "@/components/flamme/FxIcon";
import { SceneMark } from "@/components/live/SceneMark";
import { useHosting } from "@/lib/live-on";
import { startLive } from "@/lib/lives";
import { LIVE_SCENES, needsScreen, stageOf, startWith, type LiveScene } from "@/lib/live-studio";
import { MAX_VIEWERS } from "@/lib/live-stream";

/** Lancer un direct tout de suite, ou passer à l'agenda pour le programmer. */
export function LiveSheet({
  me,
  onClose,
  onSchedule,
  about = null,
}: {
  me: string;
  /** Ce dont on va parler : épinglé dès l'ouverture. */
  about?: { path: string; title: string } | null;
  onClose: () => void;
  onSchedule: () => void;
}) {
  const router = useRouter();
  const on = useHosting();
  const [title, setTitle] = useState(about ? about.title.slice(0, 90) : "");
  const [scene, setScene] = useState<LiveScene>("voix");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function go(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (title.trim().length < 3) return setError("Donne un titre d'au moins 3 caractères");
    setBusy(true);
    const { live, error: failed } = await startLive(me, title, stageOf(scene), about);
    if (failed || !live) {
      setBusy(false);
      return setError("Le direct n'a pas pu s'ouvrir. Réessaie.");
    }
    startWith(scene);
    router.push(`/live/${live.id}`);
  }

  // Un direct à la fois : ce dont on veut parler rejoint celui qui tourne.
  if (on) {
    return (
      <Sheet
        open
        onClose={onClose}
        title="Tu es déjà en direct"
        footer={
          <>
            {about ? (
              <button type="button" className="ev-cta" onClick={() => { void on.feed.change({ pin_href: about.path, pin_title: about.title.slice(0, 140) }); onClose(); }}>
                <FxIcon name="pin" size={20} /> Épingler dans ton direct
              </button>
            ) : null}
            <button type="button" className={about ? "ev-cta ev-cta--soft" : "ev-cta"} onClick={() => { onClose(); router.push(`/live/${on.live.id}`); }}>
              <FxIcon name="expand" size={20} /> Revenir dans la salle
            </button>
          </>
        }
      >
        <p className="lvs-note">« {on.live.title} » est à l&apos;antenne. Termine-le avant d&apos;en ouvrir un autre.</p>
      </Sheet>
    );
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
        <div className="lvs" role="group" aria-label="Ta première scène">
          {LIVE_SCENES.filter((item) => item.scene !== "pause").map((item) => (
            <button key={item.scene} type="button" aria-pressed={scene === item.scene} onClick={() => setScene(item.scene)}>
              <SceneMark scene={item.scene} />
              <span><b>{item.label}</b><small>{item.note}</small></span>
            </button>
          ))}
        </div>
        <p className="lvs-note">
          {needsScreen(scene) ? "Tu choisiras quoi montrer une fois dans la salle. " : ""}Tu peux changer de scène pendant le direct. Jusqu&apos;à {MAX_VIEWERS} personnes t&apos;entendent en même temps, les autres suivent par le chat.
        </p>
      </form>
    </Sheet>
  );
}
