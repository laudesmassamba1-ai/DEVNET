"use client";

/**
 * L'espace GitHub : les dépôts du compte connecté, dans l'app.
 *
 * On ne renvoie pas l'utilisateur vers github.com pour choisir un dépôt :
 * la liste est lue par la route `/api/github/repos`, et chaque ligne
 * mène à `/github/[owner]/[repo]` — un écran DevNet qui montre le code,
 * les commits et les branches. C'est le point d'entrée de « copier vers
 * DevNet » : un dépôt peut y être importé comme projet, fichiers et
 * historique compris.
 */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";

import { FxIcon } from "@/components/flamme/FxIcon";
import { useToast } from "@/components/Toast";
import { isDemoMode } from "@/lib/backend";
import { DEMO_GITHUB_REPOS } from "@/lib/github/demo";
import { useSession } from "@/hooks/useSession";
import { importGithubRepo } from "@/lib/github/import";
import { GITHUB_ERROR_TEXT, type GithubReadError } from "@/lib/github/read";
import type { GithubRepo } from "@/lib/types";
import { timeAgo } from "@/lib/utils";

export default function GithubPage() {
  const { profile } = useSession();
  const toast = useToast();
  const router = useRouter();

  const [repos, setRepos] = useState<GithubRepo[] | null>(null);
  const [error, setError] = useState<GithubReadError | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [reloading, setReloading] = useState(false);

  const load = useCallback(async () => {
    setReloading(true);
    try {
      // En démonstration, aucun jeton GitHub côté serveur : la demande
      // reviendrait en 401 — un bruit de console qui ne dit rien à l'écran.
      if (isDemoMode()) {
        setError(null);
        setRepos(DEMO_GITHUB_REPOS);
        return;
      }
      const res = await fetch("/api/github/repos", { cache: "no-store" });
      const body = (await res.json().catch(() => null)) as
        | { repos?: GithubRepo[]; error?: string }
        | null;
      if (!res.ok) {
        setError((body?.error as GithubReadError) ?? "api");
        setRepos(null);
        return;
      }
      setError(null);
      setRepos(body?.repos ?? []);
    } catch {
      setError("api");
      setRepos(null);
    } finally {
      setReloading(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  function connect() {
    if (!profile) return;
    const params = new URLSearchParams({ u: profile.id, next: "/github" });
    // `/api/github/authorize` répond en 302 vers github.com : la
    // navigation doit donc être top-level, le jeton arrive sur Set-Cookie
    // d'une réponse de navigation. `router.push` la ferait en fetch SPA.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/api/github/authorize?${params.toString()}`);
  }

  async function importRepo(repo: GithubRepo) {
    if (!profile) return;
    setBusy(repo.full_name);
    const res = await importGithubRepo({
      owner: repo.owner,
      repo: repo.name,
      owner_: { id: profile.id, prenom: profile.prenom, email: profile.email ?? "" },
      language: repo.language ?? undefined,
    });
    setBusy(null);

    if (res.error) {
      const known = (GITHUB_ERROR_TEXT as Record<string, string>)[res.error];
      return toast(`Import : ${known ?? res.error}`, "err");
    }
    toast(
      res.truncated
        ? `Importé — ${res.imported} commit(s), historique tronqué`
        : `Importé — ${res.imported} commit(s)`,
    );
    if (res.project) router.push(`/projects/${res.project.id}`);
  }

  const q = query.trim().toLowerCase();
  const visible = (repos ?? []).filter(
    (r) =>
      !q
      || r.full_name.toLowerCase().includes(q)
      || (r.description ?? "").toLowerCase().includes(q)
      || (r.language ?? "").toLowerCase().includes(q),
  );

  // Un jeton absent, révoqué ou sans le scope `repo` demande de
  // reconnecter GitHub ; tout le reste (panne réseau, limite de débit)
  // se répare en réessayant.
  const needsConnect = error === "no-token" || error === "no-scope";

  return (
    <AppShell
      title="GitHub"
      path="~/github"
      action={
        <button
          type="button"
          className="btn out"
          style={{ height: 36, padding: "0 14px", fontSize: 13 }}
          data-tour="github-refresh"
          onClick={() => void load()}
        >
          Rafraîchir
        </button>
      }
    >
      <div>
        <p className="meta" style={{ padding: "0 16px 12px", lineHeight: 1.5 }}>
          Le code, les commits et les branches de tes dépôts GitHub, lisibles ici. Un dépôt se
          copie vers un projet, historique compris.
        </p>

        {repos === null && !error ? (
          <p className="meta" style={{ padding: "24px 16px" }}>Lecture de tes dépôts GitHub…</p>
        ) : error ? (
          <div className="rcard" style={{ margin: "8px 16px", display: "grid", gap: 10, justifyItems: "start" }}>
            <h3 className="disp">Dépôts indisponibles</h3>
            <p className="meta">{GITHUB_ERROR_TEXT[error]}</p>
            {needsConnect ? (
              <button
                type="button"
                onClick={connect}
                className="btn pri"
                style={{ height: 38, padding: "0 16px", fontSize: 13 }}
              >
                Connecter GitHub
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void load()}
                className="btn out"
                style={{ height: 38, padding: "0 16px", fontSize: 13 }}
              >
                Réessayer
              </button>
            )}
          </div>
        ) : (
          <div data-tour="github-list">
            <label className="search" style={{ marginTop: 0 }}>
              <FxIcon name="search" size={20} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filtrer tes dépôts"
                aria-label="Filtrer tes dépôts"
              />
            </label>

            {reloading && (
              <p className="meta" style={{ padding: "0 16px 8px" }}>Actualisation…</p>
            )}

            {visible.length === 0 ? (
              <p className="meta" style={{ padding: "24px 16px" }}>
                {query
                  ? "Aucun dépôt ne correspond au filtre."
                  : "Ton compte n'a aucun dépôt lisible."}
              </p>
            ) : (
              <div style={{ paddingBottom: 16 }}>
                {visible.map((r) => (
                  <div key={r.id} className="row">
                    <span
                      className="av sq"
                      style={{ "--s": "46px", "--bgc": "var(--raised)", "--fgc": "var(--ptx)" } as React.CSSProperties}
                      aria-hidden="true"
                    >
                      <FxIcon name={r.private ? "lock" : "git"} size={20} />
                    </span>
                    <div className="mid">
                      <div className="l1">
                        <b>
                          <Link href={`/github/${r.owner}/${r.name}`}>{r.full_name}</Link>
                        </b>
                      </div>
                      {r.description && (
                        <div className="l2">
                          <span className="tx">
                            <span>{r.description}</span>
                          </span>
                        </div>
                      )}
                      <div className="meta" style={{ marginTop: 3 }}>
                        {r.language ? `${r.language} · ` : ""}
                        {r.pushed_at ? `poussé ${timeAgo(r.pushed_at)}` : ""}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void importRepo(r)}
                      disabled={busy !== null || !profile}
                      className="btn out"
                      style={{ height: 36, padding: "0 14px", fontSize: 13 }}
                    >
                      {busy === r.full_name ? "Import…" : "Importer"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
