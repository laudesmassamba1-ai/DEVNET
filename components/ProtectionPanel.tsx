"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { SafetySettingsForm, type SafetyChoices } from "@/components/SafetySettingsForm";
import { EmptyState } from "@/components/Avatar";
import { Section } from "@/components/Section";
import { RowsSkeleton } from "@/components/Skeleton";
import { useToast } from "@/components/Toast";
import { REASONS } from "@/lib/reports";
import { formatDate } from "@/lib/utils";
import { isDemoMode } from "@/lib/backend";

/**
 * Protection du compte : ce que je bloque, ce que je mets en sourdine, et
 * les sanctions qui me concernent avec leur voie de recours.
 *
 * L'écran n'invente aucune action : chaque bouton appelle une RPC qui vérifie
 * l'identité en base. Un blocage n'est pas une sanction — il ne se voit pas
 * chez l'autre et ne remonte pas dans son historique.
 */

type Relation = { id: string; pseudo: string; created_at: string };
type Sanction = {
  id: string;
  kind: string;
  reason_code: string;
  status: string;
  starts_at: string;
  ends_at: string | null;
  issued_by_pseudo: string | null;
};

type Appeal = {
  id: string;
  sanction_id: string;
  message: string;
  status: "pending" | "upheld" | "overturned";
  decision_note: string;
  created_at: string;
  reviewed_at: string | null;
  sanction_kind: string;
  sanction_reason: string;
};

type Payload = {
  blocks: Relation[];
  mutes: Relation[];
  sanctions: Sanction[];
  appeals?: Appeal[];
  settings?: SafetyChoices | null;
};

const LABEL: Record<string, string> = {
  warning: "Avertissement",
  restrict: "Compte limité",
  suspend: "Compte suspendu",
  ban: "Compte banni",
};
const STATE: Record<string, string> = { active: "en cours", lifted: "levée", expired: "terminée" };
const ANSWER: Record<Appeal["status"], string> = { pending: "en attente", upheld: "décision maintenue", overturned: "décision annulée" };
const reasonOf = (code: string) => REASONS.find((one) => one.value === code)?.label ?? code;

async function read(): Promise<Payload> {
  const response = await fetch("/api/protection", { cache: "no-store" });
  const payload = (await response.json().catch(() => null)) as { error?: string } | null;
  if (!response.ok) throw new Error(payload?.error ?? "La lecture a échoué.");
  return payload as Payload;
}

