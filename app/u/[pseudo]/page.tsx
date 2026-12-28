"use client";

import { CardsSkeleton } from "@/components/Skeleton";
import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AddToList } from "@/components/lists/ListSheet";
import { AppShell } from "@/components/AppShell";
import { EmptyState, Loading } from "@/components/Avatar";
import { ProfileHead, ProfileTabs } from "@/components/profile/ProfileHead";
import { ProfilePosts } from "@/components/profile/ProfilePosts";
import { ProofPanel } from "@/components/ProofPanel";
import { FollowButton } from "@/components/FollowButton";
import { FriendActionButton } from "@/components/FriendActionButton";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { badgeFor } from "@/lib/verification";
import { ReportButton } from "@/components/ReportButton";
import { ProtectionMenu } from "@/components/ProtectionMenu";
import { useSession } from "@/hooks/useSession";
import {
  fetchProfileByPseudo, isFollowing,
} from "@/lib/social";
import {
  EMPTY_SCORE_SUMMARY,
  fetchProjectsByUser,
  summarizeRepoScores,
  type ProjectCard as ProjectCardData,
  type RepoScoreSummary,
} from "@/lib/repo";
import { ScoreTrajectory } from "@/components/ScoreTrajectory";
import { loadProofsForUser, replayUserProofs } from "@/lib/reputation";
import { loadProgress, type Progress } from "@/lib/progress";
import { fetchConnection } from "@/lib/github/connect";
import type { Proof } from "@/lib/proofs";
import type {
  GithubConnection, PostWithAuthor, PublicGithubRepo, PublicProfile,
} from "@/lib/types";
import { FxIcon } from "@/components/flamme/FxIcon";
import { accountLabel } from "@/lib/utils";

/**
 * Onglets du profil public.
 *
 * On arrive sur ce que la personne publie ; ses projets et ses preuves
 * suivent.
 */
type ProfileTab = "preuves" | "posts" | "projects";

/**
 * Profil public — `/u/[pseudo]`.
 *
 * Cette route est appelée depuis le fil, le profil et les groupes depuis
 * le début : elle n'existait pas, donc chaque clic sur un avatar menait à
 * une 404. C'est la pièce qui manquait pour que l'application ne soit pas
 * fermée sur elle-même — on peut lire un profil, suivre, et écrire.
 *
 * Le chemin est un **pseudo** et pas un identifiant : un pseudo est
 * lisible, partageable et stable. Exposer `u-8f3c-…` dans une URL
 * obligerait à copier une chaîne illisible.
 */

