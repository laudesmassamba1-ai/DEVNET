"use client";

import { useState, type FormEvent } from "react";
import { Sheet } from "@/components/Sheet";
import { Swap } from "@/components/flamme/Swap";
import { askAccount, bringDays, dropAccount, markLinked, type LinkAnswer, type Mine } from "@/lib/shift180/client";

const WHY: Record<Extract<LinkAnswer, { ok: false }>["why"], string> = {
  code: "Ce code ne marche pas ou a expiré. Crées-en un nouveau dans Shift180.",
  slow: "Trop d’essais. Attends dix minutes avant de recommencer.",
  session: "La liaison demande un vrai compte DevNet, pas la démonstration.",
  refused: "Shift180 refuse la demande pour l’instant.",
  down: "Shift180 ne répond pas. Réessaie dans un instant.",
};
const days = (n: number) => (n === 0 ? "Tout était déjà ici." : `${n} jour${n > 1 ? "s" : ""} repris de Shift180.`);

/** Déjà commencé sur Shift180 ? Un code, et l'avancement arrive ici. */
export function LinkAccount({ me, mine, onChange }: { me: string; mine: Mine; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);

  async function bring(from: string | null) {
    setBusy(true);
    setSaid(null);
    const answer = await askAccount(from);
    if (answer.ok) {
      if (from !== null) await markLinked(me, true);
      setSaid({ ok: true, text: days(await bringDays(me, mine, answer.done)) });
      setOpen(false);
      setCode("");
      onChange();
    } else setSaid({ ok: false, text: from === null && answer.why === "down" ? WHY.down : WHY[answer.why] });
    setBusy(false);
  }
  async function cut() {
    setBusy(true);
    const gone = await dropAccount();
    if (gone) await markLinked(me, false);
    setSaid(gone ? { ok: true, text: "Compte délié. Ton avancement reste dans DevNet." } : { ok: false, text: WHY.down });
    setBusy(false);
    if (gone) onChange();
  }

  return (
    <section className="s18-link">
      <h2 className="disp">{mine.linked ? "Ton compte Shift180 est relié" : "Déjà commencé sur Shift180 ?"}</h2>
      <p>{mine.linked ? "Les jours validés là-bas peuvent être repris ici à tout moment." : "Tu peux récupérer ton avancement ici."}</p>
      <div>
        {mine.linked ? (
          <>
            <button type="button" className="btn soft" disabled={busy} onClick={() => void bring(null)}>
              <Swap>{busy ? "Un instant" : "Reprendre mon avancement"}</Swap>
            </button>
            <button type="button" className="s18-undo" disabled={busy} onClick={() => void cut()}>Délier</button>
          </>
        ) : (
          <button type="button" className="btn soft" onClick={() => setOpen(true)}>Relier mon compte</button>
        )}
      </div>
      {said && !open ? <p role={said.ok ? "status" : "alert"}>{said.text}</p> : null}
      <Sheet open={open} onClose={() => setOpen(false)} title="Relier mon compte Shift180">
        <form
          className="s18-code"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            void bring(code);
          }}
        >
          <p>Dans Shift180, ouvre Paramètres, puis Connexions, et crée un code. Il est valable quelques minutes.</p>
          <label htmlFor="s18-code">Code à six signes</label>
          <input
            id="s18-code"
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
            autoComplete="one-time-code"
            autoCapitalize="characters"
            spellCheck={false}
            aria-invalid={said?.ok === false || undefined}
            aria-describedby="s18-code-said"
          />
          <p id="s18-code-said" role="alert">{said?.ok === false ? said.text : ""}</p>
          <button type="submit" className="btn pri lg" disabled={busy || code.length !== 6}>
            <Swap>{busy ? "Vérification" : "Relier"}</Swap>
          </button>
        </form>
      </Sheet>
    </section>
  );
}
