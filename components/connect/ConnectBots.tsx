"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { dateTime, getJson, since } from "@/lib/connect";
import { Empty, Kpi, LoadState, Panel, SectionHeader } from "./ui";

type BotRunRow = {
  id: string;
  trigger_kind: string;
  status: string;
  findings: number;
  critical: number;
  duration_ms: number;
  started_at: string;
  finished_at: string | null;
  actor_pseudo: string | null;
};

type BotFindingRow = {
  id: string;
  run_id: string;
  bot: string;
  severity: "info" | "warning" | "critical";
  title: string;
  detail: string;
  evidence: Record<string, unknown>;
  action: string;
  created_at: string;
  active: boolean;
};

type BotMeta = {
  id: string;
  name: string;
  role: string;
  mandate: string;
  cadence: string;
  autonomy: string;
};

type FleetPayload = {
  configured: boolean;
  roster: BotMeta[];
  runs: BotRunRow[];
  findings: BotFindingRow[];
  message?: string;
};

const SEVERITY: Record<string, { label: string; className: string; dot: string }> = {
  critical: { label: "critique", className: "text-danger", dot: "bg-danger" },
  warning: { label: "attention", className: "text-warn", dot: "bg-warn" },
  info: { label: "info", className: "text-chalk-3", dot: "bg-chalk-3" },
};

const STATUS: Record<string, string> = {
  ok: "text-signal",
  warning: "text-warn",
  critical: "text-danger",
  failed: "text-danger",
};

function botName(roster: BotMeta[], id: string): string {
  return roster.find((bot) => bot.id === id)?.name ?? id;
}

/**
 * La flotte de bots.
 *
 * Les cartes décrivent le mandat réel, pas une promesse de marketing. Les
 * constats viennent de la dernière exécution persistée ; sans migration 100,
 * la flotte peut tourner mais l'historique n'est pas conservé.
 */
