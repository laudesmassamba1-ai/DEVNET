"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

/**
 * Automatisations — `/admin/automation`.
 *
 * L'écran lit le Worker déployé, pas une copie locale. Trois règles :
 *
 *  - **Aucun chiffre inventé.** Les compteurs et les lignes viennent de
 *    `/internal/status` et `/internal/usage` du Worker.
 *  - **Une absence est dite.** Sans jeton côté application, l'écran explique
 *    quoi configurer au lieu d'afficher « tout va bien ».
 *  - **Le rejeu est explicite.** Un bouton par événement, jamais un rejeu
 *    automatique en boucle.
 */

type RecentEvent = {
  id: string;
  type: string;
  version: number;
  status: string;
  attempts: number;
  updated_at: number;
  last_error: string | null;
  workflow_id: string | null;
};

type AutomationState = {
  configured: boolean;
  reachable?: boolean;
  baseUrl?: string;
  error?: string;
  status?: {
    environment?: string;
    schemaVersion?: string;
    events?: { status: string; n: number }[];
    deadLetter?: number;
    recent?: RecentEvent[];
  };
  usage?: { usage?: { day: string; metric: string; count: number }[] };
};

const FILTERS = [
  { key: "all", label: "Tous" },
  { key: "processing", label: "En cours" },
  { key: "completed", label: "Réussis" },
  { key: "failed", label: "En erreur" },
  { key: "retrying", label: "En attente" },
  { key: "received", label: "Reçus" },
  { key: "review", label: "À examiner" },
] as const;

type FilterKey = (typeof FILTERS)[number]["key"];

const STATUS_LABEL: Record<string, string> = {
  received: "reçu",
  processing: "en cours",
  completed: "réussi",
  retrying: "en attente",
  failed: "en erreur",
  dead_letter: "abandonné",
};

function statusTone(status: string): string {
  if (status === "completed") return "text-ok border-ok";
  if (status === "failed" || status === "dead_letter") return "text-danger border-danger";
  if (status === "processing" || status === "retrying") return "text-signal border-signal";
  return "text-chalk-3 border-line-3";
}

function matches(event: RecentEvent, filter: FilterKey): boolean {
  if (filter === "all") return true;
  if (filter === "review") return event.status === "failed" || event.status === "dead_letter";
  return event.status === filter;
}

