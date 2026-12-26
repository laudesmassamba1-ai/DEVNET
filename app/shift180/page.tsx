"use client";

/**
 * Tes 180 jours Shift180, lus dans ton compte (Enflesh API Standard v1).
 *
 * Le navigateur ne parle qu'à `/api/enflesh/**` : la clé client et les jetons
 * restent côté serveur. Deux étapes, dans l'ordre du contrat : autoriser
 * DevNet dans Enflesh, puis donner le code `lnk_…` créé dans Shift180. Sans
 * client OAuth configuré, l'écran le dit et ne propose pas de connexion.
 */

import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { AppShell } from "@/components/AppShell";
import { HouseArt } from "@/components/flamme/HouseArt";
import { useSession } from "@/hooks/useSession";
import { isDemoMode } from "@/lib/backend";

interface Progress {
  completedCount: number;
  totalDays: number;
  currentDay: number;
  calendarStreak: number;
  lastCompletedDay: number | null;
  updatedAt: string | null;
}

type View =
  | { kind: "loading" }
  | { kind: "closed" }
  | { kind: "connect"; again: boolean }
  | { kind: "code" }
  | { kind: "down"; offline: boolean }
  | { kind: "ok"; progress: Progress };

/** Ce que la page dit au retour d'Enflesh (`?shift180=…`). */
const RETURN_TEXT: Record<string, string> = {
  denied: "Tu n'as pas donné l'accès. Rien n'a été relié.",
  state: "Cette demande a expiré. Relance la connexion.",
  failed: "Enflesh n'a pas confirmé la connexion. Réessaie dans un instant.",
};

const days = (n: number) => `${n} jour${n > 1 ? "s" : ""}`;

