"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { Section } from "@/components/Section";
import { API_SCOPES } from "@/lib/api/scopes";
import { usingDemoData } from "@/lib/api/client";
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

/** En démonstration, aucun jeton réel n'existe : on montre un exemple local. */
const DEMO_TOKENS: TokenRow[] = [
  {
    id: "demo-token-1",
    name: "Script de veille",
    prefix: "devnet_pat_demo1",
    scopes: ["read"],
    created_at: "2026-12-20T09:00:00.000Z",
    last_used_at: null,
  },
];

/**
 * Jetons d'API personnels.
 *
 * Le secret n'est affiché qu'une fois, dans un bloc qu'on peut copier. Le
 * reste de l'écran ne manipule que le préfixe : une liste qui afficherait
 * les jetons complets en ferait des secrets de écran, visibles par-dessus
 * l'épaule et dans les captures.
 */
export function ApiTokens() {
  const { profile, loading: sessionLoading } = useSession();
  const demo = usingDemoData();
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
    if (demo) {
      setError("");
      setTokens((current) => current ?? DEMO_TOKENS);
      return;
    }
    if (sessionLoading) return;
    if (!profile?.id) {
      setTokens([]);
      setError("");
      return;
    }
    try {
      const response = await fetch("/api/settings/tokens", { cache: "no-store" });
      if (response.status === 401) {
        setTokens([]);
        setError("Ta session a expiré. Reconnecte-toi pour gérer tes jetons.");
        return;
      }
      if (!response.ok) throw new Error("lecture");
      const body = (await response.json()) as { tokens?: TokenRow[] };
      setError("");
      setTokens(body.tokens ?? []);
    } catch {
      setTokens([]);
      setError("La liste des jetons est indisponible.");
    }
  }, [demo, profile?.id, sessionLoading]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function create() {
    if (!demo && !profile?.id) { setError("Connecte-toi pour créer un jeton."); return; }
    const clean = name.trim();
    if (!clean) {
      setError("Donne un nom au jeton.");
      return;
    }
    if (demo) {
      const secret = `devnet_pat_demo_${Date.now().toString(36)}`;
      const token: TokenRow = {
        id: `demo-${Date.now()}`,
        name: clean,
        prefix: secret.slice(0, 19),
        scopes,
        created_at: new Date().toISOString(),
        last_used_at: null,
      };
      setCreated(secret);
      setCopied(false);
      setName("");
      setScopes(["read"]);
      setMessage("Jeton créé. Copie-le maintenant : il ne sera plus affiché.");
      setTokens((current) => [token, ...(current ?? [])]);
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
    if (!demo && !profile?.id) { setError("Connecte-toi pour gérer tes jetons."); return; }
    if (demo) {
      setTokens((current) => (current ?? []).filter((token) => token.id !== id));
      setMessage("Jeton révoqué.");
      return;
    }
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
    <Section
      icon="key"
      title="API et intégrations"
      tone={4}
      lead={!profile?.id && !demo
        ? "Connecte-toi pour créer et gérer tes jetons d’API."
        : isAdmin
          ? "Un jeton n’ouvre que les accès que tu coches. Ils sont revérifiés à chaque appel."
          : "Un jeton permet à un script ou à une IA de lire DevNet en ton nom."}
    >
      {profile?.id || demo ? <>
      <fieldset className="mt-4">
        <legend className="text-14 font-bold text-chalk">Accès du jeton</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {API_SCOPES.filter((scope) => isAdmin || !scope.adminOnly).map((scope) => {
            return (
              <label
                key={scope.id}
                className="flex cursor-pointer items-start gap-3 rounded-[18px] bg-surface-2 p-3.5"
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
                  className="mt-0.5 size-5 shrink-0 accent-signal"
                />
                <span className="min-w-0">
                  <span className="block text-14 font-semibold text-chalk">
                    {scope.label}
                  </span>
                  <span className="mt-0.5 block text-13 text-chalk-3">
                    {scope.description}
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
          className="h-(--h-tap) min-w-0 shrink-0 rounded-(--radius-input) border border-line-2 bg-surface-2 px-3.5 text-15 text-chalk sm:flex-1"
        />
        <button
          type="button"
          onClick={() => void create()}
          disabled={busy}
          className="btn soft min-h-(--h-tap)"
        >
          <Icon name="plus" size={15} />
          Créer un jeton
        </button>
      </div>

      {created ? (
        <div className="mt-4 rounded-(--radius-input) border border-signal/50 bg-signal-soft p-3">
          <p className="text-xs font-semibold text-signal">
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

      <div className="dsec-sub">
        {error && !tokens?.length ? null : <h3>Jetons actifs</h3>}
        {tokens === null ? (
          <p className="mt-2 text-sm text-chalk-3">Chargement…</p>
        ) : tokens.length === 0 ? (
          error ? null : <p className="mt-2 text-sm text-chalk-3">Aucun jeton pour le moment.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {tokens.map((token) => (
              <li key={token.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-chalk">{token.name}</p>
                  <p className="mt-0.5 text-xs text-chalk-4">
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

      <details className="dsec-more">
        <summary>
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

      <details className="dsec-more">
        <summary>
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
      </> : sessionLoading ? <p className="mt-4 text-sm text-chalk-3" role="status">Vérification de la session…</p> : <p className="mt-4 text-sm text-chalk-3" role="status">Connecte-toi pour accéder à tes jetons d’API.</p>}
    </Section>
  );
}
