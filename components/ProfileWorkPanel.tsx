"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Avatar, Loading } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Icon } from "@/components/Icon";
import { Section, SectionLink } from "@/components/Section";
import { ProjectCard } from "@/components/ProjectCard";
import { ScoreTrajectory } from "@/components/ScoreTrajectory";
import { useToast } from "@/components/Toast";
import {
  fetchProjectsByUser,
  summarizeRepoScores,
  type ProjectCard as ProjectCardData,
  type RepoScoreSummary,
} from "@/lib/repo";
import {
  connectGithub,
  disconnectGithub,
  fetchConnection,
} from "@/lib/github/connect";
import { api } from "@/lib/api/client";
import { isDemoMode } from "@/lib/backend";
import type { Group, GroupRole, GithubConnection, GithubRepo } from "@/lib/types";

type WorkGroup = Group & { role: GroupRole };
type RepositoryLink = { project_id: string; owner: string; repo: string };

const ROLE_LABEL: Record<GroupRole, string> = {
  owner: "créateur",
  moderator: "modérateur",
  member: "membre",
};

/**
 * Les dépôts du compte GitHub connecté, pour les montrer là où l'on
 * vient de connecter — un lien vers GitHub suffit à promettre des
 * dépôts, une liste les montre. Renvoie `null` quand il n'y a pas de
 * jeton ou que GitHub ne répond pas : l'écran retombe alors sur le lien.
 */