export default function Shift180Page() {
  const { profile } = useSession();
  const [view, setView] = useState<View>({ kind: "loading" });
  const [note, setNote] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/enflesh/summary", { cache: "no-store" });
      const body = (await response.json().catch(() => null)) as
        | { kind?: string; summary?: { summary?: Progress } }
        | null;
      if (response.status === 503) setView({ kind: "closed" });
      // Jamais relié et connexion expirée arrivent tous deux en 401 : dans les
      // deux cas la suite est la même, se connecter.
      else if (response.status === 401) setView({ kind: "connect", again: body?.kind === "expired" });
      else if (response.status === 404) setView({ kind: "code" });
      else if (response.ok && body?.summary?.summary) setView({ kind: "ok", progress: body.summary.summary });
      else setView({ kind: "down", offline: false });
    } catch {
      setView({ kind: "down", offline: true });
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const url = new URL(window.location.href);
      const outcome = url.searchParams.get("shift180");
      if (outcome) {
        setNote(RETURN_TEXT[outcome] ?? null);
        url.searchParams.delete("shift180");
        window.history.replaceState(null, "", url);
      }
      if (isDemoMode()) {
        setView({ kind: "closed" });
        return;
      }
      await load();
    })();
  }, [load]);

  function connect() {
    if (!profile) return;
    const params = new URLSearchParams({ u: profile.id, next: "/shift180" });
    // Une vraie navigation : la réponse est une redirection vers Enflesh et
    // pose un cookie, ce qu'une navigation interne ne ferait pas.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/api/enflesh/authorize?${params.toString()}`);
  }

  async function sendCode(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNote(null);
    try {
      const response = await fetch("/api/enflesh/link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ticket: code.trim() }),
      });
      if (response.ok) {
        setCode("");
        await load();
      } else if (response.status === 401) {
        setView({ kind: "connect", again: true });
      } else {
        setNote(
          response.status >= 500 || response.status === 429
            ? "Shift180 ne répond pas. Garde ton code et réessaie dans un instant."
            : "Ce code n'est pas accepté. Il ne sert qu'une fois et dure 15 minutes : crées-en un nouveau dans Shift180.",
        );
      }
    } catch {
      setNote("Pas de réseau. Ton code n'a pas été envoyé.");
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    setNote(null);
    try {
      const response = await fetch("/api/enflesh/unlink", { method: "DELETE" });
      const body = (await response.json().catch(() => null)) as { remote?: boolean } | null;
      if (response.ok) {
        setView({ kind: "connect", again: false });
        setNote(
          body?.remote === false
            ? "Déconnecté de DevNet. Pour retirer aussi l'accès, ouvre les connexions de ton compte Enflesh."
            : "Déconnecté. DevNet ne lit plus ta progression.",
        );
      } else {
        setNote("La déconnexion n'a pas abouti. Réessaie.");
      }
    } catch {
      setNote("Pas de réseau. Tu es toujours connecté.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell title="Shift180" path="~/shift180">
      <div className="s18">
        {note ? <p className="s18-note" role="status">{note}</p> : null}

        {view.kind === "loading" ? (
          <div className="s18-hero" role="status" aria-label="Lecture de ta progression">
            <span className="skeleton s18-sk" />
            <DayGrid done={0} total={180} current={null} />
          </div>
        ) : view.kind === "ok" ? (
          <Board progress={view.progress} busy={busy} onRefresh={() => void load()} onDisconnect={() => void disconnect()} />
        ) : view.kind === "code" ? (
          <section className="s18-step">
            <HouseArt file="cle" size={116} />
            <h2 className="disp">Ton code Shift180</h2>
            <p>Dans Shift180, ouvre Connexions et crée un code. Il commence par lnk_ et dure 15 minutes.</p>
            <form onSubmit={sendCode}>
              <input
                value={code}
                onChange={(event) => setCode(event.target.value)}
                aria-label="Code de liaison Shift180"
                placeholder="lnk_"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={128}
              />
              <button type="submit" className="btn pri" disabled={busy || !code.trim().startsWith("lnk_")}>
                {busy ? "Vérification…" : "Relier"}
              </button>
            </form>
            <button type="button" className="s18-quiet" disabled={busy} onClick={() => void disconnect()}>
              Annuler la connexion
            </button>
          </section>
        ) : (
          <section className="s18-step">
            <HouseArt file={view.kind === "connect" ? "fusee" : view.kind === "closed" ? "bug-dodo" : "canard-pluie"} size={132} />
            <h2 className="disp">
              {view.kind === "connect"
                ? view.again ? "Reconnecte Shift180" : "Tes 180 jours, ici"
                : view.kind === "closed" ? "Pas encore ouvert"
                : view.offline ? "Pas de réseau" : "Shift180 ne répond pas"}
            </h2>
            <p>
              {view.kind === "connect"
                ? view.again
                  ? "L'accès a expiré ou a été retiré. Ta progression est intacte dans Shift180."
                  : "Relie ton compte pour voir ton jour, ta série et le chemin qui reste. DevNet lit, il ne modifie rien."
                : view.kind === "closed"
                  ? "La liaison avec Shift180 n'est pas encore activée sur DevNet."
                  : "Ta progression n'est pas perdue, elle est dans Shift180."}
            </p>
            {view.kind === "connect" ? (
              <button type="button" className="btn pri" disabled={!profile} onClick={connect}>Connecter Shift180</button>
            ) : view.kind === "down" ? (
              <button type="button" className="btn pri" onClick={() => void load()}>Réessayer</button>
            ) : null}
          </section>
        )}
      </div>
    </AppShell>
  );
}

function Board({ progress, busy, onRefresh, onDisconnect }: { progress: Progress; busy: boolean; onRefresh: () => void; onDisconnect: () => void }) {
  const { completedCount, totalDays, currentDay, calendarStreak, lastCompletedDay, updatedAt } = progress;
  const finished = completedCount >= totalDays;
  return (
    <>
      <section className="s18-hero">
        <h2 className="disp">
          {finished ? "Les 180 jours sont faits" : <>Jour <b>{currentDay}</b></>}
        </h2>
        <p>
          {completedCount === 0
            ? `${totalDays} jours devant toi.`
            : finished
              ? "Tu es allé au bout."
              : `${days(completedCount)} validé${completedCount > 1 ? "s" : ""}, ${totalDays - completedCount} à venir.`}
        </p>
        <DayGrid done={completedCount} total={totalDays} current={finished ? null : currentDay} />
      </section>
      <dl className="s18-facts">
        <div style={{ "--bgc": "var(--av-4)", "--fgc": "var(--av-4-fg)" } as CSSProperties}>
          <dt>Série</dt>
          <dd>{days(calendarStreak)}</dd>
        </div>
        <div style={{ "--bgc": "var(--av-2)", "--fgc": "var(--av-2-fg)" } as CSSProperties}>
          <dt>Dernier validé</dt>
          <dd>{lastCompletedDay === null ? "Aucun" : `Jour ${lastCompletedDay}`}</dd>
        </div>
      </dl>
      <div className="s18-foot">
        <span>
          {updatedAt
            ? `Mis à jour le ${new Date(updatedAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`
            : "Lu dans ton compte Shift180"}
        </span>
        <button type="button" className="s18-quiet" onClick={onRefresh}>Actualiser</button>
        <button type="button" className="s18-quiet" disabled={busy} onClick={onDisconnect}>
          {busy ? "Déconnexion…" : "Déconnecter"}
        </button>
      </div>
    </>
  );
}

/**
 * Le parcours entier, un carré par jour. Les jours s'ouvrent l'un après
 * l'autre dans Shift180 : le nombre de jours validés suffit à les placer.
 */
function DayGrid({ done, total, current }: { done: number; total: number; current: number | null }) {
  return (
    <div className="s18-grid" role="img" aria-label={`${done} jours validés sur ${total}`}>
      {Array.from({ length: total }, (_, index) => (
        <i key={index} data-on={index < done || undefined} data-now={index + 1 === current || undefined} />
      ))}
    </div>
  );
}
