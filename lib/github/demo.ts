/**
 * Dépôt GitHub de démonstration.
 *
 * En mode démo il n'y a pas de jeton GitHub côté serveur : les routes
 * `/api/github/*` répondraient 401. On sert donc le dépôt raccordé au
 * projet de démonstration (`koffi-devnet/cooperative-numerique`) à partir
 * du même contenu que l'atelier de code. L'import rejoue cet historique.
 */
import {
  DEMO_DEFAULT_BRANCH,
  DEMO_GIT_COMMITS,
  DEMO_GIT_FILES,
} from "@/lib/demo/foundation";
import type {
  GithubBranchSummary,
  GithubCommitSummary,
  GithubFileContent,
  GithubImportPayload,
  GithubRepo,
  GithubRepoDetail,
  GithubTreeEntry,
} from "@/lib/types";

const OWNER = "koffi-devnet";
const REPO = "cooperative-numerique";

export const DEMO_GITHUB_REPOS: GithubRepo[] = [
  {
    id: 1,
    full_name: `${OWNER}/${REPO}`,
    owner: OWNER,
    name: REPO,
    private: false,
    default_branch: DEMO_DEFAULT_BRANCH,
    html_url: `https://github.com/${OWNER}/${REPO}`,
    description: "Un registre partagé pour les coopératives du quartier.",
    language: "Python",
    pushed_at: DEMO_GIT_FILES[0]?.updated_at ?? null,
  },
];

export function isDemoRepo(owner: string, repo: string): boolean {
  return owner === OWNER && repo === REPO;
}

export function demoRepoDetail(owner: string, repo: string): GithubRepoDetail | null {
  if (!isDemoRepo(owner, repo)) return null;
  const base = DEMO_GITHUB_REPOS[0];
  return {
    ...base,
    homepage: null,
    stargazers_count: 18,
    forks_count: 3,
    open_issues_count: 1,
    size: 48,
    updated_at: base.pushed_at,
    license: "MIT",
  };
}

export function demoBranches(owner: string, repo: string): GithubBranchSummary[] | null {
  if (!isDemoRepo(owner, repo)) return null;
  const head = [...DEMO_GIT_COMMITS].sort((a, b) =>
    a.created_at < b.created_at ? 1 : -1,
  )[0];
  return [{
    name: DEMO_DEFAULT_BRANCH,
    sha: head?.sha ?? "",
    protected: false,
  }];
}

export function demoTree(owner: string, repo: string): GithubTreeEntry[] | null {
  if (!isDemoRepo(owner, repo)) return null;
  return DEMO_GIT_FILES.map((file) => ({
    path: file.path,
    type: "blob" as const,
    size: file.size,
  }));
}

export function demoCommits(owner: string, repo: string): GithubCommitSummary[] | null {
  if (!isDemoRepo(owner, repo)) return null;
  return [...DEMO_GIT_COMMITS]
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
    .map((commit) => ({
      sha: commit.sha,
      message: commit.message,
      author_name: commit.author_name,
      author_login: null,
      date: commit.created_at,
    }));
}

export function demoFile(
  owner: string,
  repo: string,
  path: string,
): GithubFileContent | null {
  if (!isDemoRepo(owner, repo)) return null;
  const file = DEMO_GIT_FILES.find((item) => item.path === path);
  if (!file) return null;
  return {
    path: file.path,
    content: file.content,
    size: file.size,
    truncated: false,
  };
}

export function demoImportPayload(
  owner: string,
  repo: string,
  branch?: string,
): GithubImportPayload | null {
  if (!isDemoRepo(owner, repo)) return null;
  const ordered = [...DEMO_GIT_COMMITS].sort((a, b) =>
    a.created_at < b.created_at ? -1 : 1,
  );
  const commits = ordered.map((commit, index) => {
    const when = Math.floor(new Date(commit.created_at).getTime() / 1000);
    // Les instantanés complets ne sont pas fournis par le commit de démo :
    // le premier pose tout l'arbre, les suivants portent l'état courant.
    return {
      message: commit.message,
      authorName: commit.author_name,
      authorEmail: `${commit.author_name.toLowerCase().replace(/\s+/g, ".")}@devnet.africa`,
      when,
      mode: "full" as const,
      files: DEMO_GIT_FILES.map((file) => ({ path: file.path, content: file.content })),
      deleted: [] as string[],
    };
  });
  return {
    owner,
    repo,
    branch: branch || DEMO_DEFAULT_BRANCH,
    truncated: false,
    commits,
  };
}