async function fetchRepos(): Promise<GithubRepo[] | null> {
  try {
    const res = await fetch("/api/github/repos", { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as { repos?: GithubRepo[] } | null;
    return data?.repos ?? null;
  } catch {
    return null;
  }
}

export function ProfileWorkPanel({ profileId }: { profileId: string }) {
  const toast = useToast();
  const [projects, setProjects] = useState<ProjectCardData[] | null>(null);
  const [groups, setGroups] = useState<WorkGroup[] | null>(null);
  const [repositories, setRepositories] = useState<Map<string, RepositoryLink>>(new Map());
  const [scores, setScores] = useState<RepoScoreSummary | null>(null);
  const [connection, setConnection] = useState<GithubConnection | null | undefined>(undefined);
  const [repos, setRepos] = useState<GithubRepo[] | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);
  /** Connexion sans OAuth : jeton personnel, vérifié puis chiffré au cookie. */
  const [tokenOpen, setTokenOpen] = useState(false);
  const [token, setToken] = useState("");
  const [tokenBusy, setTokenBusy] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;

    async function load() {
      const params = new URLSearchParams(window.location.search);
      const outcome = params.get("gh");
      let github: GithubConnection | null;

      if (outcome) {
        window.history.replaceState(window.history.state, "", "/profile?tab=work");
      }

      if (outcome === "ok") {
        const callbackUser = params.get("u");

        if (callbackUser !== profileId) {
          toast("Connexion GitHub non associée à ce compte", "err");
          github = await fetchConnection(profileId);
        } else {
          const response = await fetch("/api/github/identity", { cache: "no-store" });
          const identity = (await response.json().catch(() => null)) as { login?: string } | null;
          if (!response.ok || !identity?.login) {
            toast("Identité GitHub impossible à vérifier", "err");
            github = await fetchConnection(profileId);
          } else {
            const saved = await connectGithub(profileId, identity.login);
            github = saved.connection;
            if (saved.error) toast("Connexion GitHub impossible", "err");
            else toast(`GitHub connecté : @${identity.login}`);
          }
        }
      } else {
        github = await fetchConnection(profileId);
        if (outcome === "denied") toast("Connexion GitHub annulée", "err");
        if (outcome === "failed" || outcome === "state") {
          toast("Échange GitHub échoué. Réessaie.", "err");
        }
        if (outcome === "unconfigured") {
          toast("Configure OAuth GitHub dans .env.local", "err");
        }
      }

      const [userProjects, memberships] = await Promise.all([
        fetchProjectsByUser(profileId),
        api
          .from("group_members")
          .select("group_id, role")
          .eq("user_id", profileId),
      ]);

      // En démonstration, la « connexion » est une ligne de la boutique
      // locale : aucun jeton GitHub côté serveur, la route répondrait un
      // 401 que Chromium consignerait dans la console. On ne demande pas.
      const repoList = github && !isDemoMode() ? await fetchRepos() : null;

      const memberRows = (memberships.data as { group_id: string; role: GroupRole }[] | null) ?? [];
      const groupIds = memberRows.map((member) => member.group_id);
      const projectIds = userProjects.map((project) => project.id);

      const [groupResult, repositoryResult, scoreSummary] = await Promise.all([
        groupIds.length
          ? api.from("groups").select("*").in("id", groupIds)
          : Promise.resolve({ data: [] }),
        projectIds.length
          ? api
              .from("project_links")
              .select("project_id, owner, repo")
              .in("project_id", projectIds)
          : Promise.resolve({ data: [] }),
        summarizeRepoScores(userProjects),
      ]);

      if (!alive) return;

      const roles = new Map(memberRows.map((member) => [member.group_id, member.role]));
      const workGroups = ((groupResult.data as Group[] | null) ?? [])
        .map((group) => ({ ...group, role: roles.get(group.id) ?? "member" as GroupRole }))
        .sort((a, b) => a.name.localeCompare(b.name, "fr"));

      setProjects(userProjects);
      setGroups(workGroups);
      setScores(scoreSummary);
      setRepositories(
        new Map(
          ((repositoryResult.data as RepositoryLink[] | null) ?? [])
            .map((repository) => [repository.project_id, repository]),
        ),
      );
      setRepos(repoList);
      setConnection(github);
    }

    void load().catch(() => {
      if (!alive) return;
      setProjects([]);
      setGroups([]);
      setConnection(null);
      toast("Espace de travail indisponible", "err");
    });

    return () => {
      alive = false;
    };
  }, [profileId, toast]);

  /** Le client OAuth est-il configuré sur ce déploiement ? */
  const [oauthConfigured, setOauthConfigured] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    void fetch("/api/github/session", { cache: "no-store" })
      .then((response) => response.json())
      .then((state: { available?: boolean }) => alive && setOauthConfigured(state.available === true))
      .catch(() => alive && setOauthConfigured(false));
    return () => {
      alive = false;
    };
  }, []);

  async function connectWithToken() {
    if (!token.trim() || tokenBusy) return;
    setTokenBusy(true);
    setTokenError(null);
    try {
      const response = await fetch("/api/github/token", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: token.trim() }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { login?: string; error?: string }
        | null;
      if (!response.ok || !payload?.login) {
        setTokenError(payload?.error ?? "Connexion GitHub impossible.");
        return;
      }

      const saved = await connectGithub(profileId, payload.login);
      if (saved.error || !saved.connection) {
        setTokenError(saved.error ?? "Connexion GitHub impossible.");
        return;
      }

      setConnection(saved.connection);
      setRepos(await fetchRepos());
      setToken("");
      setTokenOpen(false);
      toast(`GitHub connecté : @${payload.login}`);
    } catch {
      setTokenError("Réseau indisponible.");
    } finally {
      setTokenBusy(false);
    }
  }

  function startGithubOAuth() {
    const params = new URLSearchParams({
      u: profileId,
      next: "/profile?tab=work",
    });
    // Destination d'API OAuth (302 vers github.com) : navigation
    // top-level pour que le Set-Cookie du jeton passe, pas un fetch SPA.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/api/github/authorize?${params.toString()}`);
  }

  async function disconnect() {
    if (!connection) return;
    setDisconnecting(true);
    // Le cookie de coffre ne doit pas survivre à la déconnexion : sinon le
    // jeton resterait envoyé aux routes GitHub jusqu'à son expiration.
    await fetch("/api/github/session", { method: "DELETE" }).catch(() => undefined);
    const result = await disconnectGithub(connection.id);
    setDisconnecting(false);
    if (result.error) return toast("Déconnexion GitHub impossible", "err");
    setConnection(null);
    setRepos(null);
    toast("GitHub déconnecté");
  }

  return (
    <div className="pfh-panel">
      {/* Ce que le profil vaut, puis ce qu'il a construit : on pose le
          verdict avant les preuves qui l'expliquent. */}
      <Section icon="award" title="Score du code" tone={4}>
        {/* XP, niveau et moyenne vivent déjà dans l'en-tête du profil :
            on ne les répète pas ici. Cette section ne garde que ce qui se
            lit à l'échelle du travail — le sommet et le nombre de dépôts
            réellement notés. */}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-[18px] bg-surface-2 p-3.5">
            <div className="text-13 text-chalk-3">Meilleur score</div>
            <div className="tnum mt-1.5 font-display text-26 font-bold leading-none text-chalk">
              {scores?.best ?? 0}
            </div>
          </div>
          <div className="rounded-[18px] bg-surface-2 p-3.5">
            <div className="text-13 text-chalk-3">Dépôts notés</div>
            <div className="tnum mt-1.5 font-display text-26 font-bold leading-none text-chalk">
              {scores?.count ?? 0}
            </div>
            <div className="mt-1.5 text-13 text-chalk-3">
              {scores && scores.count > 0 ? `moyenne ${scores.average}` : "aucun dépôt"}
            </div>
          </div>
        </div>

        {/* La moyenne dit où en est le travail ; la trajectoire dit d'où il
            vient. C'est la même lecture que la courbe d'un dépôt, appliquée
            à l'ensemble des dépôts — et le tri est celui de la dernière
            activité, donc celui du travail. */}
        {scores && (
          <div className="mt-3">
            <ScoreTrajectory series={scores.series} stats={scores.trajectory} />
          </div>
        )}
      </Section>

      <Section
        icon="layers"
        title="Projets"
        tone={2}
        aside={<Link href="/projects" className="btn soft"><FxIcon name="plus" size={18} />Nouveau</Link>}
      >
        {projects === null ? (
          <Loading label="Lecture des projets" />
        ) : projects.length === 0 ? (
          <p className="dsec-l">Aucun projet pour le moment.</p>
        ) : (
          <div className="mt-4">
            {projects.map((project, index) => {
              const repository = repositories.get(project.id);
              return (
                <div key={project.id}>
                  <ProjectCard project={project} index={index} />
                  {repository && (
                    <a
                      href={`https://github.com/${repository.owner}/${repository.repo}`}
                      target="_blank"
                      rel="noreferrer"
                      className="-mt-1 mb-3 ml-3 inline-flex min-h-(--h-tap) items-center gap-2 text-14 font-semibold
                        text-signal hover:underline"
                    >
                      <FxIcon name="git" size={18} />
                      {repository.owner}/{repository.repo}
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Section>

      <Section
        icon="users"
        title="Groupes de travail"
        tone={1}
        aside={<Link href="/groups" className="btn soft">Explorer</Link>}
      >
        {groups === null ? (
          <Loading label="Lecture des groupes" />
        ) : groups.length === 0 ? (
          <p className="dsec-l">Aucun groupe rejoint.</p>
        ) : (
          <div className="dsec-rows">
            {groups.map((group) => (
              <SectionLink
                key={group.id}
                href={`/groups/${group.id}`}
                icon="users"
                label={group.name}
                hint={`${group.member_count} membre${group.member_count > 1 ? "s" : ""} · ${ROLE_LABEL[group.role]}`}
              />
            ))}
          </div>
        )}
      </Section>

      <Section
        icon="git"
        title="GitHub"
        tone={6}
        lead={connection ? undefined : "Relie ton compte pour rattacher tes dépôts à ton profil et à tes projets."}
      >
        {connection === undefined ? (
          <Loading label="Lecture de la connexion GitHub" />
        ) : connection ? (
          <div className="mt-4">
            <div className="flex flex-wrap items-center gap-3">
              <Avatar name={connection.login} color="av-sage" size="sm" />
              <a
                href={`https://github.com/${connection.login}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-(--h-tap) min-w-0 flex-1 items-center text-15 font-bold hover:underline"
              >
                @{connection.login}
              </a>
              <button
                type="button"
                disabled={disconnecting}
                onClick={() => void disconnect()}
                className="btn soft"
              >
                {disconnecting ? "Déconnexion…" : "Déconnecter"}
              </button>
            </div>
            {repos && repos.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {repos.slice(0, 8).map((repo) => (
                  <li key={repo.id}>
                    <a
                      href={repo.html_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-9 items-center gap-2 rounded-[11px] bg-surface-2 px-3 text-13 font-semibold text-chalk"
                    >
                      <Icon
                        name={repo.private ? "lock" : "code"}
                        size={16}
                        className="text-chalk-3"
                      />
                      {repo.name}
                    </a>
                  </li>
                ))}
                {repos.length > 8 && (
                  <li className="inline-flex items-center px-1 text-12 text-chalk-4">
                    +{repos.length - 8}
                  </li>
                )}
              </ul>
            )}
          </div>
        ) : (
          <div>
            <div className="dsec-btns">
              {oauthConfigured && (
                <button type="button" onClick={startGithubOAuth} className="btn pri">
                  <FxIcon name="git" size={18} />
                  Connecter GitHub
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setTokenOpen((open) => !open);
                  setTokenError(null);
                }}
                className="btn soft"
              >
                <FxIcon name="key" size={18} />
                {tokenOpen ? "Masquer le jeton" : "Utiliser un jeton"}
              </button>
            </div>

            {oauthConfigured === false && (
              <p className="mt-2 text-12 leading-relaxed text-chalk-4">
                La connexion directe n&apos;est pas disponible ici. Un jeton personnel relie tes dépôts tout de suite.
              </p>
            )}

            {tokenOpen && (
              <form
                className="mt-3 space-y-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void connectWithToken();
                }}
              >
                <label htmlFor="github-token" className="label block text-chalk">
                  Jeton GitHub personnel
                </label>
                <input
                  id="github-token"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  value={token}
                  onChange={(event) => setToken(event.target.value)}
                  placeholder="ghp_… ou github_pat_…"
                  className="h-(--h-input) w-full rounded-(--radius-input)
                    border border-line-3 bg-surface px-3.5 font-mono text-12
                    text-chalk placeholder:text-chalk-4"
                />
                <p className="text-12 leading-relaxed text-chalk-4">
                  Portées nécessaires : <code>repo</code> et <code>read:user</code>.
                  Le jeton est chiffré dans un cookie <code>httpOnly</code>, jamais
                  écrit en base.{" "}
                  <a
                    href="https://github.com/settings/tokens/new?scopes=repo,read:user&description=DevNet"
                    target="_blank"
                    rel="noreferrer"
                    className="text-signal hover:underline"
                  >
                    Créer un jeton
                  </a>
                </p>
                {tokenError && (
                  <p role="alert" className="rounded-input border border-danger/40 bg-danger/8 px-3 py-2 text-xs text-danger">
                    {tokenError}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={!token.trim() || tokenBusy}
                    className="btn pri"
                  >
                    {tokenBusy ? "Connexion…" : "Connecter"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTokenOpen(false);
                      setTokenError(null);
                    }}
                    className="btn soft"
                  >
                    Annuler
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </Section>
    </div>
  );
}