"use client";

import { useCallback, useEffect, useState } from "react";
import { Loading } from "@/components/Avatar";
import type {
  ModerationEnsembleConfiguration,
  ModerationProviderState,
} from "@/lib/trust-safety/providers";

/**
 * Fournisseurs IA — ce qui est branché, ce qui reste local.
 *
 * L'écran ne déclenche aucun appel externe : l'ouvrir ne consomme pas de
 * quota. Il sépare trois choses qu'on confond vite :
 *
 *  1. **configuré** — une clé existe côté serveur ;
 *  2. **actif** — le fournisseur participe réellement au consensus ;
 *  3. **constat** — une ligne a été retenue dans la file de modération.
 *
 * Un fournisseur configuré mais désactivé n'est pas une panne. Un fournisseur
 * actif sans constat n'est pas une preuve qu'il fonctionne : cela veut dire
 * qu'il n'a rien retenu sur les textes analysés.
 */

type Severity = "info" | "warning" | "critical";

type ProviderUsage = {
  findings24h: number;
  findings7d: number;
  critical24h: number;
  lastFindingAt: string | null;
};

type Finding = {
  id: string;
  provider: string;
  category: string | null;
  score: number | null;
  targetType: string;
  targetId: string;
  severity: Severity;
  reason: string;
  status: "open" | "confirmed" | "dismissed";
  createdAt: string;
  details: Record<string, string | number | boolean | string[] | null>;
};

type Payload = {
  checkedAt: string;
  databaseAvailable: boolean;
  config: ModerationEnsembleConfiguration;
  providers: ModerationProviderState[];
  usage: Record<string, ProviderUsage>;
  totals: {
    findings24h: number;
    findings7d: number;
    critical24h: number;
    consensus24h: number;
  };
  findings: Finding[];
};

const SEVERITY_TONE: Record<Severity, string> = {
  critical: "text-danger border-danger",
  warning: "text-signal border-signal",
  info: "text-chalk-3 border-line-3",
};

function quotaText(quota: { limit: number; window: "minute" | "jour"; unit: string }): string {
  const suffix = quota.window === "minute" ? "min" : "j";
  return `${quota.limit.toLocaleString("fr-FR")} ${quota.unit}/${suffix}`;
}

function stateLabel(provider: ModerationProviderState): string {
  if (provider.alwaysOn) return "Toujours actif";
  if (provider.enabled) return "Actif";
  if (provider.configured) return "Configuré, désactivé";
  return "Non configuré";
}

function stateTone(provider: ModerationProviderState): string {
  if (provider.alwaysOn || provider.enabled) return "border-signal text-signal";
  if (provider.configured) return "border-line-3 text-chalk-3";
  return "border-line-3 text-chalk-4";
}

async function readProviders(): Promise<Payload> {
  const response = await fetch("/api/admin/moderation/providers", { cache: "no-store" });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error ?? `lecture impossible (${response.status})`);
  }
  return (await response.json()) as Payload;
}

