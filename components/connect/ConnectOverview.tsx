"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  count,
  dateTime,
  getJson,
  percent,
  type AnalyticsPayload,
  type SystemPayload,
  type TelemetryPayload,
} from "@/lib/connect";
import { DailyBars, Empty, Kpi, LoadState, Panel, SectionHeader, ShareBar } from "./ui";

/**
 * Vue d'ensemble : ce qui se passe, ce qui casse, ce qui décroche.
 *
 * Les deux sources sont indépendantes : l'analytique (comptes, cohortes) et
 * la télémétrie (sessions, erreurs). Si la table de télémétrie n'est pas
 * encore déployée, la moitié « produit » reste lisible et le panneau le dit ;
 * un tableau de bord ne doit pas devenir blanc parce qu'une migration
 * manque.
 */
export function ConnectOverview({ system }: { system: SystemPayload | null }) {
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [telemetryError, setTelemetryError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      getJson<AnalyticsPayload>("/api/admin/analytics"),
      getJson<TelemetryPayload>("/api/admin/telemetry"),
    ]).then(([analyticsResult, telemetryResult]) => {
      if (cancelled) return;
      if (analyticsResult.status === "fulfilled") {
        setAnalytics(analyticsResult.value);
        setError("");
      } else {
        setError(
          analyticsResult.reason instanceof Error
            ? analyticsResult.reason.message
            : "analytique indisponible",
        );
      }
      if (telemetryResult.status === "fulfilled") {
        setTelemetry(telemetryResult.value);
        setTelemetryError("");
      } else {
        setTelemetryError(
          telemetryResult.reason instanceof Error
            ? telemetryResult.reason.message
            : "télémétrie indisponible",
        );
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  // Réarmé au clic, pas dans l'effet : `setLoading` synchrone dans un
  // effet déclenche un rendu en cascade (règle React du dépôt).
  function reload() {
    setLoading(true);
    setRefresh((value) => value + 1);
  }

  const totals = analytics?.totals;
  const activity = analytics?.product?.activity;
  const funnel = analytics?.product?.funnel;
  const retention = analytics?.retention ?? [];
  const crashFree =
    telemetry && telemetry.totals.sessions > 0
      ? telemetry.totals.crash_free_sessions / telemetry.totals.sessions
      : null;
  const database = system?.database;
  const services = system?.services ?? {};
  const servicesOn = Object.values(services).filter(Boolean).length;
  const servicesTotal = Object.keys(services).length;

  return (
    <div className="space-y-4">
      <SectionHeader
        eyebrow="Tour de contrôle"
        title="Vue d'ensemble"
        description="Comptes, activité, fiabilité et décrochage, sur les 30 derniers jours quand la donnée le permet. Chaque chiffre est daté ; une fenêtre absente n'est pas inventée."
        actions={
          <button
            type="button"
            onClick={reload}
            className="inline-flex min-h-(--h-tap) items-center gap-2 rounded-(--radius-input)
              border border-line-3 px-3 text-12 font-semibold text-chalk-2 hover:border-signal"
          >
            Relire
          </button>
        }
      />

      <LoadState loading={loading} error={error && !analytics ? error : ""} onRetry={reload} />

      {analytics && totals ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
            <Kpi label="Comptes" value={count(totals.users)} hint={`${count(totals.users_7d)} actifs 7 j`} />
            <Kpi label="Publications" value={count(totals.posts)} hint={`${count(totals.posts_7d)} cette semaine`} />
            <Kpi label="DAU" value={count(activity?.dau)} hint="actifs 24 h" />
            <Kpi label="MAU" value={count(activity?.mau)} hint={`stickiness ${percent(activity?.stickiness)}`} />
            <Kpi
              label="Sans erreur"
              value={crashFree === null ? "—" : percent(crashFree)}
              hint={telemetry ? `${count(telemetry.totals.crash_free_sessions)} / ${count(telemetry.totals.sessions)} sessions` : "télémétrie requise"}
              tone={crashFree === null ? "default" : crashFree > 0.98 ? "good" : crashFree > 0.9 ? "warn" : "danger"}
            />
            <Kpi
              label="Erreurs 30 j"
              value={telemetry ? count(telemetry.totals.errors) : "—"}
              hint={telemetry ? `${count(telemetry.totals.events)} événements` : "télémétrie requise"}
              tone={telemetry && telemetry.totals.errors > 0 ? "warn" : "default"}
            />
            <Kpi
              label="Signalements"
              value={count(system?.counts?.reports_open)}
              hint="ouverts"
              tone={(system?.counts?.reports_open ?? 0) > 0 ? "danger" : "good"}
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Panel
              title="Volume quotidien"
              hint="Événements et sessions instrumentés, quatorze derniers jours."
            >
              {telemetry ? (
                <DailyBars data={telemetry.daily} />
              ) : (
                <Empty>{telemetryError || "Télémétrie indisponible."}</Empty>
              )}
            </Panel>

            <Panel title="État du service" hint="Lu à chaque actualisation.">
              <dl className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-13 text-chalk-3">Base de données</dt>
                  <dd
                    className={`font-mono text-13 font-semibold ${
                      database?.ok ? "text-signal" : "text-danger"
                    }`}
                  >
                    {database?.ok
                      ? `${database.latencyMs} ms`
                      : database?.configured
                        ? "indisponible"
                        : "non configurée"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-13 text-chalk-3">Dernière migration</dt>
                  <dd className="max-w-72 truncate font-mono text-12 text-chalk-2">
                    {system?.migration ?? "—"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-13 text-chalk-3">Services</dt>
                  <dd className="font-mono text-13 text-chalk-2">
                    {servicesOn} / {servicesTotal}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-13 text-chalk-3">Base</dt>
                  <dd className="font-mono text-12 text-chalk-2">{system?.sizeBytes ? `${Math.round(system.sizeBytes / 1024 / 1024)} Mo` : "—"}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-13 text-chalk-3">Cohérence audit</dt>
                  <dd className="font-mono text-12 text-chalk-2">
                    {system?.checkedAt ? dateTime(system.checkedAt) : "—"}
                  </dd>
                </div>
              </dl>
            </Panel>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Entonnoir d'activation" hint="Comptes créés sur 30 jours : a fait au moins une fois.">
              {funnel ? (
                <ul className="space-y-3">
                  <ShareBar label="Compte créé" value={funnel.signups} total={funnel.signups} />
                  <ShareBar label="Session ouverte" value={funnel.session_opened} total={funnel.signups} />
                  <ShareBar label="A publié" value={funnel.posted} total={funnel.signups} />
                  <ShareBar label="A commenté" value={funnel.commented} total={funnel.signups} />
                </ul>
              ) : (
                <Empty>Pas d&apos;entonnoir disponible.</Empty>
              )}
              <p className="mt-3 text-12 leading-relaxed text-chalk-4">
                Activation : {analytics.product?.activation.rule}. Taux réel :{" "}
                {percent(analytics.product?.activation.rate)} sur{" "}
                {count(analytics.product?.activation.cohort)} comptes.
              </p>
            </Panel>

            <Panel title="Entonnoir par geste" hint="Sessions ayant produit chaque étape, télémétrie 30 j.">
              {telemetry ? (
                <ul className="space-y-3">
                  <ShareBar label="Session ouverte" value={telemetry.funnel.started} total={telemetry.funnel.started} />
                  <ShareBar label="Écran vu" value={telemetry.funnel.screen} total={telemetry.funnel.started} />
                  <ShareBar label="Action faite" value={telemetry.funnel.action} total={telemetry.funnel.started} />
                  <ShareBar label="Publication créée" value={telemetry.funnel.post} total={telemetry.funnel.started} />
                </ul>
              ) : (
                <Empty>{telemetryError || "Télémétrie indisponible."}</Empty>
              )}
            </Panel>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Rétention par cohorte" hint="J+1, J+7, J+30 ; J+30 reste « — » avant 30 jours de recul.">
              {retention.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-13">
                    <thead>
                      <tr className="border-b border-line-2 font-mono text-12 text-chalk-4">
                        <th scope="col" className="py-2 pr-3 font-normal">cohorte</th>
                        <th scope="col" className="px-3 py-2 text-right font-normal">comptes</th>
                        <th scope="col" className="px-3 py-2 text-right font-normal">J+1</th>
                        <th scope="col" className="px-3 py-2 text-right font-normal">J+7</th>
                        <th scope="col" className="pl-3 py-2 text-right font-normal">J+30</th>
                      </tr>
                    </thead>
                    <tbody>
                      {retention.slice(0, 8).map((row) => (
                        <tr key={row.cohort} className="border-b border-line-1">
                          <td className="py-2 pr-3 font-mono text-12 text-chalk-2">{row.cohort}</td>
                          <td className="px-3 py-2 text-right font-mono text-12 tnum">{row.size}</td>
                          <td className="px-3 py-2 text-right font-mono text-12 tnum">
                            {row.size > 0 ? percent(row.d1 / row.size) : "—"}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-12 tnum">
                            {row.size > 0 ? percent(row.d7 / row.size) : "—"}
                          </td>
                          <td className="pl-3 py-2 text-right font-mono text-12 tnum">
                            {row.d30_eligible && row.size > 0 ? percent(row.d30 / row.size) : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty>Aucune cohorte mesurable.</Empty>
              )}
            </Panel>

            <Panel title="Écrans et gestes" hint="Là où les gens passent, et ce qu'ils font.">
              {telemetry ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <h3 className="font-mono text-11 uppercase tracking-wider text-chalk-4">
                      Écrans
                    </h3>
                    <ul className="mt-2 space-y-2">
                      {telemetry.screens.slice(0, 6).map((screen) => (
                        <li key={screen.name} className="flex items-baseline justify-between gap-2 text-13">
                          <span className="truncate font-mono text-12 text-chalk-2">{screen.name}</span>
                          <span className="shrink-0 font-mono text-12 text-chalk-4 tnum">
                            {count(screen.sessions)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="font-mono text-11 uppercase tracking-wider text-chalk-4">
                      Gestes
                    </h3>
                    <ul className="mt-2 space-y-2">
                      {telemetry.gestures.slice(0, 6).map((gesture) => (
                        <li key={gesture.name} className="flex items-baseline justify-between gap-2 text-13">
                          <span className="truncate font-mono text-12 text-chalk-2">{gesture.name}</span>
                          <span className="shrink-0 font-mono text-12 text-chalk-4 tnum">
                            {count(gesture.sessions)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <Empty>{telemetryError || "Télémétrie indisponible."}</Empty>
              )}
            </Panel>
          </div>

          <Panel
            title="Modules avancés"
            hint="Le reste de l'administration reste accessible sans quitter la tour."
          >
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {[
                ["/admin/content", "Contenu signalé"],
                ["/admin/moderation", "File de relecture"],
                ["/admin/cases", "Dossiers"],
                ["/admin/sanctions", "Sanctions"],
                ["/admin/security", "Sécurité"],
                ["/admin/announcements", "Annonces"],
                ["/admin/compliance", "Conformité"],
                ["/admin/settings", "Réglages produit"],
                ["/admin/data", "Données"],
                ["/admin/platform", "Plateforme"],
                ["/admin/incidents", "Incidents"],
                ["/admin/dependencies", "Dépendances"],
              ].map(([href, label]) => (
                <Link
                  key={href}
                  href={href}
                  className="flex min-h-(--h-tap) items-center justify-between gap-2 rounded-(--radius-input)
                    border border-line-2 bg-surface-2 px-3 text-12 font-semibold text-chalk-2
                    hover:border-signal hover:text-chalk"
                >
                  {label}
                  <span aria-hidden="true" className="text-chalk-4">→</span>
                </Link>
              ))}
            </div>
          </Panel>

          {analytics.caveats && analytics.caveats.length > 0 ? (
            <ul className="rounded-(--radius-input) border-l-2 border-warn/60 bg-surface px-4 py-3 text-12 leading-relaxed text-chalk-3">
              {analytics.caveats.map((caveat) => (
                <li key={caveat}>{caveat}</li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