export function ProtectionPanel() {
  const toast = useToast();
  const demo = isDemoMode();
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [appealFor, setAppealFor] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    if (demo) {
      setData({ blocks: [], mutes: [], sanctions: [], appeals: [] });
      setError(null);
      return;
    }
    try {
      setData(await read());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "La lecture a échoué.");
    }
  }, [demo]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement initial, pas une synchronisation
    void load();
  }, [load]);

  async function act(action: string, userId: string, success: string) {
    if (busy) return;
    setBusy(`${action}-${userId}`);
    try {
      const response = await fetch("/api/protection", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, userId }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { error?: string; protection?: Payload }
        | null;
      if (!response.ok) throw new Error(payload?.error ?? "Ça n’a pas marché. Réessaie.");
      if (payload?.protection) setData(payload.protection);
      toast(success);
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Ça n’a pas marché. Réessaie.", "err");
    } finally {
      setBusy(null);
    }
  }

  async function submitAppeal(sanctionId: string) {
    if (busy || message.trim().length < 10) return;
    setBusy(`appeal-${sanctionId}`);
    try {
      const response = await fetch("/api/sanctions/appeal", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sanctionId, message }),
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? "Le recours n’est pas parti. Réessaie.");
      setAppealFor(null);
      setMessage("");
      toast("Recours déposé");
      await load();
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Le recours n’est pas parti. Réessaie.", "err");
    } finally {
      setBusy(null);
    }
  }

  if (!data) {
    if (!error) return <RowsSkeleton />;
    return (
      <EmptyState
        title="Protection indisponible"
        art="coucou"
        hint="Vérifie ta connexion."
        action={<button type="button" className="btn soft" onClick={() => void load()}>Réessayer</button>}
      />
    );
  }

  const people = (rows: Relation[], action: "unblock" | "unmute", label: string, done: string) => (
    <ul className="dsec-rows">
      {rows.map((row) => (
        <li key={row.id} className="dsec-row">
          <span><b>@{row.pseudo || row.id.slice(0, 8)}</b></span>
          <button type="button" className="btn soft" disabled={busy !== null} onClick={() => void act(action, row.id, done)}>
            {label}
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="grid gap-3 px-4 pb-8">
      {demo ? (
        <p className="dsec-note">
          En démonstration, ces réglages ne s’enregistrent pas. <Link href="/settings">Retour aux réglages</Link>
        </p>
      ) : (
        <SafetySettingsForm initial={data.settings ?? null} />
      )}

      <Section
        icon="lock"
        title="Comptes bloqués"
        tone={3}
        aside={data.blocks.length || null}
        lead={data.blocks.length === 0 ? "Tu n’as bloqué personne. Un compte bloqué ne peut plus te contacter." : undefined}
      >
        {data.blocks.length > 0 ? people(data.blocks, "unblock", "Débloquer", "Compte débloqué") : null}
      </Section>

      <Section
        icon="belloff"
        title="En sourdine"
        tone={6}
        aside={data.mutes.length || null}
        lead={data.mutes.length === 0 ? "Tu n’as mis personne en sourdine. Tu ne verrais plus ses publications, sans que la personne le sache." : undefined}
      >
        {data.mutes.length > 0 ? people(data.mutes, "unmute", "Réactiver", "Sourdine retirée") : null}
      </Section>

      <Section
        icon="flag"
        title="Sanctions"
        tone={1}
        aside={data.sanctions.length || null}
        lead={data.sanctions.length === 0 ? "Aucune sanction sur ton compte." : undefined}
      >
        {data.sanctions.length > 0 ? (
          <ul className="dsec-rows">
            {data.sanctions.map((sanction) => (
              <li key={sanction.id} className="dsec-row flex-wrap">
                <span>
                  <b>{LABEL[sanction.kind] ?? sanction.kind}, {STATE[sanction.status] ?? sanction.status}</b>
                  <small>
                    {reasonOf(sanction.reason_code)} · {sanction.ends_at ? `jusqu’au ${formatDate(sanction.ends_at)}` : "sans date de fin"}
                  </small>
                </span>
                {sanction.status === "active" && appealFor !== sanction.id ? (
                  <button type="button" className="btn soft" onClick={() => setAppealFor(sanction.id)}>Contester</button>
                ) : null}
                {appealFor === sanction.id ? (
                  <form
                    className="fm w-full"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void submitAppeal(sanction.id);
                    }}
                  >
                    <label>
                      Pourquoi cette décision est une erreur
                      <textarea
                        value={message}
                        onChange={(event) => setMessage(event.target.value)}
                        rows={3}
                        minLength={10}
                        maxLength={2000}
                        className="cx-in"
                      />
                    </label>
                    <button type="submit" disabled={busy !== null || message.trim().length < 10} className="btn pri">Envoyer</button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </Section>

      {data.appeals && data.appeals.length > 0 ? (
        <Section icon="inbox" title="Mes recours" tone={5} aside={data.appeals.length}>
          <ul className="dsec-rows">
            {data.appeals.map((appeal) => (
              <li key={appeal.id} className="dsec-row">
                <span>
                  <b>{LABEL[appeal.sanction_kind] ?? appeal.sanction_kind}, {ANSWER[appeal.status] ?? appeal.status}</b>
                  <small>Envoyé le {formatDate(appeal.created_at)}{appeal.decision_note ? `. ${appeal.decision_note}` : ""}</small>
                </span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </div>
  );
}
