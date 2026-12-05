"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/Icon";
import {
  APP_VERSION,
  FEEDBACK_KINDS,
  buildDiagnostics,
  getFeedbackSnapshot,
  retryPendingFeedback,
  submitFeedback,
  subscribeFeedback,
  type FeedbackDiagnostics,
  type FeedbackKind,
  type FeedbackTicket,
} from "@/lib/feedback";
import {
  hasAnalyticsConsent,
  subscribeConsent,
} from "@/lib/telemetry";

const dateFormat = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const EMPTY_TICKETS: FeedbackTicket[] = [];

export function FeedbackCenter() {
  const tickets = useSyncExternalStore(
    subscribeFeedback,
    getFeedbackSnapshot,
    () => EMPTY_TICKETS,
  );
  const consent = useSyncExternalStore(
    subscribeConsent,
    hasAnalyticsConsent,
    () => false,
  );

  const [kind, setKind] = useState<FeedbackKind>("bug");
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);
  const [diagnostics, setDiagnostics] = useState<FeedbackDiagnostics | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    void retryPendingFeedback();
  }, []);

  function toggleDiagnostics(checked: boolean) {
    setIncludeDiagnostics(checked);
    setDiagnostics(checked ? buildDiagnostics(window.location.pathname) : null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setError("");

    if (message.trim().length < 10) {
      setError("Décris le problème en une phrase au moins (10 caractères).");
      return;
    }

    setBusy(true);
    // On ne peut pas déduire `window` au rendu : le chemin est lu au geste.
    const result = await submitFeedback({
      kind,
      message,
      contact,
      includeDiagnostics,
      screen: window.location.pathname,
    });
    setBusy(false);

    if (result.error && !result.queued) {
      setError(result.error);
      return;
    }

    setMessage("");
    setNotice(
      result.queued
        ? `Retour ${result.ticket.reference} conservé sur cet appareil. Il partira automatiquement dès que le serveur répondra.`
        : `Retour ${result.ticket.reference} reçu. Garde cette référence si tu veux suivre la réponse.`,
    );
    if (result.queued) setError(result.error ?? "");
  }

  return (
    <div className="mx-auto w-full max-w-[760px] px-5 py-8 sm:py-10">
      <p className="label prompt-label text-signal">Qualité</p>
      <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-chalk sm:text-4xl">
        Signaler un bug, proposer une idée
      </h1>
      <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-chalk-2">
        Un écran qui casse, un bouton qui ne répond pas, une fonction qui
        manque : dis-le ici. Le message est enregistré sur cet appareil
        d&apos;abord, puis envoyé — une coupure réseau ne l&apos;efface pas.
      </p>

      <section
        className={`mt-6 rounded-(--radius-card) border p-4 ${
          consent ? "border-line-2 bg-surface" : "border-warn/40 bg-surface-2"
        }`}
        aria-labelledby="feedback-measure-title"
      >
        <h2
          id="feedback-measure-title"
          className="flex items-center gap-2 font-display text-lg font-bold text-chalk"
        >
          <Icon name={consent ? "activity" : "info"} size={18} strokeWidth={2} />
          {consent ? "Mesure d'audience active" : "Mesure d'audience désactivée"}
        </h2>
        <p className="mt-1 max-w-[62ch] text-13 leading-relaxed text-chalk-2">
          {consent
            ? "Les gestes anonymes (écran vu, bouton utilisé, erreur, lenteur) sont conservés sur cet appareil et peuvent accompagner ton diagnostic."
            : "Sans mesure d'audience, DevNet ne conserve aucun geste sur cet appareil. Tu peux tout de même envoyer un retour ; le diagnostic sera limité à l'écran et à la version."}
        </p>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event("devnet:cookie-settings"))}
          className="mt-3 inline-flex min-h-(--h-tap) items-center gap-2 rounded-(--radius-input) border border-line-3 bg-surface px-4 text-13 font-bold text-chalk hover:border-signal"
        >
          {consent ? "Modifier mes choix" : "Activer la mesure d'audience"}
          <Icon name="chevron-right" size={14} />
        </button>
      </section>

      <form
        id="feedback-form"
        onSubmit={(event) => void handleSubmit(event)}
        className="mt-6 rounded-(--radius-card) card-flat p-4 sm:p-6"
      >
        <fieldset>
          <legend className="font-display text-lg font-bold text-chalk">
            Catégorie
          </legend>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {FEEDBACK_KINDS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setKind(item.value)}
                aria-pressed={kind === item.value}
                className={`flex min-h-(--h-tap) flex-col items-start rounded-(--radius-input) border px-3 py-2 text-left text-13 font-semibold ${
                  kind === item.value
                    ? "border-signal bg-signal text-void"
                    : "border-line-3 bg-surface text-chalk hover:border-signal"
                }`}
              >
                {item.label}
                <span
                  className={`mt-0.5 text-12 font-normal leading-snug ${
                    kind === item.value ? "text-void/80" : "text-chalk-4"
                  }`}
                >
                  {item.hint}
                </span>
              </button>
            ))}
          </div>
        </fieldset>

        <div className="mt-5">
          <label htmlFor="feedback-message" className="text-13 font-semibold text-chalk">
            Ce qui s&apos;est passé
          </label>
          <p id="feedback-message-hint" className="mt-1 text-12 text-chalk-4">
            L&apos;écran, le geste, ce que tu attendais. 4 000 caractères au
            maximum. N&apos;inclus ni mot de passe ni message privé.
          </p>
          <textarea
            id="feedback-message"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            maxLength={4000}
            rows={6}
            required
            aria-describedby="feedback-message-hint"
            className="mt-2 w-full rounded-(--radius-input) border border-line-2 bg-surface px-3 py-2.5 text-sm leading-relaxed text-chalk outline-none focus-visible:border-signal"
            placeholder="Ex. : sur /feed, le bouton « Publier » reste grisé après l'ajout d'un titre."
          />
          <p className="mt-1 text-right font-mono text-12 text-chalk-4 tnum">
            {message.length} / 4000
          </p>
        </div>

        <div className="mt-2">
          <label htmlFor="feedback-contact" className="text-13 font-semibold text-chalk">
            Moyen de te répondre <span className="font-normal text-chalk-4">(facultatif)</span>
          </label>
          <input
            id="feedback-contact"
            value={contact}
            onChange={(event) => setContact(event.target.value)}
            maxLength={200}
            className="mt-2 h-(--h-tap) w-full rounded-(--radius-input) border border-line-2 bg-surface px-3 text-sm text-chalk outline-none focus-visible:border-signal"
            placeholder="Pseudo DevNet, adresse de contact…"
          />
        </div>

        <label className="mt-4 flex min-h-(--h-tap) items-start gap-3 border-t border-line-2 pt-4">
          <input
            type="checkbox"
            checked={includeDiagnostics}
            onChange={(event) => toggleDiagnostics(event.target.checked)}
            className="mt-1 size-5 shrink-0 accent-(--color-signal)"
          />
          <span>
            <span className="block text-13 font-semibold text-chalk">
              Joindre un diagnostic technique
            </span>
            <span className="mt-1 block text-12 leading-relaxed text-chalk-4">
              Écran normalisé, version, taille d&apos;affichage, type de réseau et
              trois dernières erreurs. Rien de nominatif.
            </span>
          </span>
        </label>

        {includeDiagnostics && diagnostics ? (
          <details className="mt-3 rounded-(--radius-input) border border-line-2 p-3">
            <summary className="cursor-pointer text-13 font-semibold text-chalk-2">
              Voir exactement ce qui part
            </summary>
            <pre className="mt-2 overflow-x-auto rounded bg-ink p-3 font-mono text-12 leading-relaxed text-chalk-2">
              <code>{JSON.stringify(diagnostics, null, 2)}</code>
            </pre>
            <p className="mt-2 text-12 text-chalk-4">
              Version {APP_VERSION} · écran {diagnostics.screen}
            </p>
          </details>
        ) : null}

        {error ? (
          <p role="alert" className="mt-4 text-13 text-warn">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="mt-4 text-13 text-ok">
            {notice}
          </p>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={busy}
            className="lift-press inline-flex h-(--h-tap) items-center justify-center gap-2 rounded-(--radius-input) border border-signal bg-signal px-5 text-13 font-bold text-void shadow-sh-2 disabled:opacity-60"
          >
            <Icon name="send" size={16} />
            {busy ? "Envoi…" : "Envoyer le retour"}
          </button>
          <Link
            href="/settings/developpeur"
            className="inline-flex min-h-(--h-tap) items-center gap-1 text-13 font-semibold text-signal hover:underline"
          >
            Voir la console développeur
            <Icon name="chevron-right" size={14} />
          </Link>
        </div>
      </form>

      <section className="mt-8" aria-labelledby="feedback-history-title">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="feedback-history-title"
            className="font-display text-lg font-bold text-chalk"
          >
            Mes retours sur cet appareil
          </h2>
          <p className="font-mono text-12 text-chalk-4">
            {tickets.length} / 20
          </p>
        </div>

        {tickets.length === 0 ? (
          <p className="mt-3 rounded-(--radius-card) border border-line-2 bg-surface p-4 text-13 text-chalk-3">
            Aucun retour pour le moment. Un envoi réussi comme un envoi en
            attente apparaîtra ici.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-line-2 rounded-(--radius-card) card-flat">
            {tickets.map((ticket) => (
              <li key={ticket.reference} className="p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="tag">{ticket.kind === "bug" ? "bug" : ticket.kind}</span>
                    <span className="font-mono text-12 text-chalk-4">
                      {ticket.reference}
                    </span>
                  </div>
                  <span
                    className={`font-mono text-12 ${
                      ticket.status === "sent" ? "text-ok" : "text-warn"
                    }`}
                  >
                    {ticket.status === "sent" ? "envoyé" : "en attente"}
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-wrap break-words text-13 leading-relaxed text-chalk-2">
                  {ticket.message}
                </p>
                <p className="mt-2 font-mono text-12 text-chalk-4">
                  {dateFormat.format(new Date(ticket.at))} · {ticket.screen}
                  {ticket.diagnostics ? " · diagnostic joint" : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
