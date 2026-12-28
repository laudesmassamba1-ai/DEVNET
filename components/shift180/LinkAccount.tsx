"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Sheet } from "@/components/Sheet";
import { Swap } from "@/components/flamme/Swap";
import { askAccount, dropAccount, enfleshOpen, startEnflesh, type LinkAnswer, type Mine } from "@/lib/shift180/client";
import { timeAgo } from "@/lib/utils";

const WHY: Record<Extract<LinkAnswer, { ok: false }>["why"], string> = {
  code: "Ce code ne marche pas ou a expiré. Crées-en un nouveau dans Shift180.",
  enflesh: "C’est le code pour Enflesh Account. Enflesh n’a pas encore ouvert cette liaison à DevNet. Sur la même page de Shift180, sous « Applications tierces », crée le code à 6 signes : il relie le même compte.",
  slow: "Trop d’essais. Attends dix minutes avant de recommencer.",
  session: "La liaison demande un vrai compte DevNet, pas la démonstration.",
  refused: "Shift180 refuse la demande pour l’instant.",
  down: "Shift180 ne répond pas. Réessaie dans un instant.",
};
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;

/** Mon compte Shift180 : le relier, voir ce qu'il contient, le relire. */
export function LinkAccount({ mine, onChange }: { mine: Mine; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [enflesh, setEnflesh] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const linked = mine.linked;
  const ticket = code.startsWith("lnk_");

  useEffect(() => {
    if (!open) return;
    let alive = true;
    void enfleshOpen().then((yes) => alive && setEnflesh(yes));
    return () => {
      alive = false;
    };
  }, [open]);

  /* Retour d'Enflesh Account : `?shift180=ok|denied|failed`. */
  useEffect(() => {
    const url = new URL(window.location.href);
    const back = url.searchParams.get("shift180");
    if (!back) return;
    url.searchParams.delete("shift180");
    window.history.replaceState({}, "", url);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- l'adresse ne se lit qu'après l'hydratation
    setSaid(back === "ok" ? { ok: true, text: "Compte Enflesh relié." } : { ok: false, text: back === "denied" ? "Tu as refusé l’accès dans Enflesh Account." : "La liaison avec Enflesh n’a pas abouti. Réessaie." });
  }, []);

  async function bring(from: string | null) {
    setBusy(true);
    setSaid(null);
    if (from && ticket && enflesh) {
      if (await startEnflesh(from.trim())) return;
      setSaid({ ok: false, text: "Enflesh Account ne répond pas. Réessaie dans un instant." });
      return setBusy(false);
    }
    const answer = await askAccount(from);
    setBusy(false);
    if (!answer.ok) return setSaid({ ok: false, text: WHY[answer.why] });
    if (answer.unread) setSaid({ ok: false, text: "Compte relié, mais Shift180 n’a pas rendu ton avancement. Relis-le dans un instant." });
    else if (answer.account?.count === 0) setSaid(null);
    else setSaid({ ok: true, text: answer.brought ? `${plural(answer.brought, "jour")} repris de Shift180.` : "Ton avancement est à jour." });
    setOpen(false);
    setCode("");
    onChange();
  }
  async function cut() {
    setBusy(true);
    const gone = await dropAccount();
    setSaid(gone ? { ok: true, text: "Compte délié. Ton avancement reste dans DevNet." } : { ok: false, text: WHY.down });
    setBusy(false);
    if (gone) onChange();
  }

  return (
    <section className="s18-link">
      <h2 className="disp">{linked ? "Ton compte Shift180" : "Déjà commencé sur Shift180 ?"}</h2>
      {!linked ? (
        <p>Relie ton compte : tes jours validés et tes points cochés arrivent ici.</p>
      ) : linked.count ? (
        <dl className="s18-remote">
          <div><dt>Jours validés</dt><dd><Swap>{linked.count}</Swap></dd></div>
          <div><dt>Jour en cours</dt><dd>{linked.current ?? "–"}</dd></div>
          <div><dt>Série</dt><dd>{linked.streak ?? 0} j</dd></div>
        </dl>
      ) : linked.syncedAt ? (
        <p>
          Shift180 répond qu’aucun jour n’est validé sur ce compte. Si tu avais avancé, c’était peut-être sans être connecté, ou avec une autre adresse :
          ouvre Shift180 avec le bon compte, vérifie que tes jours s’affichent, puis relis ou relie-le avec un nouveau code.
        </p>
      ) : (
        <p>Relié, mais ton avancement n’a pas encore pu être lu.</p>
      )}
      {linked?.syncedAt ? <small>Relu {timeAgo(linked.syncedAt)}. DevNet le relit tout seul quand tu ouvres tes cours.</small> : null}
      <div>
        {linked ? (
          <>
            <button type="button" className="btn soft" disabled={busy} onClick={() => void bring(null)}>
              <Swap>{busy ? "Un instant" : "Relire maintenant"}</Swap>
            </button>
            <button type="button" className="s18-undo" disabled={busy} onClick={() => setOpen(true)}>Relier un autre compte</button>
            <button type="button" className="s18-undo" disabled={busy} onClick={() => void cut()}>Délier</button>
          </>
        ) : (
          <button type="button" className="btn soft" onClick={() => setOpen(true)}>Relier mon compte</button>
        )}
      </div>
      {said && !open ? <p role={said.ok ? "status" : "alert"}>{said.text}</p> : null}
      <Sheet open={open} onClose={() => setOpen(false)} title="Relier mon compte">
        <form
          className="s18-code"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            void bring(code);
          }}
        >
          <p>
            Dans Shift180, ouvre Paramètres, puis Connexions.{" "}
            {enflesh ? "Crée l’un des deux codes, celui d’Enflesh ou celui à 6 signes, et colle-le ici." : "Sous « Applications tierces », crée un code à 6 signes et colle-le ici. Il est valable 10 minutes."}
          </p>
          <label htmlFor="s18-code">{enflesh ? "Code Shift180 ou Enflesh" : "Code Shift180"}</label>
          <input
            id="s18-code"
            value={code}
            data-long={ticket || undefined}
            onChange={(event) => {
              const raw = event.target.value;
              setCode(/^\s*lnk_/i.test(raw) ? `lnk_${raw.trim().slice(4)}`.slice(0, 128) : raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6));
              setSaid(null);
            }}
            autoComplete="one-time-code"
            autoCapitalize="characters"
            spellCheck={false}
            aria-invalid={said?.ok === false || undefined}
            aria-describedby="s18-code-said"
          />
          <p id="s18-code-said" role="alert">{said?.ok === false ? said.text : ""}</p>
          <button type="submit" className="btn pri lg" disabled={busy || (ticket ? code.length < 8 : code.length !== 6)}>
            <Swap>{busy ? "Vérification" : "Relier"}</Swap>
          </button>
          {enflesh ? (
            <button type="button" className="btn soft" disabled={busy} onClick={() => void startEnflesh(null)}>Continuer avec Enflesh Account</button>
          ) : null}
        </form>
      </Sheet>
    </section>
  );
}