export function ConnectBots() {
  const [payload, setPayload] = useState<FleetPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const next = await getJson<FleetPayload>("/api/admin/bots");
      setPayload(next);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Flotte indisponible.");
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

  // La flotte bouge toute seule : la tour se rafraîchit sans clic.
  useEffect(() => {
    const timer = window.setInterval(() => {
      void load();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [load]);

  async function run() {
    if (busy) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const result = await getJson<{
        run: { status: string; findings: unknown[]; persisted: boolean };
      }>("/api/admin/bots", { method: "POST" });
      setNotice(
        (result.run.findings.length === 0
          ? "Tour terminé : aucun constat."
          : `Tour terminé : ${result.run.findings.length} constat(s), statut ${result.run.status}.`)
        + (result.run.persisted ? "" : " Historique non conservé : migration 100 absente."),
      );
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Exécution impossible.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadState loading error="" onRetry={() => void load()} />;
  if (error && !payload) return <LoadState loading={false} error={error} onRetry={() => void load()} />;
  if (!payload) return null;

  const last = payload.runs[0];
  const staleCount = payload.findings.filter((finding) => finding.active === false).length;
  const findings = payload.findings
    .filter((finding) => showHistory || finding.active !== false)
    .slice(0, 24);
  const nextPass = (() => {
    const next = new Date();
    next.setMinutes(0, 0, 0);
    next.setHours(next.getHours() + 1);
    return next.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  })();

  return (
    <div className="space-y-4">
      <SectionHeader
        eyebrow="Surveillance autonome"
        title="Flotte de bots"
        description="Trois mandats, des règles mesurables, une preuve par constat. Chaque constat garde son âge et son nombre de passages : une alerte qui revient est un suivi, pas une nouveauté. Les bots observent et escaladent ; ils ne bannissent pas."
        actions={
          <>
            <Link
              href="/admin/cases"
              className="inline-flex min-h-(--h-tap) items-center gap-1.5 rounded-(--radius-input)
                border border-line-3 px-3 text-12 font-semibold text-chalk-2 hover:border-signal"
            >
              <Icon name="flag" size={14} />
              Dossiers
            </Link>
            <button
              type="button"
              onClick={() => void run()}
              disabled={busy}
              className="inline-flex min-h-(--h-tap) items-center gap-1.5 rounded-(--radius-input)
                bg-signal px-3 text-12 font-bold text-void disabled:opacity-40"
            >
              <Icon name="refresh" size={14} />
              {busy ? "Les bots travaillent…" : "Lancer un tour"}
            </button>
          </>
        }
      />

      {!payload.configured ? (
        <p className="rounded-(--radius-input) border border-warn/40 bg-warn/10 p-3 text-12 leading-relaxed text-warn">
          {payload.message ??
            "Migration 100 non appliquée : les bots peuvent tourner, mais l'historique n'est pas conservé."}
        </p>
      ) : null}
      {notice ? <p className="text-12 text-signal">{notice}</p> : null}
      {error ? (
        <p role="alert" className="text-12 text-danger">
          {error}
        </p>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi
          label="Dernier tour"
          value={last ? since(last.started_at) : "jamais"}
          hint={last ? `${last.duration_ms} ms` : "lance un tour"}
        />
        <Kpi label="Constats" value={String(last?.findings ?? 0)} hint="dernier tour" />
        <Kpi
          label="Critiques"
          value={String(last?.critical ?? 0)}
          tone={(last?.critical ?? 0) > 0 ? "danger" : "good"}
          hint="à traiter"
        />
        <Kpi
          label="Verdict"
          value={last?.status ?? "—"}
          tone={last?.status === "critical" ? "danger" : last?.status === "warning" ? "warn" : "good"}
          hint="dernier tour"
        />
        <Kpi label="Prochaine passe" value={nextPass} hint="cron horaire" />
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {payload.roster.map((bot) => {
          const botFindings = payload.findings.filter(
            (finding) => finding.bot === bot.id && finding.active !== false,
          );
          const latest = botFindings[0];
          const severity = latest ? SEVERITY[latest.severity] ?? SEVERITY.info : null;
          return (
          <Panel key={bot.id} title={bot.name} hint={bot.role}>
            <p className="text-12 leading-relaxed text-chalk-2">{bot.mandate}</p>
            <p className="mt-2 flex items-center gap-1.5 font-mono text-11 uppercase tracking-wider text-chalk-4">
              <span
                className={`size-1.5 rounded-full ${severity ? severity.dot : "bg-good"} mo-pulse`}
              />
              {botFindings.length} constat(s) · {latest ? since(latest.created_at) : "passe propre"}
            </p>
            <dl className="mt-3 space-y-1.5 border-t border-line pt-2 text-11">
              <div className="flex justify-between gap-2">
                <dt className="text-chalk-4">Cadence</dt>
                <dd className="text-chalk-2">{bot.cadence}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-chalk-4">Autonomie</dt>
                <dd className="text-right text-chalk-2">{bot.autonomy}</dd>
              </div>
            </dl>
          </Panel>
          );
        })}
      </div>

      <Panel title="Derniers constats" hint="Chaque ligne garde la preuve agrégée qui l'a déclenchée.">
        <label className="mb-2 flex items-center gap-2 text-12 text-chalk-3">
          <input
            type="checkbox"
            checked={showHistory}
            onChange={(event) => setShowHistory(event.target.checked)}
            className="size-4"
          />
          Inclure l&apos;historique ({staleCount} constat(s) résolu(s) ou ancien(s))
        </label>
        {findings.length === 0 ? (
          <Empty>
            Aucun constat actif sur le dernier tour. C&apos;est une bonne nouvelle, pas
            une preuve d&apos;absence de problème : les règles sont volontairement
            bornées.
          </Empty>
        ) : (
          <ul className="divide-y divide-line">
            {findings.map((finding) => {
              const severity = SEVERITY[finding.severity] ?? SEVERITY.info;
              return (
                <li key={finding.id} className="flex gap-3 py-3">
                  <span className={`mt-1.5 size-2 shrink-0 rounded-full ${severity.dot}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <p className="text-13 font-semibold text-chalk">{finding.title}</p>
                      <span className="font-mono text-11 uppercase tracking-wider text-chalk-4">
                        {botName(payload.roster, finding.bot)} · {severity.label}
                      </span>
                      {Number(finding.evidence?.seen) > 1 ? (
                        <span className="rounded border border-line-3 px-1.5 font-mono text-11 uppercase tracking-wider text-chalk-4">
                          revu {String(finding.evidence.seen)}×
                        </span>
                      ) : (
                        <span className="rounded border border-signal/40 bg-signal/10 px-1.5 font-mono text-11 uppercase tracking-wider text-signal">
                          nouveau
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-12 leading-relaxed text-chalk-2">
                      {finding.detail}
                    </p>
                    {finding.action ? (
                      <p className="mt-1 text-11 text-chalk-3">
                        <span className="font-semibold text-chalk-2">Action :</span>{" "}
                        {finding.action}
                      </p>
                    ) : null}
                    {Object.keys(finding.evidence ?? {}).length > 0 ? (
                      <p className="mt-1 break-all font-mono text-11 text-chalk-4">
                        {JSON.stringify(finding.evidence)}
                      </p>
                    ) : null}
                  </div>
                  <time
                    dateTime={finding.created_at}
                    className="hidden shrink-0 font-mono text-11 text-chalk-4 sm:block"
                  >
                    {dateTime(finding.created_at)}
                  </time>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel title="Historique" hint="Les vingt derniers tours, déclencheur et verdict.">
        {payload.runs.length === 0 ? (
          <Empty>Aucun tour enregistré. Lance-en un pour vérifier la chaîne complète.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-12">
              <thead>
                <tr className="border-b border-line font-mono text-11 uppercase tracking-wider text-chalk-4">
                  <th className="py-2 pr-3 font-normal">Début</th>
                  <th className="py-2 pr-3 font-normal">Déclencheur</th>
                  <th className="py-2 pr-3 font-normal">Verdict</th>
                  <th className="py-2 pr-3 font-normal">Constats</th>
                  <th className="py-2 pr-3 font-normal">Critiques</th>
                  <th className="py-2 font-normal">Durée</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {payload.runs.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2 pr-3 text-chalk-2">{dateTime(row.started_at)}</td>
                    <td className="py-2 pr-3 text-chalk-3">
                      {row.trigger_kind === "cron" ? "planifié" : row.actor_pseudo ? `@${row.actor_pseudo}` : "manuel"}
                    </td>
                    <td className={`py-2 pr-3 font-semibold ${STATUS[row.status] ?? "text-chalk-2"}`}>
                      {row.status}
                    </td>
                    <td className="py-2 pr-3 tnum text-chalk-2">{row.findings}</td>
                    <td className="py-2 pr-3 tnum text-chalk-2">{row.critical}</td>
                    <td className="py-2 tnum text-chalk-3">{row.duration_ms} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel title="Politique d'autonomie" hint="Ce que les bots peuvent et ne peuvent pas faire.">
        <ul className="grid gap-2 text-12 leading-relaxed text-chalk-2 sm:grid-cols-2">
          <li className="rounded-(--radius-input) border border-line px-3 py-2">
            <strong className="text-chalk">Peuvent :</strong> lire les agrégats,
            ouvrir un incident critique, escalader un dossier à 3 signaleurs
            distincts, écrire un constat preuvé et se signaler s&apos;ils cessent de tourner.
          </li>
          <li className="rounded-(--radius-input) border border-line px-3 py-2">
            <strong className="text-chalk">Ne peuvent pas :</strong> supprimer un
            compte, bannir, retirer un contenu, classer un signalement ou lire un
            message privé pour décider.
          </li>
          <li className="rounded-(--radius-input) border border-line px-3 py-2">
            <strong className="text-chalk">Trace :</strong> chaque tour est
            persisté avec son déclencheur, son verdict et ses preuves ; les
            incidents passent par le journal de sécurité.
          </li>
          <li className="rounded-(--radius-input) border border-line px-3 py-2">
            <strong className="text-chalk">MCP :</strong> les agents lisent la
            télémétrie, les signalements et la flotte avec les portées de leur
            jeton ; lancer un tour exige <code className="font-mono text-11">admins:write</code>.
          </li>
        </ul>
      </Panel>
    </div>
  );
}