export function AdminModerationProviders() {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      setData(await readProviders());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "lecture impossible");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const next = await readProviders();
        if (alive) {
          setData(next);
          setError(null);
        }
      } catch (cause) {
        if (alive) setError(cause instanceof Error ? cause.message : "lecture impossible");
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!data && !error) return <Loading label="Lecture des fournisseurs de modération" />;

  return (
    <div className="divide-y divide-line-2">
      <section className="px-4 py-5" aria-labelledby="providers-summary">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="providers-summary" className="font-display text-display-m font-semibold">
            Fournisseurs de modération
          </h2>
          <button
            type="button"
            onClick={() => void load()}
            disabled={busy}
            className="min-h-11 rounded-md border border-line-3 px-3 text-12
              text-chalk-3 disabled:opacity-50"
          >
            Actualiser
          </button>
        </div>

        {error && (
          <p role="alert" className="mt-3 border-l-2 border-danger pl-3 text-13 text-danger">
            {error}
          </p>
        )}

        {data && (
          <>
            <dl className="mt-3 grid grid-cols-2 gap-3 border-y border-line-2 py-3 sm:grid-cols-4">
              {([
                ["Constats 24 h", data.totals.findings24h, data.totals.critical24h > 0],
                ["Constats 7 j", data.totals.findings7d, false],
                ["Critiques 24 h", data.totals.critical24h, data.totals.critical24h > 0],
                ["Consensus 24 h", data.totals.consensus24h, false],
              ] as const).map(([label, value, danger]) => (
                <div key={label}>
                  <dt className="text-12 text-chalk-4">{label}</dt>
                  <dd
                    className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                      danger ? "text-danger" : "text-chalk"
                    }`}
                  >
                    {value.toLocaleString("fr-FR")}
                  </dd>
                </div>
              ))}
            </dl>

            <p className="mt-3 max-w-prose text-12 leading-relaxed text-chalk-4">
              Ces nombres sont des <strong className="font-semibold text-chalk-3">constats</strong>{" "}
              enregistrés, pas des requêtes envoyées. Les quotas sont des plafonds
              gratuits documentés, pas un solde mesuré. L&apos;écran n&apos;appelle
              aucun fournisseur.
            </p>

            <dl className="mt-3 grid gap-x-4 gap-y-2 text-12 sm:grid-cols-2">
              <div className="flex justify-between gap-3 border-b border-line-2 py-1.5">
                <dt className="text-chalk-4">Mode du consensus</dt>
                <dd className="font-mono text-chalk-2">
                  {data.config.mode === "off" ? "désactivé" : "automatique"}
                </dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-line-2 py-1.5">
                <dt className="text-chalk-4">Délai texte</dt>
                <dd className="font-mono text-chalk-2">{data.config.timeoutMs} ms</dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-line-2 py-1.5">
                <dt className="text-chalk-4">Délai image</dt>
                <dd className="font-mono text-chalk-2">{data.config.imageTimeoutMs} ms</dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-line-2 py-1.5">
                <dt className="text-chalk-4">Fournisseurs demandés</dt>
                <dd className="font-mono text-chalk-2">
                  {data.config.requested.length > 0
                    ? data.config.requested.join(", ")
                    : "tous ceux configurés"}
                </dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-line-2 py-1.5">
                <dt className="text-chalk-4">Messages privés</dt>
                <dd className="font-mono text-chalk-2">
                  {data.config.privateMessages ? "envoyés aux fournisseurs" : "filtrés localement"}
                </dd>
              </div>
            </dl>

            {!data.databaseAvailable && (
              <p
                role="status"
                className="mt-3 border-l-2 border-signal pl-3 text-13 text-signal"
              >
                La base est indisponible : les fournisseurs sont affichés, mais
                les constats et leurs compteurs ne peuvent pas être lus.
              </p>
            )}
          </>
        )}
      </section>

      {data && (
        <section className="px-4 py-5" aria-labelledby="providers-list">
          <h3 id="providers-list" className="font-display text-15 font-semibold">
            Chaîne de décision
          </h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {data.providers.map((provider) => {
              const usage = data.usage[provider.id];
              return (
                <article
                  key={provider.id}
                  className="rounded-md border border-line-2 bg-surface-2 p-3"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h4 className="font-display text-13 font-semibold text-chalk">
                      {provider.label}
                    </h4>
                    <span
                      className={`border-l-2 pl-2 font-mono text-11 font-semibold ${
                        stateTone(provider)
                      }`}
                    >
                      {stateLabel(provider)}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-11 text-chalk-4">{provider.model}</p>
                  <p className="mt-2 text-12 text-chalk-3">
                    Capacités : {provider.capabilities.join(" · ")}
                  </p>

                  <div className="mt-2 border-t border-line-2 pt-2">
                    <p className="text-11 text-chalk-4">Quota gratuit</p>
                    {provider.quotas.length === 0 ? (
                      <p className="mt-1 text-12 text-chalk-3">Aucun quota réseau.</p>
                    ) : (
                      <ul className="mt-1 space-y-0.5 text-12 text-chalk-2">
                        {provider.quotas.map((quota) => (
                          <li key={`${quota.window}-${quota.limit}-${quota.unit}`}>
                            {quotaText(quota)}
                            {quota.note && (
                              <span className="block text-11 text-chalk-4">{quota.note}</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 border-t border-line-2 pt-2 font-mono text-11 text-chalk-4">
                    <span>
                      24 h : {(usage?.findings24h ?? 0).toLocaleString("fr-FR")}
                    </span>
                    <span>
                      7 j : {(usage?.findings7d ?? 0).toLocaleString("fr-FR")}
                    </span>
                    {usage?.critical24h ? (
                      <span className="text-danger">critiques : {usage.critical24h}</span>
                    ) : null}
                  </div>
                  <p className="mt-2 text-12 leading-relaxed text-chalk-4">{provider.note}</p>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {data && (
        <section className="px-4 py-5" aria-labelledby="providers-findings">
          <h3 id="providers-findings" className="font-display text-15 font-semibold">
            Derniers constats du consensus
          </h3>
          <p className="mt-1 max-w-prose text-12 text-chalk-4">
            Catégorie, moteur et score uniquement. Le contenu signalé n&apos;est
            jamais recopié ici.
          </p>

          {data.findings.length === 0 ? (
            <p className="mt-3 text-13 text-chalk-4">
              Aucun constat externe enregistré. Si le mode est désactivé ou
              qu&apos;aucune clé n&apos;est présente, c&apos;est le comportement attendu.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-line-2 border-y border-line-2">
              {data.findings.map((finding) => (
                <li key={finding.id} className="py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-mono text-12 text-chalk-4">
                      {finding.provider} · {finding.category ?? "sans catégorie"}
                    </span>
                    <span
                      className={`border-l-2 pl-2 font-mono text-12 font-semibold ${
                        SEVERITY_TONE[finding.severity]
                      }`}
                    >
                      {finding.severity}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-12 text-chalk-3">
                    {finding.reason}
                    {finding.score !== null && (
                      <span className="text-chalk-4"> · score {finding.score.toFixed(2)}</span>
                    )}
                  </p>
                  <p className="mt-1 font-mono text-11 text-chalk-4">
                    {finding.targetType} · {finding.targetId.slice(0, 12)}… ·{" "}
                    {new Date(finding.createdAt).toLocaleString("fr-FR")} · {finding.status}
                  </p>
                  <details className="mt-2">
                    <summary className="cursor-pointer text-12 font-semibold text-signal">
                      Détail technique
                    </summary>
                    <dl className="mt-2 grid gap-1 border-l-2 border-line-3 pl-3 font-mono text-11 text-chalk-3">
                      <div className="flex justify-between gap-3">
                        <dt className="text-chalk-4">Constat</dt>
                        <dd className="text-right break-all">{finding.id}</dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-chalk-4">Cible</dt>
                        <dd className="text-right break-all">{finding.targetId}</dd>
                      </div>
                      {Object.entries(finding.details).map(([key, value]) => (
                        <div key={key} className="flex justify-between gap-3">
                          <dt className="text-chalk-4">{key}</dt>
                          <dd className="text-right break-all">
                            {Array.isArray(value) ? value.join(", ") : String(value)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {data && (
        <p className="px-4 py-4 text-11 text-chalk-4">
          Lu le {new Date(data.checkedAt).toLocaleString("fr-FR")}. Un fournisseur
          en panne est ignoré après le délai maximal : le moteur local et les
          autres fournisseurs continuent.
        </p>
      )}
    </div>
  );
}
