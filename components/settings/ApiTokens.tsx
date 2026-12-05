"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { API_SCOPES } from "@/lib/api/scopes";
import { useSession } from "@/hooks/useSession";

interface TokenRow {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  created_at: string;
  last_used_at: string | null;
}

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
 * Jetons d'API personnels.
 *
 * Le secret n'est affiché qu'une fois, dans un bloc qu'on peut copier. Le
 * reste de l'écran ne manipule que le préfixe : une liste qui afficherait
 * les jetons complets en ferait des secrets de écran, visibles par-dessus
 * l'épaule et dans les captures.
 */
export function ApiTokens() {
  const { profile } = useSession();
  const isAdmin = profile?.is_admin === true;
  const [tokens, setTokens] = useState<TokenRow[] | null>(null);
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<string[]>(["read"]);
  const [created, setCreated] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/settings/tokens", { cache: "no-store" });
      if (!response.ok) throw new Error("lecture");
      const body = (await response.json()) as { tokens?: TokenRow[] };
      setTokens(body.tokens ?? []);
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

  async function create() {
    const clean = name.trim();
    if (!clean) {
      setError("Donne un nom au jeton.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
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
      setCopied(false);
      setName("");
      setScopes(["read"]);
      setMessage("Jeton créé. Copie-le maintenant : il ne sera plus affiché.");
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
    setMessage("");
    try {
      const response = await fetch(`/api/settings/tokens?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!response.ok && response.status !== 404) {
        setError("Révocation impossible.");
        return;
      }
      setMessage("Jeton révoqué.");
      await load();
    } catch {
      setError("Révocation impossible.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created);
      setCopied(true);
      setMessage("Jeton copié.");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Copie impossible : sélectionne le texte à la main.");
    }
  }

  return (
    <section className="rounded-(--radius-card) card-flat p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-chalk">API et intégrations</h2>
          <p className="mt-1 max-w-[62ch] text-sm text-chalk-3">
            Un jeton porte des portées précises. Les portées d&apos;administration
            ne sont proposées qu&apos;aux comptes <code className="font-mono">is_admin</code> et
            sont revérifiées à chaque appel : retirer le rôle coupe l&apos;accès
            immédiatement, même si le jeton existe encore.
          </p>
        </div>
        <span className="tag">{isAdmin ? "admin" : "read-only"}</span>
      </div>

      <fieldset className="mt-4">
        <legend className="font-mono text-xs uppercase tracking-wide text-chalk-4">
          Portées
        </legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {API_SCOPES.map((scope) => {
            const disabled = scope.adminOnly && !isAdmin;
            return (
              <label
                key={scope.id}
                className={`flex cursor-pointer items-start gap-2 rounded-(--radius-input) border border-line-2 bg-surface p-2.5 ${
                  disabled ? "opacity-45" : "hover:border-signal"
                }`}
              >
                <input
                  type="checkbox"
                  checked={scopes.includes(scope.id)}
                  disabled={disabled}
                  onChange={(event) =>
                    setScopes((current) =>
                      event.target.checked
                        ? [...new Set([...current, scope.id])]
                        : current.filter((item) => item !== scope.id),
                    )
                  }
                  className="mt-0.5 size-4 accent-signal"
                />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-chalk">
                    {scope.label}
                  </span>
                  <span className="mt-0.5 block text-11 text-chalk-3">
                    {disabled ? "Réservé aux administrateurs." : scope.description}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="api-token-name">Nom du jeton</label>
        <input
          id="api-token-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={80}
          placeholder="Ex. : script de veille"
          className="h-(--h-tap) min-w-0 flex-1 rounded-(--radius-input) border border-line-2 bg-surface px-3 text-sm text-chalk outline-none focus-visible:border-signal"
        />
        <button
          type="button"
          onClick={() => void create()}
          disabled={busy}
          className="btn-action inline-flex h-(--h-tap) items-center justify-center gap-2 rounded-(--radius-input) bg-signal px-4 text-sm font-semibold text-ink disabled:opacity-40"
        >
          <Icon name="plus" size={15} />
          Créer un jeton
        </button>
      </div>

      {created ? (
        <div className="mt-4 rounded-(--radius-input) border border-signal/50 bg-signal-soft p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-signal">
            Copie ce secret maintenant
          </p>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
            <code className="min-w-0 flex-1 break-all rounded bg-surface px-3 py-2 font-mono text-xs text-chalk">
              {created}
            </code>
            <button
              type="button"
              onClick={() => void copy()}
              className="btn-action inline-flex h-(--h-tap) items-center justify-center gap-2 rounded-(--radius-input) border border-line-2 px-3 text-sm text-chalk"
            >
              <Icon name="copy" size={15} />
              {copied ? "Copié" : "Copier"}
            </button>
          </div>
          <p className="mt-2 text-xs text-chalk-3">
            Il ne sera plus jamais affiché. En cas de perte, révoque-le et crée-en un autre.
          </p>
        </div>
      ) : null}

      {message ? <p className="mt-3 text-sm text-signal">{message}</p> : null}
      {error ? <p role="alert" className="mt-3 text-sm text-danger">{error}</p> : null}

      <div className="mt-5">
        <h3 className="font-mono text-xs uppercase tracking-wide text-chalk-4">
          Jetons actifs
        </h3>
        {tokens === null ? (
          <p className="mt-2 text-sm text-chalk-3">Chargement…</p>
        ) : tokens.length === 0 ? (
          <p className="mt-2 text-sm text-chalk-3">Aucun jeton pour le moment.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {tokens.map((token) => (
              <li key={token.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-chalk">{token.name}</p>
                  <p className="mt-0.5 font-mono text-xs text-chalk-4">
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
                  className="btn-action inline-flex h-9 items-center gap-1.5 rounded-(--radius-input) border border-line-2 px-3 text-xs text-chalk-3 hover:border-danger hover:text-danger disabled:opacity-40"
                >
                  <Icon name="trash" size={13} />
                  Révoquer
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <details className="mt-4 rounded-(--radius-input) border border-line p-3">
        <summary className="cursor-pointer text-sm font-medium text-chalk-2">
          Utiliser l&apos;API
        </summary>
        <pre className="mt-3 overflow-x-auto rounded bg-ink p-3 font-mono text-xs leading-relaxed text-chalk-2">
          <code>{`curl -H "Authorization: Bearer devnet_pat_…" \\
  https://<ton-domaine>/api/v1/posts?limit=10`}</code>
        </pre>
        <p className="mt-2 text-xs text-chalk-3">
          Routes publiques : <code className="font-mono">/api/v1/me</code>,{" "}
          <code className="font-mono">/api/v1/posts</code>. Pilotage de la tour :{" "}
          <code className="font-mono">/api/v1/connect</code>,{" "}
          <code className="font-mono">/api/v1/telemetry</code>,{" "}
          <code className="font-mono">/api/v1/accounts</code>,{" "}
          <code className="font-mono">/api/v1/team</code>,{" "}
          <code className="font-mono">/api/v1/reports</code>,{" "}
          <code className="font-mono">/api/v1/system</code>. Les communautés
          restreintes restent exclues.
        </p>
      </details>

      <details className="mt-3 rounded-(--radius-input) border border-line p-3">
        <summary className="cursor-pointer text-sm font-medium text-chalk-2">
          Brancher une IA sur le serveur MCP
        </summary>
        <pre className="mt-3 overflow-x-auto rounded bg-ink p-3 font-mono text-xs leading-relaxed text-chalk-2">
          <code>{`{
  "mcpServers": {
    "devnet": {
      "type": "streamable-http",
      "url": "https://<ton-domaine>/api/mcp",
      "headers": { "Authorization": "Bearer devnet_pat_…" }
    }
  }
}`}</code>
        </pre>
        <p className="mt-2 text-xs text-chalk-3">
          Les outils visibles dépendent des portées du jeton. Les actions
          sensibles (rôles, modération, suppression) restent soumises aux
          garde-fous serveur et à une confirmation explicite.
        </p>
      </details>
    </section>
  );
}