function formatWhen(epoch: number): string {
  if (!Number.isFinite(epoch)) return "—";
  return new Date(epoch).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function AdminAutomation() {
  const [data, setData] = useState<AutomationState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/automation", { cache: "no-store" });
      const body = (await response.json()) as AutomationState;
      setData(body);
      if (!response.ok) setError(body.error ?? "automatisation indisponible");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "chargement impossible");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const recent = useMemo(() => data?.status?.recent ?? [], [data]);
  const filtered = useMemo(() => recent.filter((event) => matches(event, filter)), [recent, filter]);
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of data?.status?.events ?? []) map.set(row.status, row.n);
    return map;
  }, [data]);

  async function replay(eventId: string) {
    setBusy(eventId);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/automation", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ eventId }),
      });
      const body = (await response.json()) as { status?: string; error?: string };
      if (!response.ok) {
        setNotice(body.error ?? "rejeu refusé");
      } else {
        setNotice("événement remis en file");
        await load();
      }
    } catch (replayError) {
      setNotice(replayError instanceof Error ? replayError.message : "rejeu impossible");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="mx-auto w-full max-w-5xl px-(--gutter) py-8">
      <p className="mb-6 text-13 text-chalk-3">
        Worker Cloudflare, workflows et boîte d&apos;envoi — données réelles, sans démonstration.
      </p>

      {loading ? (
        <p className="text-13 text-chalk-3">Lecture du Worker…</p>
      ) : data?.configured === false ? (
        <div className="rounded-(--radius-card) border border-line-2 p-5">
          <p className="text-15 font-semibold text-chalk">Automatisation non configurée</p>
          <p className="mt-2 text-13 text-chalk-3">
            {data?.error ?? "jeton d'administration absent"}. Ajouter <code className="text-chalk">AUTOMATION_ADMIN_TOKEN</code> et,
            si nécessaire, <code className="text-chalk">DEVNET_AUTOMATION_URL</code> aux variables
            serveur, puis recharger.
          </p>
        </div>
      ) : error && !data?.reachable ? (
        <div className="rounded-(--radius-card) border border-danger p-5">
          <p className="text-15 font-semibold text-danger">Worker injoignable</p>
          <p className="mt-2 text-13 text-chalk-3">{error}</p>
          <p className="mt-1 text-12 text-chalk-3">{data?.baseUrl}</p>
        </div>
      ) : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Metric label="En cours" value={counts.get("processing") ?? 0} />
            <Metric label="Réussis" value={counts.get("completed") ?? 0} />
            <Metric label="En erreur" value={counts.get("failed") ?? 0} />
            <Metric label="Abandonnés" value={data?.status?.deadLetter ?? 0} />
          </div>

          <div className="mb-3 flex flex-wrap gap-1">
            {FILTERS.map((entry) => (
              <button
                key={entry.key}
                type="button"
                onClick={() => setFilter(entry.key)}
                aria-pressed={filter === entry.key}
                className={`min-h-9 rounded-(--radius-input) border px-3 text-12 transition-colors ${
                  filter === entry.key
                    ? "border-signal text-signal"
                    : "border-line-2 text-chalk-3 hover:text-chalk"
                }`}
              >
                {entry.label}
              </button>
            ))}
          </div>

          {notice && <p className="mb-3 text-13 text-signal">{notice}</p>}

          <div className="overflow-x-auto rounded-(--radius-card) border border-line-2">
            <table className="w-full min-w-2xl text-left text-13">
              <thead className="border-b border-line-2 text-12 text-chalk-3">
                <tr>
                  <th className="px-3 py-2 font-medium">Type</th>
                  <th className="px-3 py-2 font-medium">Statut</th>
                  <th className="px-3 py-2 font-medium">Tentatives</th>
                  <th className="px-3 py-2 font-medium">Mis à jour</th>
                  <th className="px-3 py-2 font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-chalk-3">
                      Aucun événement dans ce filtre.
                    </td>
                  </tr>
                ) : (
                  filtered.map((event) => (
                    <tr key={event.id} className="border-b border-line-2 last:border-0">
                      <td className="px-3 py-2">
                        <span className="text-chalk">{event.type}</span>
                        <span className="ml-1 text-chalk-3">@{event.version}</span>
                        {event.last_error && (
                          <span className="block max-w-64 truncate text-11 text-danger" title={event.last_error}>
                            {event.last_error}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-block rounded-full border px-2 py-0.5 text-11 ${statusTone(event.status)}`}
                        >
                          {STATUS_LABEL[event.status] ?? event.status}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-chalk-3">{event.attempts}</td>
                      <td className="px-3 py-2 text-chalk-3">{formatWhen(event.updated_at)}</td>
                      <td className="px-3 py-2">
                        {event.status === "failed" || event.status === "dead_letter" ? (
                          <button
                            type="button"
                            onClick={() => void replay(event.id)}
                            disabled={busy === event.id}
                            className="min-h-8 rounded-(--radius-input) border border-line-2 px-2 text-12 text-chalk hover:border-signal hover:text-signal disabled:opacity-50"
                          >
                            {busy === event.id ? "…" : "Rejouer"}
                          </button>
                        ) : (
                          <span className="text-chalk-3">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <p className="mt-4 text-12 text-chalk-3">
            Environnement : {data?.status?.environment ?? "—"} · schéma{" "}
            {data?.status?.schemaVersion ?? "—"} · {data?.status?.recent?.length ?? 0} événements récents.
          </p>
        </>
      )}
    </section>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-(--radius-card) border border-line-2 p-4">
      <p className="text-12 text-chalk-3">{label}</p>
      <p className="mt-1 text-24 font-semibold text-chalk">{value}</p>
    </div>
  );
}
