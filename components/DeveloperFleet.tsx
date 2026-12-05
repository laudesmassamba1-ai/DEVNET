"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { Icon } from "@/components/Icon";
import {
  ensureFleetAnalytics,
  getFleetServerSnapshot,
  getFleetSnapshot,
  subscribeFleetAnalytics,
} from "@/lib/fleet-analytics";

/**
 * La flotte, vue depuis `/api/admin/analytics`.
 *
 * Ce panneau est séparé de la console pour deux raisons : l'écran principal
 * devenait un fichier de plus de 800 lignes (le cliquet UI le refuse), et
 * cette lecture a un cycle de vie propre — un chargement, une erreur, un
 * accès administrateur — qui n'a rien à faire dans l'onglet local.
 *
 * Rien n'est simulé : sans session administratrice, le panneau dit ce qui
 * manque et renvoie vers la console d'administration, plutôt que d'afficher
 * des chiffres plausibles.
 */

const numberFormat = new Intl.NumberFormat("fr-FR");
const dateTimeFormat = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function percent(value: number | null): string {
  return value === null ? "—" : `${Math.round(value * 100)} %`;
}

export function DeveloperFleet({
  deviceReturn,
}: {
  deviceReturn: { d1: number | null; d7: number | null; base: number };
}) {
  const fleet = useSyncExternalStore(
    subscribeFleetAnalytics,
    getFleetSnapshot,
    getFleetServerSnapshot,
  );

  useEffect(() => {
    ensureFleetAnalytics();
  }, []);

  const totals = fleet.data?.totals ?? null;
  const retention = fleet.data?.retention ?? [];
  const caveats = fleet.data?.caveats ?? [];
  const window = fleet.data?.window ?? null;
  const product = fleet.data?.product ?? null;
  const telemetry = fleet.data?.telemetry ?? null;

  return (
    <section aria-labelledby="console-fleet">
      <div>
        <h2 id="console-fleet" className="font-display text-lg font-bold text-chalk">
          Rétention et volumes de la flotte
        </h2>
        <p className="mt-1 max-w-[70ch] text-12 leading-relaxed text-chalk-4">
          Lus dans /api/admin/analytics : cohortes d&apos;inscription, DAU/MAU,
          activation et activité réelle de tous les comptes.
        </p>
      </div>

      {fleet.status === "loading" ? (
        <p className="mt-3 text-13 text-chalk-3">Lecture de la flotte…</p>
      ) : fleet.status === "ready" && totals ? (
        <div className="mt-3 space-y-4">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Comptes", value: totals.users },
              { label: "Actifs 7 j", value: totals.users_7d },
              { label: "Actifs 30 j", value: totals.users_30d },
              { label: "Publications", value: totals.posts },
            ].map((item) => (
              <div key={item.label} className="rounded-(--radius-input) card-flat p-3">
                <dt className="font-mono text-12 text-chalk-4">{item.label}</dt>
                <dd className="mt-1 font-display text-2xl font-semibold text-chalk tnum">
                  {numberFormat.format(item.value)}
                </dd>
              </div>
            ))}
          </dl>

          {product ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <dl className="grid grid-cols-2 gap-3">
                {[
                  {
                    label: "DAU",
                    value: numberFormat.format(product.activity.dau),
                    hint: "actifs 24 h",
                  },
                  {
                    label: "MAU",
                    value: numberFormat.format(product.activity.mau),
                    hint: "actifs 30 j",
                  },
                  {
                    label: "Stickiness",
                    value: percent(product.activity.stickiness),
                    hint: "DAU / MAU",
                  },
                  {
                    label: "Activation",
                    value: percent(product.activation.rate),
                    hint: `${product.activation.activated} / ${product.activation.cohort} comptes`,
                  },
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

              <div className="rounded-(--radius-card) card-flat p-4">
                <h3 className="font-display text-base font-semibold text-chalk">
                  Entonnoir des inscriptions (30 j)
                </h3>
                <p className="mt-1 text-12 leading-relaxed text-chalk-4">
                  Compte créé → session ouverte → publication → commentaire.
                  Chaque étape est « a fait au moins une fois », pas « dans cet
                  ordre ».
                </p>
                <ul className="mt-3 space-y-2.5">
                  {[
                    { label: "Compte créé", value: product.funnel.signups },
                    { label: "Session ouverte", value: product.funnel.session_opened },
                    { label: "A publié", value: product.funnel.posted },
                    { label: "A commenté", value: product.funnel.commented },
                  ].map((step) => {
                    const share =
                      product.funnel.signups > 0 ? step.value / product.funnel.signups : 0;
                    return (
                      <li key={step.label}>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-13 text-chalk-2">{step.label}</span>
                          <span className="font-mono text-12 text-chalk-3 tnum">
                            {numberFormat.format(step.value)} ·{" "}
                            {percent(product.funnel.signups > 0 ? share : null)}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                          <div
                            className="h-full rounded-full bg-signal"
                            style={{ width: `${Math.round(share * 100)}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-3 text-12 leading-relaxed text-chalk-4">
                  Activation : {product.activation.rule}. C&apos;est la définition
                  affichée, pas une estimation.
                </p>
              </div>
            </div>
          ) : null}

          {telemetry ? (
            <div className="rounded-(--radius-card) card-flat p-4">
              <h3 className="font-display text-base font-semibold text-chalk">
                Fiabilité et gestes de la flotte (30 j)
              </h3>
              <p className="mt-1 max-w-[70ch] text-12 leading-relaxed text-chalk-4">
                Événements réellement reçus par l&apos;API de télémétrie. Une
                session est « sans erreur » quand aucun événement d&apos;erreur
                ne lui est rattaché — une erreur survenue une fois compte pour
                toute la session.
              </p>

              {telemetry.sessions > 0 ? (
                <>
                  <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      {
                        label: "Sans erreur",
                        value: percent(telemetry.crash_free_rate),
                        hint: `${numberFormat.format(telemetry.crash_free_sessions)} / ${numberFormat.format(telemetry.sessions)} sessions`,
                      },
                      {
                        label: "Sessions",
                        value: numberFormat.format(telemetry.sessions),
                        hint: "30 derniers jours",
                      },
                      {
                        label: "Événements",
                        value: numberFormat.format(telemetry.events),
                        hint: `${numberFormat.format(telemetry.errors)} erreur(s)`,
                      },
                      {
                        label: "Comptes suivis",
                        value: numberFormat.format(telemetry.users),
                        hint: "au moins un événement",
                      },
                    ].map((item) => (
                      <div key={item.label} className="rounded-(--radius-input) bg-surface-2 p-3">
                        <dt className="font-mono text-12 text-chalk-4">{item.label}</dt>
                        <dd className="mt-1 font-display text-xl font-semibold text-chalk tnum">
                          {item.value}
                        </dd>
                        <dd className="text-12 text-chalk-4">{item.hint}</dd>
                      </div>
                    ))}
                  </dl>

                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div>
                      <h4 className="font-display text-13 font-semibold text-chalk-2">
                        Entonnoir par geste
                      </h4>
                      <ul className="mt-2 space-y-2.5">
                        {[
                          { label: "Session ouverte", value: telemetry.funnel.start },
                          { label: "Écran vu", value: telemetry.funnel.screen },
                          { label: "Action faite", value: telemetry.funnel.action },
                          { label: "Publication créée", value: telemetry.funnel.post },
                        ].map((step) => {
                          const share =
                            telemetry.funnel.start > 0
                              ? step.value / telemetry.funnel.start
                              : 0;
                          return (
                            <li key={step.label}>
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="text-13 text-chalk-2">{step.label}</span>
                                <span className="font-mono text-12 text-chalk-3 tnum">
                                  {numberFormat.format(step.value)} · {percent(share)}
                                </span>
                              </div>
                              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                                <div
                                  className="h-full rounded-full bg-signal"
                                  style={{ width: `${Math.round(share * 100)}%` }}
                                />
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>

                    <div>
                      <h4 className="font-display text-13 font-semibold text-chalk-2">
                        Gestes les plus fréquents
                      </h4>
                      {telemetry.gestures.length > 0 ? (
                        <ul className="mt-2 space-y-1.5">
                          {telemetry.gestures.slice(0, 5).map((gesture) => (
                            <li
                              key={gesture.name}
                              className="flex items-baseline justify-between gap-2 text-13"
                            >
                              <span className="truncate font-mono text-12 text-chalk-2">
                                {gesture.name}
                              </span>
                              <span className="shrink-0 font-mono text-12 text-chalk-3 tnum">
                                {numberFormat.format(gesture.sessions)} session(s)
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2 text-12 text-chalk-4">
                          Aucune action nommée sur la période.
                        </p>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <p className="mt-3 text-13 leading-relaxed text-chalk-3">
                  Aucune session instrumentée sur 30 jours. Les événements
                  arrivent dès qu&apos;un navigateur consent à la mesure
                  d&apos;audience.
                </p>
              )}
            </div>
          ) : null}

          {retention.length > 0 ? (
            <div className="overflow-x-auto rounded-(--radius-card) card-flat">
              <table className="w-full border-collapse text-left text-13">
                <caption className="sr-only">
                  Rétention J+1, J+7 et J+30 par cohorte d&apos;inscription
                </caption>
                <thead>
                  <tr className="border-b border-line-2 font-mono text-12 text-chalk-4">
                    <th scope="col" className="p-3 font-normal">cohorte</th>
                    <th scope="col" className="p-3 text-right font-normal">comptes</th>
                    <th scope="col" className="p-3 text-right font-normal">J+1</th>
                    <th scope="col" className="p-3 text-right font-normal">J+7</th>
                    <th scope="col" className="p-3 text-right font-normal">J+30</th>
                  </tr>
                </thead>
                <tbody>
                  {retention.slice(0, 8).map((row) => (
                    <tr key={row.cohort} className="border-b border-line-1">
                      <td className="p-3 font-mono text-12 text-chalk-2">{row.cohort}</td>
                      <td className="p-3 text-right font-mono text-12 text-chalk-3 tnum">
                        {row.size}
                      </td>
                      <td className="p-3 text-right font-mono text-12 text-chalk-2 tnum">
                        {row.size > 0 ? `${Math.round((row.d1 / row.size) * 100)} %` : "—"}
                      </td>
                      <td className="p-3 text-right font-mono text-12 text-chalk-2 tnum">
                        {row.size > 0 ? `${Math.round((row.d7 / row.size) * 100)} %` : "—"}
                      </td>
                      <td
                        className="p-3 text-right font-mono text-12 text-chalk-2 tnum"
                        title={
                          row.d30_eligible
                            ? undefined
                            : "Cohorte de moins de 30 jours : non mesurable"
                        }
                      >
                        {row.d30_eligible && row.size > 0
                          ? `${Math.round((row.d30 / row.size) * 100)} %`
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          {caveats.length > 0 ? (
            <ul className="rounded-(--radius-input) border-l-2 border-line-3 bg-surface-2 px-4 py-3 text-12 leading-relaxed text-chalk-3">
              {caveats.map((caveat) => (
                <li key={caveat}>{caveat}</li>
              ))}
            </ul>
          ) : null}

          <p className="text-12 text-chalk-4">
            Calculé le{" "}
            {window ? dateTimeFormat.format(new Date(window.computedAt)) : "—"}.{" "}
            <Link href="/admin/analytics" className="text-signal hover:underline">
              Ouvrir la console administrative
            </Link>
          </p>
        </div>
      ) : (
        <div className="mt-3 rounded-(--radius-card) border border-line-2 bg-surface p-4">
          <p className="text-13 leading-relaxed text-chalk-2">
            Rétention de la flotte indisponible :{" "}
            {fleet.error || "session administratrice absente"}. Cet écran reste
            utile avec les mesures de cet appareil ; les cohortes complètes
            demandent une session administrateur.
          </p>
          <Link
            href="/admin/analytics"
            className="mt-2 inline-flex min-h-(--h-tap) items-center gap-1 text-13 font-semibold text-signal hover:underline"
          >
            Ouvrir la console administrative
            <Icon name="chevron-right" size={14} />
          </Link>
        </div>
      )}

      <p className="mt-3 max-w-[70ch] text-12 leading-relaxed text-chalk-4">
        Le taux sans erreur de la flotte vient de la table
        `telemetry_events` ; la carte « Sans erreur » de l&apos;onglet Aperçu
        mesure, elle, cet appareil. Rétention{" "}
        <strong>de cet appareil</strong> :{" "}
        {deviceReturn.base > 0
          ? `J+1 ${percent(deviceReturn.d1)} · J+7 ${percent(deviceReturn.d7)} sur ${deviceReturn.base} jour(s) d'usage`
          : "pas encore assez de jours d'usage pour la calculer"}
        .
      </p>
    </section>
  );
}
