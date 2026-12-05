"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/Icon";
import { DeveloperFleet } from "@/components/DeveloperFleet";
import { buildTelemetryReport } from "@/lib/telemetry-metrics";
import type { TelemetryEvent, TelemetryValue } from "@/lib/telemetry-schema";
import {
  clearTelemetry,
  getTelemetrySnapshot,
  hasAnalyticsConsent,
  subscribeConsent,
  subscribeTelemetry,
} from "@/lib/telemetry";
import {
  getFeedbackSnapshot,
  subscribeFeedback,
  type FeedbackTicket,
} from "@/lib/feedback";

const EMPTY_EVENTS: TelemetryEvent[] = [];
const EMPTY_TICKETS: FeedbackTicket[] = [];

const TABS = [
  { id: "apercu", label: "Aperçu" },
  { id: "frictions", label: "Frictions" },
  { id: "flux", label: "Flux" },
  { id: "retours", label: "Retours" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const numberFormat = new Intl.NumberFormat("fr-FR");
const dateTimeFormat = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const dayFormat = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
});

function percent(value: number | null): string {
  return value === null ? "—" : `${Math.round(value * 100)} %`;
}

function duration(ms: number | null): string {
  if (ms === null) return "—";
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes} min ${seconds % 60} s`;
}

function when(at: number): string {
  return dateTimeFormat.format(new Date(at));
}

function details(props: Record<string, TelemetryValue>): string {
  return Object.entries(props)
    .filter(([key]) => key !== "screen")
    .map(([key, value]) => `${key}=${String(value)}`)
    .join(" · ");
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-3 rounded-(--radius-input) border border-dashed border-line-3 px-4 py-3 text-13 leading-relaxed text-chalk-3">
      {children}
    </p>
  );
}

function SectionTitle({
  title,
  hint,
}: {
  title: string;
  hint?: string;
}) {
  return (
    <div>
      <h2 className="font-display text-lg font-bold text-chalk">{title}</h2>
      {hint ? (
        <p className="mt-1 max-w-[70ch] text-12 leading-relaxed text-chalk-4">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function DeveloperConsole() {
  const events = useSyncExternalStore(
    subscribeTelemetry,
    getTelemetrySnapshot,
    () => EMPTY_EVENTS,
  );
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
  const [tab, setTab] = useState<TabId>("apercu");
  const [confirmClear, setConfirmClear] = useState(false);
  const [notice, setNotice] = useState("");

  const report = useMemo(() => buildTelemetryReport(events), [events]);
  const unsent = useMemo(
    () => events.filter((event) => !event.sentAt).length,
    [events],
  );
  const maxSessions = Math.max(1, ...report.series.map((day) => day.sessions));
  const journeyBase = report.journey[0]?.sessions ?? 0;
  const recent = useMemo(() => [...events].reverse().slice(0, 60), [events]);

  function openCookieSettings() {
    window.dispatchEvent(new Event("devnet:cookie-settings"));
  }

  function exportEvents() {
    const payload = {
      exportedAt: new Date().toISOString(),
      scope: "cet-appareil",
      consent,
      report,
      events,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `devnet-telemetrie-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice("Export JSON généré.");
  }

  function erase() {
    clearTelemetry();
    setConfirmClear(false);
    setNotice("Historique local effacé.");
  }

  return (
    <div data-telemetry-ignore="true" className="mx-auto w-full max-w-[1080px] px-5 py-8">
      <p className="label prompt-label text-signal">Observabilité</p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-chalk sm:text-4xl">
            Console développeur
          </h1>
          <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-chalk-2">
            Les gestes réels de cette session, agrégés pour décider quoi
            corriger : erreurs, impasses, clics répétés, lenteurs, parcours et
            retours utilisateurs.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className={`tag ${consent ? "text-ok" : "text-warn"}`}>
            {consent ? "mesure active" : "mesure coupée"}
          </span>
          <span className="tag">{numberFormat.format(events.length)} / 400 locaux</span>
          <span className="tag">{numberFormat.format(unsent)} en attente</span>
        </div>
      </div>

      <section className="mt-5 rounded-(--radius-input) border border-line-2 bg-surface-2 px-4 py-3">
        <p className="text-13 leading-relaxed text-chalk-2">
          <span className="font-semibold text-chalk">Périmètre.</span> Cet
          écran lit le tampon de <strong>cet appareil</strong> — immédiat et
          disponible même sans base. Les totaux, cohortes et rétention de toute
          la plateforme viennent de la console administrative, plus bas.
        </p>
      </section>

      {!consent ? (
        <section
          role="status"
          className="mt-4 rounded-(--radius-card) border border-warn/40 bg-surface p-4"
        >
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-chalk">
            <Icon name="info" size={18} strokeWidth={2} />
            Aucune mesure tant que l&apos;accord n&apos;est pas donné
          </h2>
          <p className="mt-1 max-w-[68ch] text-13 leading-relaxed text-chalk-2">
            DevNet n&apos;enregistre aucun geste sans la case « mesure
            d&apos;audience » de la bannière cookies. C&apos;est volontaire :
            pas de collecte silencieuse, pas de tampon caché.
          </p>
          <button
            type="button"
            onClick={openCookieSettings}
            className="mt-3 inline-flex min-h-(--h-tap) items-center gap-2 rounded-(--radius-input) border border-signal bg-signal px-4 text-13 font-bold text-void"
          >
            Ouvrir mes choix de cookies
            <Icon name="chevron-right" size={14} />
          </button>
        </section>
      ) : null}

      <div
        role="tablist"
        aria-label="Sections de la console"
        className="mt-6 flex flex-wrap gap-2 border-b border-line-2 pb-2"
      >
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`inline-flex min-h-(--h-tap) items-center rounded-(--radius-input) border px-4 text-13 font-semibold ${
              tab === item.id
                ? "border-signal bg-signal text-void"
                : "border-line-2 bg-surface text-chalk-2 hover:border-signal"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {notice ? (
        <p role="status" className="mt-3 text-13 text-ok">
          {notice}
        </p>
      ) : null}

      {tab === "apercu" ? (
        <div role="tabpanel" aria-label="Aperçu" className="mt-6 space-y-8">
          <section aria-labelledby="console-kpi">
            <h2 id="console-kpi" className="sr-only">
              Indicateurs clés
            </h2>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3 lg:grid-cols-7">
              {[
                { label: "Sessions", value: numberFormat.format(report.totals.sessions), hint: "onglets distincts" },
                { label: "Gestes", value: numberFormat.format(report.totals.actionCount), hint: "clics et envois" },
                { label: "Erreurs", value: numberFormat.format(report.totals.errorCount), hint: "attrapées" },
                { label: "Taux d'erreur", value: percent(report.errorRate), hint: "par session" },
                { label: "Durée moyenne", value: duration(report.avgSessionMs), hint: "plafonnée à 4 h" },
                { label: "Sans erreur", value: percent(report.crashFreeRate), hint: "cet appareil" },
                { label: "Jours d'usage", value: numberFormat.format(report.totals.activeDays.length), hint: "avec événement" },
              ].map((item) => (
                <div key={item.label} className="rounded-(--radius-input) card-flat p-3">
                  <dt className="font-mono text-12 text-chalk-4">{item.label}</dt>
                  <dd className="mt-1 font-display text-2xl font-semibold text-chalk tnum">
                    {item.value}
                  </dd>
                  <dd className="text-12 text-chalk-4">{item.hint}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="console-activity">
            <SectionTitle
              title="Activité, 14 derniers jours"
              hint="Une barre par jour (UTC), hauteur proportionnelle aux sessions. Les jours sans session restent à zéro."
            />
            <div className="mt-3 rounded-(--radius-card) card-flat p-4">
              <div className="flex h-28 items-end gap-1" role="img" aria-label="Sessions par jour">
                {report.series.map((day) => (
                  <div
                    key={day.day}
                    title={`${day.day} · ${day.sessions} session(s) · ${day.actions} geste(s) · ${day.errors} erreur(s)`}
                    className="flex-1 rounded-t-xs bg-signal/70"
                    style={{
                      height: `${Math.max(2, (day.sessions / maxSessions) * 100)}%`,
                    }}
                  />
                ))}
              </div>
              <p className="mt-2 flex justify-between font-mono text-12 text-chalk-4 tnum">
                <span>{report.series[0] ? dayFormat.format(new Date(report.series[0].day)) : ""}</span>
                <span>max {maxSessions}</span>
                <span>
                  {report.series.length > 0
                    ? dayFormat.format(new Date(report.series[report.series.length - 1].day))
                    : ""}
                </span>
              </p>
            </div>
          </section>

          <section aria-labelledby="console-screens">
            <SectionTitle
              title="Écrans les plus vus"
              hint="Chemins normalisés : /u/:pseudo et /post/:id regroupent toutes les fiches."
            />
            {report.screens.length === 0 ? (
              <Empty>
                Aucun écran mesuré. Accepte la mesure d&apos;audience puis
                navigue quelques pages.
              </Empty>
            ) : (
              <ul className="mt-3 divide-y divide-line-2 rounded-(--radius-card) card-flat">
                {report.screens.map((screen) => (
                  <li key={screen.screen} className="flex items-center gap-3 p-3">
                    <span className="min-w-0 flex-1 truncate font-mono text-12 text-chalk-2">
                      {screen.screen}
                    </span>
                    <span
                      className="h-1.5 rounded-full bg-signal/70"
                      style={{ width: `${Math.max(4, Math.round(screen.share * 180))}px` }}
                      aria-hidden="true"
                    />
                    <span className="w-10 text-right font-mono text-12 text-chalk-3 tnum">
                      {screen.views}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="console-journey">
            <SectionTitle
              title="Parcours"
              hint="De l'arrivée à la contribution, sur les sessions mesurées. Un palier bas n'est pas un échec : c'est une étape à regarder."
            />
            <ul className="mt-3 space-y-3">
              {report.journey.map((step) => {
                const share = journeyBase > 0 ? step.sessions / journeyBase : 0;
                return (
                  <li key={step.key}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-13 font-semibold text-chalk">{step.label}</p>
                      <p className="font-mono text-12 text-chalk-3 tnum">
                        {step.sessions} · {percent(journeyBase > 0 ? share : null)}
                      </p>
                    </div>
                    <div
                      className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-2"
                      role="img"
                      aria-label={`${step.label} : ${step.sessions} session(s)`}
                    >
                      <div
                        className="h-full rounded-full bg-signal"
                        style={{ width: `${Math.round(share * 100)}%` }}
                      />
                    </div>
                    <p className="mt-1 text-12 text-chalk-4">{step.hint}</p>
                  </li>
                );
              })}
            </ul>
          </section>

          <DeveloperFleet deviceReturn={report.returnRates} />
        </div>
      ) : null}

      {tab === "frictions" ? (
        <div role="tabpanel" aria-label="Frictions" className="mt-6 space-y-8">
          <section aria-labelledby="console-crashes">
            <SectionTitle
              title="Erreurs regroupées"
              hint="Même message = même problème. Les écrans cités disent où commencer la reproduction."
            />
            {report.crashes.length === 0 ? (
              <Empty>Aucune erreur enregistrée sur cet appareil. C&apos;est une bonne nouvelle mesurée, pas une absence de mesure — vérifie que la mesure est active.</Empty>
            ) : (
              <ul className="mt-3 divide-y divide-line-2 rounded-(--radius-card) card-flat">
                {report.crashes.map((crash) => (
                  <li key={crash.message} className="p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="min-w-0 break-words font-mono text-12 text-chalk">
                        {crash.message}
                      </p>
                      <span className="font-mono text-12 text-danger tnum">
                        ×{crash.count}
                      </span>
                    </div>
                    <p className="mt-1 text-12 text-chalk-4">
                      {crash.screens.join(" · ")} — dernière fois {when(crash.lastAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="console-rage">
            <SectionTitle
              title="Clics répétés"
              hint="Trois appuis ou plus sur la même action en trois secondes : le bouton a probablement paru inerte."
            />
            {report.rageClicks.length === 0 ? (
              <Empty>Aucun clic répété détecté.</Empty>
            ) : (
              <ul className="mt-3 divide-y divide-line-2 rounded-(--radius-card) card-flat">
                {report.rageClicks.map((rage) => (
                  <li key={`${rage.at}-${rage.label}`} className="flex flex-wrap items-baseline justify-between gap-2 p-3">
                    <span className="text-13 text-chalk-2">
                      « {rage.label} » · <span className="font-mono text-12 text-chalk-4">{rage.screen}</span>
                    </span>
                    <span className="font-mono text-12 text-warn tnum">
                      {rage.count} appuis · {when(rage.at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="console-deadends">
            <SectionTitle
              title="Impasses"
              hint="Sessions terminées sur un écran, sans aucun geste après. C'est là qu'un parcours s'arrête."
            />
            {report.deadEnds.length === 0 ? (
              <Empty>Aucune impasse détectée.</Empty>
            ) : (
              <ul className="mt-3 divide-y divide-line-2 rounded-(--radius-card) card-flat">
                {report.deadEnds.map((dead) => (
                  <li key={dead.screen} className="flex items-baseline justify-between gap-2 p-3">
                    <span className="truncate font-mono text-12 text-chalk-2">{dead.screen}</span>
                    <span className="font-mono text-12 text-chalk-3 tnum">
                      {dead.sessions} session(s)
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="console-loads">
            <SectionTitle
              title="Chargements les plus lents"
              hint="Mesurés au chargement de page. Compare TTFB et chargement complet : un TTFB élevé est un serveur, un écart large est un client ou un média."
            />
            {report.loads.length === 0 ? (
              <Empty>Pas encore de mesure de chargement.</Empty>
            ) : (
              <ul className="mt-3 divide-y divide-line-2 rounded-(--radius-card) card-flat">
                {report.loads.map((load) => (
                  <li key={load.at} className="flex flex-wrap items-baseline justify-between gap-2 p-3">
                    <span className="font-mono text-12 text-chalk-2">
                      {when(load.at)} · {load.type}
                    </span>
                    <span className="font-mono text-12 text-chalk-3 tnum">
                      TTFB {numberFormat.format(load.ttfb)} ms · total {numberFormat.format(load.load)} ms
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="console-actions">
            <SectionTitle title="Actions les plus utilisées" hint="Le libellé accessible de l'élément, pas son texte brut complet." />
            {report.actions.length === 0 ? (
              <Empty>Aucun geste enregistré.</Empty>
            ) : (
              <ol className="mt-3 divide-y divide-line-2 rounded-(--radius-card) card-flat">
                {report.actions.map((action) => (
                  <li key={action.label} className="flex items-baseline justify-between gap-2 p-3">
                    <span className="truncate text-13 text-chalk-2">{action.label}</span>
                    <span className="font-mono text-12 text-chalk-3 tnum">{action.count}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      ) : null}

      {tab === "flux" ? (
        <div role="tabpanel" aria-label="Flux" className="mt-6 space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={exportEvents}
              className="inline-flex min-h-(--h-tap) items-center gap-2 rounded-(--radius-input) border border-line-3 bg-surface px-4 text-13 font-bold text-chalk hover:border-signal"
            >
              <Icon name="download" size={15} />
              Exporter en JSON
            </button>
            {confirmClear ? (
              <>
                <button
                  type="button"
                  onClick={erase}
                  className="inline-flex min-h-(--h-tap) items-center gap-2 rounded-(--radius-input) border border-danger bg-danger px-4 text-13 font-bold text-void"
                >
                  <Icon name="trash" size={15} />
                  Confirmer l&apos;effacement
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="inline-flex min-h-(--h-tap) items-center rounded-(--radius-input) border border-line-3 px-4 text-13 font-semibold text-chalk-2"
                >
                  Annuler
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex min-h-(--h-tap) items-center gap-2 rounded-(--radius-input) border border-line-3 bg-surface px-4 text-13 font-semibold text-chalk-2 hover:border-danger hover:text-danger"
              >
                <Icon name="trash" size={15} />
                Effacer l&apos;historique local
              </button>
            )}
            <span className="font-mono text-12 text-chalk-4">
              {numberFormat.format(unsent)} événement(s) pas encore acceptés par le serveur
            </span>
          </div>

          {recent.length === 0 ? (
            <Empty>
              Le flux est vide. Les événements apparaissent ici dès que la
              mesure d&apos;audience est active et que tu navigues.
            </Empty>
          ) : (
            <div className="overflow-x-auto rounded-(--radius-card) card-flat">
              <table className="w-full border-collapse text-left">
                <caption className="sr-only">
                  Derniers événements de télémétrie de cet appareil
                </caption>
                <thead>
                  <tr className="border-b border-line-2 font-mono text-12 text-chalk-4">
                    <th scope="col" className="p-2.5 font-normal">heure</th>
                    <th scope="col" className="p-2.5 font-normal">type</th>
                    <th scope="col" className="p-2.5 font-normal">nom</th>
                    <th scope="col" className="p-2.5 font-normal">écran</th>
                    <th scope="col" className="p-2.5 font-normal">détails</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((event) => (
                    <tr key={event.id} className="border-b border-line-1 align-top">
                      <td className="whitespace-nowrap p-2.5 font-mono text-12 text-chalk-3">
                        {when(event.at)}
                      </td>
                      <td className="p-2.5 font-mono text-12 text-chalk-4">{event.kind}</td>
                      <td className="p-2.5 font-mono text-12 text-chalk-2">{event.name}</td>
                      <td className="p-2.5 font-mono text-12 text-chalk-4">
                        {event.props.screen ?? event.screen}
                      </td>
                      <td className="max-w-[320px] truncate p-2.5 font-mono text-12 text-chalk-4">
                        {details(event.props)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="max-w-[70ch] text-12 leading-relaxed text-chalk-4">
            En production, les lots acceptés partent sur une ligne
            <code className="mx-1 font-mono">[telemetry]</code> dans le journal
            serveur (et vers <code className="font-mono">TELEMETRY_FORWARD_URL</code> si
            elle est configurée). Cet écran ne voit que cet appareil.
          </p>
        </div>
      ) : null}

      {tab === "retours" ? (
        <div role="tabpanel" aria-label="Retours" className="mt-6 space-y-5">
          <SectionTitle
            title="Retours envoyés depuis cet appareil"
            hint="Un retour en attente est conservé localement et renvoyé automatiquement. Les retours des autres personnes arrivent par le drain serveur."
          />
          {tickets.length === 0 ? (
            <Empty>
              Aucun retour local.{" "}
              <Link href="/settings/retours" className="text-signal hover:underline">
                Ouvrir le formulaire
              </Link>
              .
            </Empty>
          ) : (
            <ul className="divide-y divide-line-2 rounded-(--radius-card) card-flat">
              {tickets.map((ticket) => (
                <li key={ticket.reference} className="p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-mono text-12 text-chalk-4">
                      {ticket.reference} · {ticket.kind}
                    </span>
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
                  <p className="mt-1 font-mono text-12 text-chalk-4">
                    {when(ticket.at)} · {ticket.screen}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <Link
            href="/settings/retours"
            className="inline-flex min-h-(--h-tap) items-center gap-1 text-13 font-semibold text-signal hover:underline"
          >
            Signaler un bug ou proposer une idée
            <Icon name="chevron-right" size={14} />
          </Link>
        </div>
      ) : null}
    </div>
  );
}