export default function PublicProfilePage({
  params,
}: {
  params: Promise<{ pseudo: string }>;
}) {
  const { pseudo } = use(params);
  const { profile } = useSession();
  const router = useRouter();

  const [user, setUser] = useState<PublicProfile | null>(null);
  const [posts, setPosts] = useState<PostWithAuthor[] | null>(null);
  const [following, setFollowing] = useState<boolean | undefined>(undefined);
  const [missing, setMissing] = useState(false);
  /** Onglet affiché : publications ou projets. */
  const [tab, setTab] = useState<ProfileTab>("posts");
  /** Projets du profil, lus avec le profil et non à l'ouverture de l'onglet. */
  const [projects, setProjects] = useState<ProjectCardData[] | null>(null);
  const [publicProgress, setPublicProgress] = useState<Progress | null>(null);
  /** Connexion GitHub : l'axe de crédibilité « ce code est réel ». */
  const [github, setGithub] = useState<GithubConnection | null>(null);
  /**
   * Les dépôts **publics** du compte GitHub relié, indexés par login.
   *
   * On range le login avec la liste plutôt qu'un simple tableau : c'est
   * lui qui dit si la liste appartient encore au profil affiché. Un
   * profil en remplace un autre sans que `load()` ait à tout vider, et une
   * liste de l'ancien compte ne s'affiche pas sous le nouveau.
   */
  const [publicRepos, setPublicRepos] = useState<{
    login: string;
    repos: PublicGithubRepo[];
    /** L'appel a échoué (limite de débit) : à distinguer d'une vraie liste vide. */
    failed: boolean;
  } | null>(null);
  /** Synthèse des scores des dépôts — moyenne, meilleur, analysables, trajectoire. */
  const [projectScoreSummary, setProjectScoreSummary] =
    useState<RepoScoreSummary>(EMPTY_SCORE_SUMMARY);
  /** Preuves de la personne, lues à l'ouverture de l'onglet. */
  const [proofs, setProofs] = useState<Proof[] | null>(null);
  const [loadingProofs, setLoadingProofs] = useState(false);
  /** Pseudo bloqué depuis cette page : les contenus sont masqués sans recharger. */
  const [blockedPseudo, setBlockedPseudo] = useState<string | null>(null);

  const isMe = profile?.id === user?.id;
  const blockedByMe = blockedPseudo === user?.pseudo;

  const load = useCallback(async () => {
    const found = await fetchProfileByPseudo(pseudo);
    setUser(found.user);
    setPosts(found.posts);
    setMissing(found.user === null);

    if (profile) {
      // On ne remet **pas** l'état à `undefined` avant de lire : la réponse
      // arrive après un aller-retour, et le bouton afficherait « suivre »
      // sur un profil qu'on suit déjà. On garde la dernière valeur connue,
      // puis on la remplace par celle de la base.
      setFollowing(found.user ? await isFollowing(profile.id, found.user.id) : undefined);
    } else {
      setFollowing(undefined);
    }

    // L'en-tête annonce XP, niveau, nombre de dépôts, score moyen et
    // GitHub : ces chiffres se lisent donc avec le profil, en parallèle.
    // Un bandeau qui affiche « 0 dépôt » le temps d'un clic est un bandeau
    // faux — il faut le payer une fois, pas le laisser mentir.
    if (found.user) {
      const [snapshot, ownedProjects, github] = await Promise.all([
        loadProgress(found.user),
        fetchProjectsByUser(found.user.id),
        fetchConnection(found.user.id),
      ]);
      setPublicProgress(snapshot);
      setProjects(ownedProjects);
      setGithub(github);
      setProjectScoreSummary(await summarizeRepoScores(ownedProjects));
    } else {
      setPublicProgress(null);
      setProjects([]);
      setGithub(null);
      setProjectScoreSummary(EMPTY_SCORE_SUMMARY);
    }

  }, [pseudo, profile]);

  // Les preuves se lisent à l'ouverture de l'onglet, pas à l'ouverture du
  // profil : on ne paie pas une requête pour une section que le lecteur ne
  // regarde pas.
  useEffect(() => {
    if (tab !== "preuves" || !user || proofs !== null) return;

    let alive = true;
    void (async () => {
      setLoadingProofs(true);
      const rows = await loadProofsForUser(user.id);
      if (!alive) return;
      setProofs(rows);
      setLoadingProofs(false);
    })();

    return () => {
      alive = false;
    };
  }, [tab, user, proofs]);

  // Les dépôts GitHub publics suivent la même règle : à l'ouverture de
  // l'onglet Projets, et **une seule fois par login**. L'appel est
  // anonyme, donc borné à 60 par heure et par IP — le payer à chaque
  // visite de profil viderait la quota avant même la démo.
  useEffect(() => {
    const login = github?.login ?? null;
    if (tab !== "projects" || !login || publicRepos?.login === login) return;

    let alive = true;

    void fetch(`/api/github/users/${encodeURIComponent(login)}/repos`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const body = (await res.json().catch(() => null)) as
          | { repos?: PublicGithubRepo[] }
          | null;
        if (!res.ok || !Array.isArray(body?.repos)) {
          return { repos: [] as PublicGithubRepo[], failed: true };
        }
        return { repos: body.repos, failed: false };
      })
      .catch(() => ({ repos: [] as PublicGithubRepo[], failed: true }))
      .then((result) => {
        if (!alive) return;
        setPublicRepos({ login, ...result });
      });

    return () => {
      alive = false;
    };
  }, [tab, github, publicRepos]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  /**
   * Ouvrir une conversation.
   *
   * On passe par `messages`, qui sait déjà créer ou rouvrir la
   * conversation : dupliquer cette logique ici créerait deux endroits
   * où décider de l'identifiant de conversation — donc deux endroits
   * où se tromper.
   */
  function openConversation() {
    if (!user) return;
    router.push(`/messages?to=${encodeURIComponent(user.pseudo)}`);
  }

  if (missing) {
    return (
      <AppShell publicView path={`~/u/${pseudo}`}>
        <EmptyState
          title="Profil introuvable" art="loupe"
          surface="profil"
          hint={`Aucun compte : « ${pseudo} ».`}
        />
      </AppShell>
    );
  }


  return (
    <AppShell publicView title={user ? `~/${user.pseudo}` : "profil"}>
      {user ? (
        <ProfileHead
          person={user}
          role={accountLabel(user.account_type)}
          badge={user.verified ? <VerifiedBadge size="lg" tier={badgeFor(user, publicProgress?.stats.xp ?? 0)} /> : null}
          github={github?.login}
          level={publicProgress?.stats.level ?? null}
          streak={publicProgress?.stats.streak.current ?? 0}
          actions={
            <>
          {isMe && (
            <Link href="/profile?modifier" className="btn soft">
              <FxIcon name="edit" size={18} /> Modifier
            </Link>
          )}
          {!isMe && user && (
            <>
              <FollowButton
                me={profile?.id ?? null}
                targetId={user.id}
                targetPseudo={user.pseudo}
                defaultFollowing={following}
                isPrivate={user.is_private}
                onChanged={(next, previous) => {
                  setFollowing(next);
                  if (previous === undefined) return;
                  setUser((prev) =>
                    prev
                      ? { ...prev, followers: Math.max(0, prev.followers + (next ? 1 : -1)) }
                      : prev,
                  );
                }}
              />
              <FriendActionButton
                me={profile?.id ?? null}
                targetId={user.id}
                targetPseudo={user.pseudo}
                onMessage={openConversation}
              />
            </>
          )}
            </>
          }
        />
      ) : <Loading label="Chargement du profil" />}
        {!isMe && user && (
          <div className="dn-prof-more">
            <ReportButton
              me={profile?.id ?? null}
              targetId={user.id}
              targetType="user"
              targetLabel="ce compte"
              targetAuthorId={user.id}
              className="btn"
            />
            <Link href={`/u/${user.pseudo}/cv`} className="btn">CV</Link>
            {profile ? <AddToList me={profile.id} target={user.id} pseudo={user.pseudo} /> : null}
            {profile && (
              <ProtectionMenu
                targetId={user.id}
                targetPseudo={user.pseudo}
                onBlocked={(blocked) => setBlockedPseudo(blocked ? user.pseudo : null)}
              />
            )}
          </div>
        )}

      <ProfileTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "posts", label: "Publications", icon: "news", count: posts?.length },
          { key: "projects", label: "Projets", icon: "layers", count: projects?.length },
          { key: "preuves", label: "Preuves", icon: "verified", count: proofs?.length },
        ]}
      />

      {user?.is_private && !isMe && following === false ? (
        <EmptyState title="Compte privé" art="dort" hint={`Suis ${user.prenom} pour voir ses publications. Ta demande doit être acceptée.`} />
      ) : blockedByMe ? (
        <div style={{ padding: "12px 16px" }}>
          <EmptyState
            title="Compte bloqué" art="mot-stop"
            hint={`Débloque @${user.pseudo} depuis « Bloquer » pour revoir ses publications.`}
          />
        </div>
      ) : (
        <>
          {tab === "preuves" && (
            <div style={{ padding: "0 12px" }}>
              <ProofPanel
                proofs={proofs}
                loading={loadingProofs}
                onReplay={() => replayUserProofs(user!.id)}
              />
            </div>
          )}

          {tab === "posts" && (
            <ProfilePosts
              me={profile?.id ?? null}
              mine={isMe}
              posts={posts}
              onChange={setPosts}
              onReload={load}
              empty={<EmptyState title="Rien de publié pour l'instant" art="cafe" surface="profil" />}
            />
          )}

          {tab === "projects" && projectScoreSummary.series.length > 0 && (
            <div style={{ padding: "12px 16px 0" }}>
              <ScoreTrajectory series={projectScoreSummary.series} stats={projectScoreSummary.trajectory} />
            </div>
          )}

          {tab === "projects" && (
            <div style={{ padding: "12px 12px 0", display: "flex", flexDirection: "column", gap: 10 }}>
              {projects === null && (
                <CardsSkeleton rows={2} label="Chargement des projets" />
              )}
              {projects?.length === 0 && (
                <EmptyState
                  title="Aucun projet" art="ordinateur"
                  surface="profil"
                  hint={isMe ? undefined : "Pas de dépôt public."}
                  action={
                    isMe ? (
                      <button
                        type="button"
                        onClick={() => router.push("/projects")}
                        className="btn pri"
                      >
                        <FxIcon name="plus" size={16} />
                        Nouveau projet
                      </button>
                    ) : undefined
                  }
                />
              )}
              {projects?.map((pr) => (
                <div className="repo" key={pr.id}>
                  <Link href={`/projects/${pr.id}`} className="rn">
                    {pr.emoji ? `${pr.emoji} ` : ""}{pr.name}
                  </Link>
                  {pr.description && (
                    <span className="t2" style={{ fontSize: 14 }}>{pr.description}</span>
                  )}
                  <div className="rm">
                    {projectScoreSummary.scores[pr.id] ? (
                      <span>Score {projectScoreSummary.scores[pr.id]} / 1000</span>
                    ) : null}
                    {pr.language && <span>{pr.language}</span>}
                  </div>
                </div>
              ))}

              {github?.login && publicRepos && (
                <div style={{ marginTop: 8 }}>
                  <div className="sec-t" style={{ padding: "8px 0 6px" }}>
                    <h2 className="disp" style={{ fontSize: 17 }}>
                      Dépôts GitHub — @{github.login}
                    </h2>
                  </div>
                  {publicRepos.failed && (
                    <p className="meta">
                      Liste indisponible : limite d’appels GitHub atteinte.{" "}
                      <a
                        href={`https://github.com/${github.login}?tab=repositories`}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: "var(--ptx)", fontWeight: 700 }}
                      >
                        Voir sur GitHub →
                      </a>
                    </p>
                  )}
                  {!publicRepos.failed && publicRepos.repos.length === 0 && (
                    <p className="meta">Aucun dépôt public sur ce compte.</p>
                  )}
                  {!publicRepos.failed && publicRepos.repos.length > 0 && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {publicRepos.repos.map((repo) => (
                        <a
                          key={repo.id}
                          href={repo.html_url}
                          target="_blank"
                          rel="noreferrer"
                          className="repo"
                        >
                          <span className="rn">{repo.name}</span>
                          {repo.description && (
                            <span className="t2" style={{ fontSize: 14 }}>{repo.description}</span>
                          )}
                          <span className="rm">
                            {repo.language && <span>{repo.language}</span>}
                            {repo.stargazers_count > 0 && (
                              <span>
                                <FxIcon name="star" size={15} />
                                {repo.stargazers_count}
                              </span>
                            )}
                          </span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

    </AppShell>
  );
}
