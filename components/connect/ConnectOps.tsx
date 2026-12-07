"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import {
  bytes,
  count,
  dateTime,
  getJson,
  since,
  type AuditPayload,
  type ReportRow,
  type ReportsPayload,
  type SecurityPayload,
  type SystemPayload,
} from "@/lib/connect";
import { Empty, Kpi, LoadState, Panel, SectionHeader } from "./ui";

type OpsSection = "moderation" | "system" | "audit";

/**
 * Les trois écrans d'exploitation : signalements, santé et journal.
 *
 * Ils lisent les routes d'administration existantes ; la tour n'ajoute que
 * la mise en page et les gestes de décision. Une révocation de session ou le
 * classement d'un signalement sont journalisés par la route qui les exécute,
 * pas par cet écran.
 */
export function ConnectOps({ section }: { section: OpsSection }) {
  if (section === "moderation") return <Moderation />;
  if (section === "system") return <System />;
  return <Audit />;
}

function Moderation() {
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState<"open" | "all">("open");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await getJson<ReportsPayload>("/api/admin/reports");
      setReports(payload.reports);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Signalements indisponibles.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function decide(id: string, status: "resolved" | "dismissed") {
    if (busyId) return;
    setBusyId(id);
    setNotice("");
    try {
      await getJson("/api/admin/reports", {
        method: "PATCH",
        body: JSON.stringify({ id, status }),
      });
      setNotice(status === "resolved" ? "Signalement traité." : "Signalement écarté.");
      await load();
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "Classement impossible.");
    } finally {
      setBusyId("");
    }
  }

  const visible = reports.filter((report) => filter === "all" || report.status === "open");
  const open = reports.filter((report) => report.status === "open").length;

  return (
    <div className="space-y-4">
      <SectionHeader
        eyebrow="Confiance et sécurité"
        title="Modération"
        description="File des signalements, avec aperçu de la cible et statut. Classer un signalement ne supprime pas le contenu : la suppression de compte et le retrait de contenu restent des gestes distincts, journalisés."
        actions={
          <div className="flex gap-1 rounded-(--radius-input) border border-line-3 p-1">
            {(["open", "all"] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setFilter(value)}
                aria-pressed={filter === value}
                className={`min-h-(--h-tap) rounded-(--radius-pill) px-3 text-12 font-semibold ${
                  filter === value ? "bg-signal text-void" : "text-chalk-3 hover:text-chalk"
                }`}
              >
                {value === "open" ? "Ouverts" : "Tous"}
              </button>
            ))}
          </div>
        }
      />

      <LoadState loading={loading} error={error} onRetry={() => void load()} />
      {notice ? (
        <p role="status" className="rounded-(--radius-input) border border-line-2 bg-surface px-4 py-3 text-13 text-chalk-2">
          {notice}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi label="Ouverts" value={count(open)} tone={open > 0 ? "warn" : "good"} />
        <Kpi label="Total" value={count(reports.length)} />
        <Kpi label="Traités" value={count(reports.filter((r) => r.status === "resolved").length)} />
        <Kpi label="Écartés" value={count(reports.filter((r) => r.status === "dismissed").length)} />
      </div>

      <Panel title="Signalements" hint={`${visible.length} ligne(s) affichée(s).`}>
        {visible.length === 0 ? (
          <Empty>Aucun signalement dans ce filtre.</Empty>
        ) : (
          <ul className="divide-y divide-line-1">
            {visible.slice(0, 60).map((report) => (
              <li key={report.id} className="py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full border px-2 py-0.5 font-mono text-11 ${
                      report.status === "open"
                        ? "border-warn/50 text-warn"
                        : "border-line-3 text-chalk-4"
                    }`}
                  >
                    {report.status}
                  </span>
                  <span className="font-mono text-12 text-chalk-3">{report.target_type}</span>
                  <span className="text-12 text-chalk-4">{report.reason}</span>
                  <span className="ml-auto font-mono text-11 text-chalk-4">
                    {since(report.created_at)}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 max-w-prose text-13 text-chalk-2">
                  {report.target_preview || "(aperçu indisponible)"}
                </p>
                <p className="mt-1 font-mono text-11 text-chalk-4">
                  signalé par @{report.reporter_pseudo}
                  {report.target_user_pseudo ? ` · cible @${report.target_user_pseudo}` : ""}
                </p>
                {report.status === "open" ? (
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => void decide(report.id, "resolved")}
                      disabled={busyId === report.id}
                      className="min-h-(--h-tap) rounded-(--radius-input) border border-signal px-3
                        text-12 font-semibold text-signal hover:bg-signal/10 disabled:opacity-40"
                    >
                      Traiter
                    </button>
                    <button
                      type="button"
                      onClick={() => void decide(report.id, "dismissed")}
                      disabled={busyId === report.id}
                      className="min-h-(--h-tap) rounded-(--radius-input) border border-line-3 px-3
                        text-12 font-semibold text-chalk-3 hover:border-chalk-3 disabled:opacity-40"
                    >
                      Écarter
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function System() {
  const [system, setSystem] = useState<SystemPayload | null>(null);
  const [security, setSecurity] = useState<SecurityPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const [systemResult, securityResult] = await Promise.allSettled([
      getJson<SystemPayload>("/api/admin/system"),
      getJson<SecurityPayload>("/api/admin/security"),
    ]);
    if (systemResult.status === "fulfilled") setSystem(systemResult.value);
    else setError(systemResult.reason instanceof Error ? systemResult.reason.message : "État système indisponible.");
    if (securityResult.status === "fulfilled") setSecurity(securityResult.value);
    setLoading(false);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function revoke(id: string) {
    if (busyId) return;
    setBusyId(id);
    setNotice("");
    try {
      await getJson("/api/admin/security", {
        method: "DELETE",
        body: JSON.stringify({ id }),
      });
      setNotice("Session révoquée et journalisée.");
      await load();
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "Révocation impossible.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="space-y-4">
      <SectionHeader
        eyebrow="Exploitation"
        title="Système"
        description="Disponibilité de la base, migrations, services configurés, sessions ouvertes et signaux de sécurité. Aucune valeur de secret ne sort du serveur : seulement « configuré » ou « absent »."
        actions={
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-(--h-tap) items-center gap-2 rounded-(--radius-input)
              border border-line-3 px-3 text-12 font-semibold text-chalk-2 hover:border-signal"
          >
            <Icon name="refresh" size={14} /> Relire
          </button>
        }
      />

      <LoadState loading={loading} error={error} onRetry={() => void load()} />
      {notice ? (
        <p role="status" className="rounded-(--radius-input) border border-line-2 bg-surface px-4 py-3 text-13 text-chalk-2">
          {notice}
        </p>
      ) : null}

      {system ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-6">
            <Kpi
              label="Base"
              value={system.database.ok ? `${system.database.latencyMs} ms` : "hors ligne"}
              tone={system.database.ok ? "good" : "danger"}
              hint={system.database.configured ? "configurée" : "absente"}
            />
            <Kpi label="Comptes" value={count(system.counts.users)} />
            <Kpi label="Publications" value={count(system.counts.posts)} />
            <Kpi label="Sessions actives" value={count(system.counts.sessions_active)} />
            <Kpi
              label="Signalements"
              value={count(system.counts.reports_open)}
              tone={(system.counts.reports_open ?? 0) > 0 ? "warn" : "good"}
            />
            <Kpi label="Taille base" value={bytes(system.sizeBytes)} hint={system.migration ? `migration ${system.migration}` : undefined} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Environnement" hint={dateTime(system.checkedAt)}>
              <dl className="space-y-2 text-13">
                <Row label="Région" value={system.region ?? "—"} />
                <Row label="Déploiement" value={system.environment ?? "local"} />
                <Row label="Dernière migration" value={system.migration ?? "—"} />
                <Row
                  label="Chaîne d'audit"
                  value={
                    security?.auditChain
                      ? security.auditChain.ok
                        ? `intègre (${security.auditChain.checked} entrées)`
                        : "rompue ou non vérifiable"
                      : "—"
                  }
                />
                <Row
                  label="Bruit d'authentification 24 h"
                  value={`${count(security?.signals.failedLogins24h)} échec(s) · ${count(security?.signals.bruteForce24h)} alerte(s)`}
                />
              </dl>
            </Panel>

            <Panel title="Services" hint="Seule la présence de configuration est révélée.">
              <ul className="grid grid-cols-2 gap-2">
                {Object.entries(system.services).map(([name, ready]) => (
                  <li
                    key={name}
                    className="flex items-center justify-between gap-2 rounded-(--radius-input) bg-surface-2 px-3 py-2"
                  >
                    <span className="truncate font-mono text-12 text-chalk-2">{name}</span>
                    <span className={`font-mono text-11 ${ready ? "text-signal" : "text-chalk-4"}`}>
                      {ready ? "prêt" : "absent"}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>

          <Panel title="Sessions récentes" hint="Cinquante dernières. Révoquer coupe l'accès immédiatement.">
            {!security || security.sessions.length === 0 ? (
              <Empty>Aucune session lisible.</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-2xl border-collapse text-left text-12">
                  <thead>
                    <tr className="border-b border-line-2 font-mono text-11 uppercase tracking-wider text-chalk-4">
                      <th scope="col" className="py-2 pr-2 font-normal">compte</th>
                      <th scope="col" className="px-2 py-2 font-normal">ouverte</th>
                      <th scope="col" className="px-2 py-2 font-normal">expire</th>
                      <th scope="col" className="px-2 py-2 font-normal">agent</th>
                      <th scope="col" className="py-2 pl-2 text-right font-normal">état</th>
                    </tr>
                  </thead>
                  <tbody>
                    {security.sessions.slice(0, 20).map((session) => (
                      <tr key={session.id} className="border-b border-line-1">
                        <td className="py-2 pr-2">
                          <p className="text-chalk">{session.prenom}</p>
                          <p className="font-mono text-11 text-chalk-4">@{session.pseudo}</p>
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 font-mono text-11 text-chalk-4">
                          {since(session.created_at)}
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 font-mono text-11 text-chalk-4">
                          {dateTime(session.expires_at)}
                        </td>
                        <td className="max-w-48 truncate px-2 py-2 font-mono text-11 text-chalk-4">
                          {session.user_agent ?? "—"}
                        </td>
                        <td className="py-2 pl-2 text-right">
                          {session.active ? (
                            <button
                              type="button"
                              onClick={() => void revoke(session.id)}
                              disabled={busyId === session.id}
                              className="rounded-(--radius-input) border border-line-3 px-2 py-1
                                text-11 font-semibold text-chalk-3 hover:border-danger hover:text-danger disabled:opacity-40"
                            >
                              {busyId === session.id ? "…" : "Révoquer"}
                            </button>
                          ) : (
                            <span className="font-mono text-11 text-chalk-4">expirée</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel title="Signaux de sécurité" hint="Derniers événements, tous niveaux.">
            {!security || security.alerts.length === 0 ? (
              <Empty>Aucun signal récent.</Empty>
            ) : (
              <ul className="divide-y divide-line-1">
                {security.alerts.slice(0, 12).map((alert) => (
                  <li key={alert.id} className="flex flex-wrap items-center gap-2 py-2 text-12">
                    <span
                      className={`size-1.5 rounded-full ${
                        alert.severity === "critical"
                          ? "bg-danger"
                          : alert.severity === "warning"
                            ? "bg-warn"
                            : "bg-chalk-4"
                      }`}
                    />
                    <span className="font-mono text-chalk-3">{alert.kind}</span>
                    <span className="min-w-0 flex-1 truncate text-chalk-2">{alert.subject}</span>
                    <span className="font-mono text-11 text-chalk-4">{since(alert.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </>
      ) : null}
    </div>
  );
}

function Audit() {
  const [data, setData] = useState<AuditPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await getJson<AuditPayload>("/api/admin/audit"));
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Journal indisponible.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  return (
    <div className="space-y-4">
      <SectionHeader
        eyebrow="Preuve"
        title="Journal d'audit"
        description="Décisions d'administration, append-only et chaînées par hachage. Chaque ligne dit qui a agi, sur quoi, et quand ; la chaîne permet de détecter une réécriture."
        actions={
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-(--h-tap) items-center gap-2 rounded-(--radius-input)
              border border-line-3 px-3 text-12 font-semibold text-chalk-2 hover:border-signal"
          >
            <Icon name="refresh" size={14} /> Relire
          </button>
        }
      />

      <LoadState loading={loading} error={error} onRetry={() => void load()} />

      {data ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Kpi label="Entrées" value={count(data.entries.length)} hint="250 dernières" />
            <Kpi
              label="Chaîne"
              value={data.chain ? (data.chain.ok ? "intègre" : "rompue") : "—"}
              tone={data.chain ? (data.chain.ok ? "good" : "danger") : "default"}
              hint={data.chain ? `${data.chain.checked} vérifiée(s)` : "non vérifiée"}
            />
            <Kpi
              label="Dernière décision"
              value={data.entries[0] ? since(data.entries[0].created_at) : "—"}
            />
            <Kpi label="Acteurs" value={count(new Set(data.entries.map((entry) => entry.actor_pseudo ?? "—")).size)} />
          </div>

          <Panel title="Décisions" hint="De la plus récente à la plus ancienne.">
            {data.entries.length === 0 ? (
              <Empty>Journal vide.</Empty>
            ) : (
              <div className="max-h-96 overflow-y-auto">
                <table className="w-full border-collapse text-left text-12">
                  <thead className="sticky top-0 bg-surface">
                    <tr className="border-b border-line-2 font-mono text-11 uppercase tracking-wider text-chalk-4">
                      <th scope="col" className="py-2 pr-2 font-normal">quand</th>
                      <th scope="col" className="px-2 py-2 font-normal">acteur</th>
                      <th scope="col" className="px-2 py-2 font-normal">action</th>
                      <th scope="col" className="px-2 py-2 font-normal">cible</th>
                      <th scope="col" className="py-2 pl-2 font-normal">détails</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.entries.map((entry) => (
                      <tr key={entry.id} className="border-b border-line-1">
                        <td className="whitespace-nowrap py-2 pr-2 font-mono text-11 text-chalk-4">
                          {dateTime(entry.created_at)}
                        </td>
                        <td className="px-2 py-2 font-mono text-11 text-chalk-2">
                          {entry.actor_pseudo ? `@${entry.actor_pseudo}` : "système"}
                        </td>
                        <td className="px-2 py-2 font-mono text-11 text-chalk-2">{entry.action}</td>
                        <td className="px-2 py-2 font-mono text-11 text-chalk-4">
                          {entry.target_type}:{entry.target_id.slice(0, 8)}
                        </td>
                        <td className="max-w-64 truncate py-2 pl-2 font-mono text-11 text-chalk-4">
                          {JSON.stringify(entry.details)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </>
      ) : null}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line-1 pb-2 last:border-0">
      <dt className="text-chalk-3">{label}</dt>
      <dd className="max-w-72 truncate text-right font-mono text-12 text-chalk-2">{value}</dd>
    </div>
  );
}
