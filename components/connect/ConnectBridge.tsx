"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { API_SCOPES } from "@/lib/api/scopes";
import { Empty, Panel, SectionHeader } from "./ui";

type TokenRow = {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  created_at: string;
  last_used_at: string | null;
};

const TOOLS: { name: string; label: string; scope: string; destructive?: boolean }[] = [
  { name: "devnet_overview", label: "Vue d'ensemble", scope: "analytics:read" },
  { name: "devnet_telemetry", label: "Télémétrie", scope: "telemetry:read" },
  { name: "devnet_search_accounts", label: "Chercher un compte", scope: "accounts:read" },
  { name: "devnet_list_admins", label: "Lister les admins", scope: "accounts:read" },
  { name: "devnet_set_admin", label: "Nommer / retirer un admin", scope: "admins:write" },
  { name: "devnet_list_reports", label: "Lister les signalements", scope: "moderation:read" },
  { name: "devnet_resolve_report", label: "Classer un signalement", scope: "moderation:write" },
  { name: "devnet_system_status", label: "État du système", scope: "analytics:read" },
  {
    name: "devnet_delete_account",
    label: "Supprimer un compte",
    scope: "accounts:delete",
    destructive: true,
  },
];

const SCOPE_LABEL = new Map<string, string>(
  API_SCOPES.map((scope) => [scope.id, scope.label]),
);

const dateFormat = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function readableDate(value: string | null): string {
  if (!value) return "jamais";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateFormat.format(date);
}

/**
 * Pont entre la tour et le reste du monde : jetons, API HTTP et MCP.
 *
 * Les jetons affichés ici sont ceux du compte connecté, créés par la route
 * `/api/settings/tokens` : la tour ne manipule jamais leur empreinte. Les
 * portées sensibles restent accordées par le serveur, pas par cet écran.
 */
