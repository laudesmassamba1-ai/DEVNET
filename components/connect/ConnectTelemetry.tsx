"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import {
  count,
  dayLabel,
  getJson,
  percent,
  since,
  type TelemetryEvent,
  type TelemetryPayload,
} from "@/lib/connect";
import { DailyBars, Empty, Kpi, LoadState, Panel, SectionHeader, ShareBar } from "./ui";

const KINDS = [
  "all",
  "error",
  "action",
  "screen",
  "session",
  "performance",
  "network",
] as const;

/**
 * La télémétrie brute et agrégée.
 *
 * Ce qui est montré : des noms d'événements, des écrans normalisés et des
 * identifiants de session tronqués. Ce qui n'est **pas** montré : aucun texte
 * saisi, aucun pseudo, aucune adresse — le schéma d'ingestion ne les collecte
 * pas.
 */
export function ConnectTelemetry() {
  const [data, setData] = useState<TelemetryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [kind, setKind] = useState<(typeof KINDS)[number]>("all");
  const [query, setQuery] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getJson<TelemetryPayload>("/api/admin/telemetry")
      .then((payload) => {
        if (cancelled) return;
        setData(payload);
        setError("");
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Télémétrie indisponible.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  // Réarmé au clic, pas dans l'effet : voir ConnectOverview.
  function reload() {
    setLoading(true);
    setRefresh((value) => value + 1);
  }

  const needle = query.trim().toLowerCase();
  const events: TelemetryEvent[] = (data?.recent ?? []).filter((event) => {
    if (kind !== "all" && event.kind !== kind) return false;
    if (!needle) return true;
    return `${event.name} ${event.screen}`.toLowerCase().includes(needle);
  });
  const crashFree =
    data && data.totals.sessions > 0
      ? data.totals.crash_free_sessions / data.totals.sessions
      : null;

  return (
    <div className="space-y-4">
      <SectionHeader
        eyebrow="Observabilité"
        title="Télémétrie"
        description="Sessions, erreurs, écrans et gestes sur 30 jours, puis le flux d'événements récents. Les identifiants de session sont pseudonymes ; rien de saisi n'est stocké."
        actions={
          <button
            type="button"
            onClick={reload}
            className="inline-flex min-h-(--h-tap) items-center gap-2 rounded-(--radius-input)
              border border-line-3 px-3 text-12 font-semibold text-chalk-2 hover:border-signal"
          >
            <Icon name="refresh" size={14} /> Relire
          </button>
        }
      />

      <LoadState loading={loading} error={error} onRetry={reload} />

      {data ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
            <Kpi label="Événements" value={count(data.totals.events)} hint="30 j" />
            <Kpi label="Sessions" value={count(data.totals.sessions)} hint={`${count(data.totals.users)} comptes`} />
            <Kpi
              label="Sans erreur"
              value={crashFree === null ? "—" : percent(crashFree)}
              hint={`${count(data.totals.crash_free_sessions)} / ${count(data.totals.sessions)}`}
              tone={crashFree === null ? "default" : crashFree > 0.98 ? "good" : crashFree > 0.9 ? "warn" : "danger"}
            />
            <Kpi label="Erreurs" value={count(data.totals.errors)} hint="événements d'erreur" tone={data.totals.errors > 0 ? "warn" : "good"} />
            <Kpi label="Écrans" value={count(data.totals.screens)} hint="vus distincts" />
            <Kpi
              label="Publication"
              value={count(data.funnel.post)}
              hint={`sur ${count(data.funnel.started)} sessions`}
              tone={data.funnel.started > 0 && data.funnel.post / data.funnel.started > 0.1 ? "good" : "default"}
            />
          </div>

          <Panel title="Quatorze derniers jours" hint="Barres claires : événements. Barres sourdes : sessions.">
            <DailyBars data={data.daily} />
          </Panel>

          <div className="grid gap-4 lg:grid-cols-3">
            <Panel title="Erreurs les plus vues" hint="Groupées par nom d'événement.">
              {data.errors.length === 0 ? (
                <Empty>Aucune erreur sur la fenêtre. C&apos;est une bonne nouvelle mesurable, pas une absence de données.</Empty>
              ) : (
                <ul className="space-y-2">
                  {data.errors.map((item) => (
                    <li key={item.name} className="border-b border-line-1 pb-2 last:border-0">
                      <p className="truncate font-mono text-12 text-chalk-2">{item.name}</p>
                      <p className="font-mono text-11 text-chalk-4">
                        {count(item.events)} fois · {count(item.sessions)} session(s)
                        {item.last_at ? ` · ${since(item.last_at)}` : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel title="Écrans" hint="Sessions ayant vu l'écran.">
              <ul className="space-y-2">
                {data.screens.slice(0, 8).map((screen) => (
                  <li key={screen.name} className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-mono text-12 text-chalk-2">{screen.name}</span>
                    <span className="shrink-0 font-mono text-12 text-chalk-4 tnum">{count(screen.sessions)}</span>
                  </li>
                ))}
              </ul>
            </Panel>

            <Panel title="Gestes" hint="Actions nommées, dédupliquées par session.">
              <ul className="space-y-2">
                {data.gestures.slice(0, 8).map((gesture) => (
                  <li key={gesture.name} className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-mono text-12 text-chalk-2">{gesture.name}</span>
                    <span className="shrink-0 font-mono text-12 text-chalk-4 tnum">{count(gesture.sessions)}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <Panel title="Entonnoir par geste" hint="Chaque marche est « a fait au moins une fois ».">
              <ul className="space-y-3">
                <ShareBar label="Session ouverte" value={data.funnel.started} total={data.funnel.started} />
                <ShareBar label="Écran vu" value={data.funnel.screen} total={data.funnel.started} />
                <ShareBar label="Action faite" value={data.funnel.action} total={data.funnel.started} />
                <ShareBar label="Publication créée" value={data.funnel.post} total={data.funnel.started} />
              </ul>
            </Panel>

            <Panel title="Événements récents" hint="120 derniers reçus, filtrables localement.">
              <div className="flex flex-wrap gap-2">
                <label className="flex min-w-0 flex-1 items-center gap-2 rounded-(--radius-input) border border-line-3 bg-surface-2 px-3">
                  <Icon name="search" size={14} className="text-chalk-4" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Nom ou écran"
                    aria-label="Filtrer les événements"
                    className="min-h-(--h-tap) w-full bg-transparent text-13 text-chalk placeholder:text-chalk-4"
                  />
                </label>
                <select
                  value={kind}
                  onChange={(event) => setKind(event.target.value as (typeof KINDS)[number])}
                  aria-label="Type d'événement"
                  className="min-h-(--h-tap) rounded-(--radius-input) border border-line-3 bg-surface-2 px-2 text-12 text-chalk-2"
                >
                  {KINDS.map((item) => (
                    <option key={item} value={item}>
                      {item === "all" ? "Tous les types" : item}
                    </option>
                  ))}
                </select>
              </div>

              <p className="mt-2 font-mono text-11 text-chalk-4">
                {events.length} événement(s) affiché(s) · fenêtre {data.windowDays} j ·
                lu {since(data.generatedAt)}
              </p>

              {events.length === 0 ? (
                <div className="mt-3">
                  <Empty>Aucun événement ne correspond au filtre.</Empty>
                </div>
              ) : (
                <div className="mt-2 max-h-96 overflow-y-auto">
                  <table className="w-full border-collapse text-left text-12">
                    <thead className="sticky top-0 bg-surface">
                      <tr className="border-b border-line-2 font-mono text-11 uppercase tracking-wider text-chalk-4">
                        <th scope="col" className="py-2 pr-2 font-normal">quand</th>
                        <th scope="col" className="px-2 py-2 font-normal">type</th>
                        <th scope="col" className="px-2 py-2 font-normal">événement</th>
                        <th scope="col" className="py-2 pl-2 font-normal">écran</th>
                      </tr>
                    </thead>
                    <tbody>
                      {events.slice(0, 60).map((event, index) => (
                        <tr
                          key={`${event.session_id}-${event.client_at}-${index}`}
                          className="border-b border-line-1"
                          title={Object.entries(event.props)
                            .slice(0, 6)
                            .map(([key, value]) => `${key}=${String(value)}`)
                            .join(" · ")}
                        >
                          <td className="whitespace-nowrap py-1.5 pr-2 font-mono text-chalk-4">
                            {dayLabel(event.client_at.slice(0, 10))} {event.client_at.slice(11, 19)}
                          </td>
                          <td className="px-2 py-1.5">
                            <span
                              className={`rounded-full border px-1.5 py-0.5 font-mono text-11 ${
                                event.kind === "error"
                                  ? "border-danger/40 text-danger"
                                  : "border-line-3 text-chalk-3"
                              }`}
                            >
                              {event.kind}
                            </span>
                          </td>
                          <td className="max-w-40 truncate px-2 py-1.5 font-mono text-chalk-2">
                            {event.name}
                          </td>
                          <td className="max-w-40 truncate py-1.5 pl-2 font-mono text-chalk-4">
                            {event.screen || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          </div>
        </>
      ) : null}
    </div>
  );
}