export function ConnectBridge() {
  const [origin, setOrigin] = useState("");
  const [tokens, setTokens] = useState<TokenRow[] | null>(null);
  const [name, setName] = useState("devnet-connect");
  const [scopes, setScopes] = useState<string[]>([
    "analytics:read",
    "telemetry:read",
    "accounts:read",
    "admins:write",
    "moderation:read",
    "moderation:write",
    "read",
  ]);
  const [created, setCreated] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setOrigin(window.location.origin), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/settings/tokens", { cache: "no-store" });
      if (!response.ok) throw new Error("lecture");
      const body = (await response.json()) as { tokens?: TokenRow[] };
      setTokens(body.tokens ?? []);
      setError("");
    } catch {
      setTokens([]);
      setError("La liste des jetons est indisponible.");
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      window.setTimeout(() => setCopied(""), 2000);
    } catch {
      setError("Copie impossible : sélectionne le texte à la main.");
    }
  }

  async function create() {
    const clean = name.trim();
    if (!clean) {
      setError("Donne un nom au jeton.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    setCreated(null);
    try {
      const response = await fetch("/api/settings/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: clean, scopes }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        token?: string;
        error?: string;
      };
      if (!response.ok || !body.token) {
        setError(body.error ?? "Création impossible.");
        return;
      }
      setCreated(body.token);
      setNotice("Jeton créé. Il ne sera plus affiché.");
      await load();
    } catch {
      setError("Création impossible. Vérifie ta connexion.");
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    setBusy(true);
    setError("");
    try {
      await fetch(`/api/settings/tokens?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      setNotice("Jeton révoqué.");
      await load();
    } catch {
      setError("Révocation impossible.");
    } finally {
      setBusy(false);
    }
  }

  const mcpUrl = `${origin}/api/mcp`;
  const apiUrl = `${origin}/api/v1/connect`;

  return (
    <div className="space-y-4">
      <SectionHeader
        eyebrow="Interopérabilité"
        title="API & MCP"
        description="Un jeton Bearer ouvre les mêmes lectures et les mêmes gestes que la tour, depuis devnet-connect, un script ou une IA. Les portées sont revérifiées à chaque appel et le rôle administrateur est relu en base."
        actions={
          <span className="tag">
            <Icon name="command" size={12} /> MCP 2025-06-18
          </span>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Points d'entrée" hint="Tout passe par le même jeton.">
          <div className="space-y-3">
            {[
              ["API de pilotage", apiUrl, "connect"],
              ["Serveur MCP", mcpUrl, "mcp"],
            ].map(([label, value, key]) => (
              <div key={key} className="rounded-(--radius-input) border border-line-2 bg-surface-2 p-3">
                <p className="font-mono text-11 uppercase tracking-wider text-chalk-4">{label}</p>
                <p className="mt-1 break-all font-mono text-12 text-chalk-2">{value || "…"}</p>
                <button
                  type="button"
                  onClick={() => void copy(key, value)}
                  className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-(--radius-input)
                    border border-line-3 px-2.5 text-11 font-semibold text-chalk-3 hover:border-signal hover:text-chalk"
                >
                  <Icon name="copy" size={12} />
                  {copied === key ? "Copié" : "Copier"}
                </button>
              </div>
            ))}
            <p className="text-12 leading-relaxed text-chalk-4">
              En-tête : <code className="font-mono text-chalk-2">Authorization: Bearer devnet_pat_…</code>.
              Aucun cookie n&apos;est nécessaire.
            </p>
          </div>
        </Panel>

        <Panel
          title="Créer un jeton"
          hint="Un jeton par usage : révoquer l'un ne coupe pas les autres."
        >
          <label className="block">
            <span className="font-mono text-11 uppercase tracking-wider text-chalk-4">Nom</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              className="mt-1 h-(--h-tap) w-full rounded-(--radius-input) border border-line-2 bg-surface-2 px-3 text-13 text-chalk outline-none focus-visible:border-signal"
            />
          </label>
          <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
            {API_SCOPES.map((scope) => (
              <label
                key={scope.id}
                className="flex cursor-pointer items-start gap-2 rounded-(--radius-input) border border-line-2 px-2.5 py-2 text-12 hover:border-signal"
              >
                <input
                  type="checkbox"
                  checked={scopes.includes(scope.id)}
                  onChange={(event) =>
                    setScopes((current) =>
                      event.target.checked
                        ? [...new Set([...current, scope.id])]
                        : current.filter((item) => item !== scope.id),
                    )
                  }
                  className="mt-0.5 size-3.5 accent-signal"
                />
                <span className="min-w-0">
                  <span className="block font-semibold text-chalk-2">{scope.label}</span>
                  <span className="block font-mono text-11 text-chalk-4">{scope.id}</span>
                </span>
              </label>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void create()}
            disabled={busy}
            className="mt-3 inline-flex h-(--h-tap) items-center gap-2 rounded-(--radius-input)
              bg-signal px-4 text-13 font-bold text-void disabled:opacity-40"
          >
            <Icon name="plus" size={14} />
            Créer
          </button>
          {created ? (
            <div className="mt-3 rounded-(--radius-input) border border-signal/50 bg-signal-soft p-3">
              <p className="text-11 font-semibold uppercase tracking-wide text-signal">
                Copie ce secret maintenant
              </p>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <code className="min-w-0 flex-1 break-all rounded bg-surface px-2.5 py-2 font-mono text-11 text-chalk">
                  {created}
                </code>
                <button
                  type="button"
                  onClick={() => void copy("secret", created)}
                  className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-(--radius-input) border border-line-3 px-3 text-12 text-chalk"
                >
                  <Icon name="copy" size={12} />
                  {copied === "secret" ? "Copié" : "Copier"}
                </button>
              </div>
            </div>
          ) : null}
          {notice ? <p className="mt-2 text-12 text-signal">{notice}</p> : null}
          {error ? (
            <p role="alert" className="mt-2 text-12 text-danger">
              {error}
            </p>
          ) : null}
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2" title="Outils MCP" hint="La liste renvoyée par tools/list est filtrée par les portées du jeton.">
          <ul className="divide-y divide-line">
            {TOOLS.map((tool) => (
              <li key={tool.name} className="flex flex-wrap items-center gap-2 py-2.5">
                <code className="font-mono text-12 text-chalk">{tool.name}</code>
                {tool.destructive ? (
                  <span className="tag border-danger/40 text-danger">irréversible</span>
                ) : null}
                <span className="ml-auto font-mono text-11 text-chalk-4">{tool.scope}</span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Brancher une IA" hint="Configuration Streamable HTTP.">
          <pre className="overflow-x-auto rounded bg-ink p-3 font-mono text-11 leading-relaxed text-chalk-2">
            <code>{`{
  "mcpServers": {
    "devnet": {
      "type": "streamable-http",
      "url": "${mcpUrl || "https://…/api/mcp"}",
      "headers": {
        "Authorization": "Bearer devnet_pat_…"
      }
    }
  }
}`}</code>
          </pre>
          <p className="mt-2 text-12 leading-relaxed text-chalk-4">
            Les outils destructeurs exigent une portée dédiée et une confirmation
            (pseudo exact). Une IA ne peut donc pas supprimer un compte par
            inadvertance avec un jeton de lecture.
          </p>
        </Panel>
      </div>

      <Panel
        title="Mascotte"
        hint="Nyota est native ; une scène Spline peut la remplacer sans redéploiement du code."
      >
        <p className="text-12 leading-relaxed text-chalk-2">
          Le serveur MCP Spline (<code className="font-mono text-chalk">mcp.spline.design/mcp</code>)
          fonctionne par OAuth avec un compte Spline : la connexion se fait dans
          ton navigateur, jamais avec une clé collée ici. Une fois la scène
          publiée, renseigne son URL publique dans{" "}
          <code className="font-mono text-chalk">NEXT_PUBLIC_SPLINE_SCENE_URL</code>. Sans
          cette variable, Nyota utilise la mascotte CSS embarquée : aucun réseau,
          aucun asset, aucun script tiers.
        </p>
      </Panel>

      <Panel title="Jetons actifs" hint="Le secret n'est jamais relu : seuls le préfixe et les portées restent visibles.">
        {tokens === null ? (
          <p className="text-13 text-chalk-3">Chargement…</p>
        ) : tokens.length === 0 ? (
          <Empty>Aucun jeton pour ce compte. Crée-en un ci-dessus.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {tokens.map((token) => (
              <li key={token.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-13 font-semibold text-chalk">{token.name}</p>
                  <p className="mt-0.5 font-mono text-11 text-chalk-4">
                    {token.prefix}… · créé le {readableDate(token.created_at)} · utilisé{" "}
                    {readableDate(token.last_used_at)}
                  </p>
                  <p className="mt-1 flex flex-wrap gap-1">
                    {(token.scopes ?? ["read"]).map((scope) => (
                      <span key={scope} className="tag">
                        {SCOPE_LABEL.get(scope) ?? scope}
                      </span>
                    ))}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void revoke(token.id)}
                  disabled={busy}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-(--radius-input)
                    border border-line-2 px-3 text-11 text-chalk-3 hover:border-danger hover:text-danger disabled:opacity-40"
                >
                  <Icon name="trash" size={12} />
                  Révoquer
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
